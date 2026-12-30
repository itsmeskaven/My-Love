import { Permission, PermissionsAndroid, Platform, Vibration } from 'react-native';
import { supabase } from '@/lib/supabase';
import { sendLocalNotification } from '@/services/notifications';

export type CallType = 'voice' | 'video';
export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connected';

export interface ActiveCallSession {
  phase: CallPhase;
  roomId: string;
  callType: CallType;
  isCaller: boolean;
  peerId: string;
  peerName: string;
  peerAvatar: string | null;
}

export type WebRtcSignalMessage =
  | { kind: 'ready'; roomId: string; senderId: string }
  | { kind: 'offer'; roomId: string; senderId: string; sdp: unknown }
  | { kind: 'answer'; roomId: string; senderId: string; sdp: unknown }
  | { kind: 'ice'; roomId: string; senderId: string; candidate: unknown };

export type OutgoingWebRtcSignal =
  | { kind: 'ready'; roomId: string }
  | { kind: 'offer'; roomId: string; sdp: unknown }
  | { kind: 'answer'; roomId: string; sdp: unknown }
  | { kind: 'ice'; roomId: string; candidate: unknown };
type SessionListener = (session: ActiveCallSession | null) => void;
type SignalListener = (msg: WebRtcSignalMessage) => void;

const sessionListeners = new Set<SessionListener>();
const signalListeners = new Set<SignalListener>();

let currentSession: ActiveCallSession | null = null;
let callChannel: ReturnType<typeof supabase.channel> | null = null;
let boundCoupleId: string | null = null;
let boundUserId: string | null = null;
let boundMyName = 'Saya';
let boundMyAvatar: string | null = null;

function notifySessionListeners() {
  for (const fn of sessionListeners) {
    fn(currentSession);
  }
}

function startRingingVibration() {
  if (Platform.OS !== 'web') {
    Vibration.vibrate([0, 700, 450, 700], true);
  }
}

function stopRingingVibration() {
  if (Platform.OS !== 'web') {
    Vibration.cancel();
  }
}

export function getActiveCallSession(): ActiveCallSession | null {
  return currentSession;
}

export function subscribeCallSession(listener: SessionListener): () => void {
  sessionListeners.add(listener);
  listener(currentSession);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function subscribeWebRtcSignals(listener: SignalListener): () => void {
  signalListeners.add(listener);
  return () => {
    signalListeners.delete(listener);
  };
}

export async function ensureMediaCallPermissions(
  callType: CallType
): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const perms: Permission[] = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
    if (callType === 'video') {
      perms.push(PermissionsAndroid.PERMISSIONS.CAMERA);
    }
    const granted = await PermissionsAndroid.requestMultiple(perms);
    const micOk =
      granted[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
      PermissionsAndroid.RESULTS.GRANTED;
    const camOk =
      callType === 'voice' ||
      granted[PermissionsAndroid.PERMISSIONS.CAMERA] ===
        PermissionsAndroid.RESULTS.GRANTED;
    return micOk && camOk;
  } catch {
    return false;
  }
}

export function initCallSignaling(params: {
  coupleId: string;
  userId: string;
  myName: string;
  myAvatar: string | null;
}): void {
  boundMyName = params.myName;
  boundMyAvatar = params.myAvatar;

  if (
    callChannel &&
    boundCoupleId === params.coupleId &&
    boundUserId === params.userId
  ) {
    return;
  }

  teardownCallSignaling();
  boundCoupleId = params.coupleId;
  boundUserId = params.userId;

  callChannel = supabase
    .channel(`couple-call-${params.coupleId}`, {
      config: { broadcast: { self: false } },
    })
    .on('broadcast', { event: 'call-invite' }, ({ payload }) => {
      const data = payload as {
        roomId: string;
        callerId: string;
        callerName: string;
        callerAvatar: string | null;
        callType: CallType;
      };
      if (!data || data.callerId === boundUserId) return;

      // Jika sedang dalam panggilan lain, abaikan
      if (currentSession && currentSession.phase !== 'idle') return;

      currentSession = {
        phase: 'incoming',
        roomId: data.roomId,
        callType: data.callType,
        isCaller: false,
        peerId: data.callerId,
        peerName: data.callerName || 'Pasangan',
        peerAvatar: data.callerAvatar ?? null,
      };
      startRingingVibration();
      void sendLocalNotification(
        data.callType === 'video'
          ? `📹 Video Call Masuk dari ${currentSession.peerName}`
          : `📞 Voice Call Masuk dari ${currentSession.peerName}`,
        'Buka aplikasi My Love untuk menjawab panggilan.'
      );
      notifySessionListeners();
    })
    .on('broadcast', { event: 'call-accept' }, ({ payload }) => {
      const data = payload as {
        roomId: string;
        responderId: string;
        responderName: string;
        responderAvatar: string | null;
      };
      if (
        !currentSession ||
        currentSession.roomId !== data?.roomId ||
        data.responderId === boundUserId
      ) {
        return;
      }
      stopRingingVibration();
      currentSession = {
        ...currentSession,
        phase: 'connected',
        peerName: data.responderName || currentSession.peerName,
        peerAvatar: data.responderAvatar ?? currentSession.peerAvatar,
      };
      notifySessionListeners();
    })
    .on('broadcast', { event: 'call-end' }, ({ payload }) => {
      const data = payload as { roomId?: string };
      if (!currentSession) return;
      if (data?.roomId && data.roomId !== currentSession.roomId) return;
      stopRingingVibration();
      currentSession = null;
      notifySessionListeners();
    })
    .on('broadcast', { event: 'webrtc-signal' }, ({ payload }) => {
      const msg = payload as WebRtcSignalMessage;
      if (!msg || msg.senderId === boundUserId) return;
      for (const fn of signalListeners) {
        fn(msg);
      }
    })
    .subscribe();
}

export function teardownCallSignaling(): void {
  stopRingingVibration();
  if (callChannel) {
    supabase.removeChannel(callChannel);
    callChannel = null;
  }
  boundCoupleId = null;
  boundUserId = null;
}

export async function startOutgoingCall(params: {
  callType: CallType;
  partnerName: string;
  partnerAvatar: string | null;
}): Promise<void> {
  if (!callChannel || !boundUserId) {
    throw new Error('Koneksi panggilan belum siap. Coba lagi sesaat.');
  }

  const allowed = await ensureMediaCallPermissions(params.callType);
  if (!allowed) {
    throw new Error(
      params.callType === 'video'
        ? 'Izin Kamera & Mikrofon diperlukan untuk Video Call.'
        : 'Izin Mikrofon diperlukan untuk Voice Call.'
    );
  }

  const roomId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  currentSession = {
    phase: 'outgoing',
    roomId,
    callType: params.callType,
    isCaller: true,
    peerId: '',
    peerName: params.partnerName || 'Pasangan',
    peerAvatar: params.partnerAvatar,
  };
  notifySessionListeners();

  await callChannel.send({
    type: 'broadcast',
    event: 'call-invite',
    payload: {
      roomId,
      callerId: boundUserId,
      callerName: boundMyName,
      callerAvatar: boundMyAvatar,
      callType: params.callType,
    },
  });
}

export async function acceptIncomingCall(): Promise<void> {
  if (!currentSession || !callChannel || !boundUserId) return;
  stopRingingVibration();

  const allowed = await ensureMediaCallPermissions(currentSession.callType);
  if (!allowed) {
    await endCurrentCall();
    throw new Error('Izin Mikrofon/Kamera ditolak.');
  }

  currentSession = {
    ...currentSession,
    phase: 'connected',
  };
  notifySessionListeners();

  await callChannel.send({
    type: 'broadcast',
    event: 'call-accept',
    payload: {
      roomId: currentSession.roomId,
      responderId: boundUserId,
      responderName: boundMyName,
      responderAvatar: boundMyAvatar,
    },
  });
}

export async function endCurrentCall(): Promise<void> {
  stopRingingVibration();
  const prevRoomId = currentSession?.roomId;
  currentSession = null;
  notifySessionListeners();

  if (callChannel && prevRoomId) {
    await callChannel.send({
      type: 'broadcast',
      event: 'call-end',
      payload: { roomId: prevRoomId },
    });
  }
}

export async function sendWebRtcSignal(
  signal: OutgoingWebRtcSignal
): Promise<void> {
  if (!callChannel || !boundUserId) return;
  await callChannel.send({
    type: 'broadcast',
    event: 'webrtc-signal',
    payload: {
      ...signal,
      senderId: boundUserId,
    },
  });
}
