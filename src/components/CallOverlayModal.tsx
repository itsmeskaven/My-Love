import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView as RawWebView } from 'react-native-webview';
import type { AndroidWebViewProps } from 'react-native-webview/lib/WebViewTypes';
import {
  acceptIncomingCall,
  ActiveCallSession,
  endCurrentCall,
  sendWebRtcSignal,
  subscribeCallSession,
  subscribeWebRtcSignals,
} from '@/services/callService';
import { Colors } from '@/theme/colors';

interface CallWebViewHandle {
  injectJavaScript: (script: string) => void;
}

type CallWebViewProps = AndroidWebViewProps & {
  onMessage?: (event: { nativeEvent: { data: string } }) => void;
  allowsInlineMediaPlayback?: boolean;
  mediaPlaybackRequiresUserAction?: boolean;
  mediaCapturePermissionGrantType?:
    | 'grant'
    | 'deny'
    | 'prompt'
    | 'grantIfSameHostElsePrompt'
    | 'grantIfSameHostElseDeny';
};

const CallWebView = RawWebView as unknown as React.ComponentType<
  CallWebViewProps & React.RefAttributes<CallWebViewHandle>
>;

function buildWebRtcHtml(isVideo: boolean, isCaller: boolean, roomId: string): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    html, body {
      margin: 0; padding: 0; width: 100%; height: 100%;
      background: #1C1114; overflow: hidden; font-family: sans-serif;
    }
    #remoteVideo {
      width: 100%; height: 100%; object-fit: cover;
      display: ${isVideo ? 'block' : 'none'};
    }
    #localVideo {
      position: absolute; right: 16px; top: 54px;
      width: 104px; height: 148px; border-radius: 16px;
      object-fit: cover; border: 2px solid rgba(255,255,255,0.8);
      background: #2C1D21; z-index: 10; transform: scaleX(-1);
      display: ${isVideo ? 'block' : 'none'};
    }
    #statusOverlay {
      position: absolute; left: 0; right: 0; top: 18px;
      text-align: center; color: rgba(255,255,255,0.85);
      font-size: 12px; font-weight: 600; z-index: 12;
      text-shadow: 0 1px 4px rgba(0,0,0,0.6);
    }
  </style>
</head>
<body>
  <div id="statusOverlay">Menghubungkan media...</div>
  <video id="remoteVideo" autoplay playsinline></video>
  <video id="localVideo" autoplay muted playsinline></video>
  <audio id="remoteAudio" autoplay></audio>

  <script>
    const IS_VIDEO = ${isVideo ? 'true' : 'false'};
    const IS_CALLER = ${isCaller ? 'true' : 'false'};
    const ROOM_ID = ${JSON.stringify(roomId)};

    let pc = null;
    let localStream = null;
    let facingMode = 'user';
    let makingOffer = false;

    function postToRN(payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    }

    function setStatus(txt) {
      const el = document.getElementById('statusOverlay');
      if (el) el.innerText = txt;
    }

    async function setupPeer() {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: IS_VIDEO ? { facingMode } : false
        });

        if (IS_VIDEO) {
          document.getElementById('localVideo').srcObject = localStream;
        }

        pc = new RTCPeerConnection({
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' }
          ]
        });

        localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

        pc.ontrack = (event) => {
          const [stream] = event.streams;
          if (IS_VIDEO) {
            document.getElementById('remoteVideo').srcObject = stream;
          } else {
            document.getElementById('remoteAudio').srcObject = stream;
          }
          setStatus('Terhubung jernih');
          postToRN({ type: 'CONNECTED' });
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            postToRN({ type: 'SIGNAL', kind: 'ice', roomId: ROOM_ID, candidate: event.candidate });
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setStatus('');
            postToRN({ type: 'CONNECTED' });
          } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
            setStatus('Koneksi jaringan melemah...');
          }
        };

        setStatus('Menyambungkan ke pasangan...');
        postToRN({ type: 'SIGNAL', kind: 'ready', roomId: ROOM_ID });

        if (IS_CALLER) {
          setTimeout(() => window.createAndSendOffer(), 550);
        }
      } catch (err) {
        setStatus('Gagal akses mikrofon/kamera: ' + (err && err.message ? err.message : err));
      }
    }

    window.createAndSendOffer = async function() {
      if (!pc || makingOffer) return;
      try {
        makingOffer = true;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        postToRN({ type: 'SIGNAL', kind: 'offer', roomId: ROOM_ID, sdp: pc.localDescription });
      } catch (e) {
      } finally {
        makingOffer = false;
      }
    };

    window.onRemoteSignal = async function(msg) {
      if (!pc || !msg || msg.roomId !== ROOM_ID) return;
      try {
        if (msg.kind === 'ready' && IS_CALLER) {
          await window.createAndSendOffer();
        } else if (msg.kind === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          postToRN({ type: 'SIGNAL', kind: 'answer', roomId: ROOM_ID, sdp: pc.localDescription });
        } else if (msg.kind === 'answer') {
          if (pc.signalingState !== 'stable') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          }
        } else if (msg.kind === 'ice' && msg.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        }
      } catch (e) {}
    };

    window.toggleMic = function(muted) {
      if (!localStream) return;
      localStream.getAudioTracks().forEach(t => { t.enabled = !muted; });
    };

    window.toggleVideo = function(off) {
      if (!localStream) return;
      localStream.getVideoTracks().forEach(t => { t.enabled = !off; });
    };

    window.switchCamera = async function() {
      if (!IS_VIDEO || !localStream || !pc) return;
      facingMode = facingMode === 'user' ? 'environment' : 'user';
      try {
        const newStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false
        });
        const newTrack = newStream.getVideoTracks()[0];
        const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
        if (sender && newTrack) {
          await sender.replaceTrack(newTrack);
        }
        localStream.getVideoTracks().forEach(t => t.stop());
        document.getElementById('localVideo').srcObject = newStream;
      } catch (e) {}
    };

    setupPeer();
  </script>
</body>
</html>`;
}

export function CallOverlayModal() {
  const [session, setSession] = useState<ActiveCallSession | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const webRef = useRef<CallWebViewHandle>(null);

  useEffect(() => {
    return subscribeCallSession((next) => {
      setSession(next);
      if (!next || next.phase !== 'connected') {
        setMicMuted(false);
        setCamOff(false);
        setSeconds(0);
      }
    });
  }, []);

  useEffect(() => {
    return subscribeWebRtcSignals((msg) => {
      webRef.current?.injectJavaScript(
        `window.onRemoteSignal && window.onRemoteSignal(${JSON.stringify(msg)}); true;`
      );
    });
  }, []);

  useEffect(() => {
    if (session?.phase !== 'connected') return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [session?.phase]);

  const callHtml = useMemo(() => {
    if (!session || session.phase !== 'connected') return '';
    return buildWebRtcHtml(
      session.callType === 'video',
      session.isCaller,
      session.roomId
    );
  }, [session]);

  if (!session || session.phase === 'idle') return null;

  const formattedDuration = `${String(Math.floor(seconds / 60)).padStart(
    2,
    '0'
  )}:${String(seconds % 60).padStart(2, '0')}`;

  const handleAccept = async () => {
    try {
      await acceptIncomingCall();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menerima panggilan.';
      Alert.alert('Panggilan', msg);
    }
  };

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    webRef.current?.injectJavaScript(
      `window.toggleMic && window.toggleMic(${next}); true;`
    );
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    webRef.current?.injectJavaScript(
      `window.toggleVideo && window.toggleVideo(${next}); true;`
    );
  };

  const flipCam = () => {
    webRef.current?.injectJavaScript(
      `window.switchCamera && window.switchCamera(); true;`
    );
  };

  return (
    <Modal visible transparent animationType="slide">
      <View style={styles.container}>
        {/* WebRTC Media Engine saat sudah tersambung */}
        {session.phase === 'connected' && Platform.OS !== 'web' && (
          <View style={StyleSheet.absoluteFill}>
            <CallWebView
              ref={webRef}
              originWhitelist={['*']}
              source={{ html: callHtml, baseUrl: 'https://mylove.app' }}
              javaScriptEnabled
              domStorageEnabled
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              mediaCapturePermissionGrantType="grant"
              onMessage={(e) => {
                try {
                  const parsed = JSON.parse(e.nativeEvent.data) as {
                    type?: string;
                    kind?: 'ready' | 'offer' | 'answer' | 'ice';
                    roomId?: string;
                    sdp?: unknown;
                    candidate?: unknown;
                  };
                  if (parsed.type === 'SIGNAL' && parsed.kind && parsed.roomId) {
                    if (parsed.kind === 'ready') {
                      void sendWebRtcSignal({
                        kind: 'ready',
                        roomId: parsed.roomId,
                      });
                    } else if (parsed.kind === 'offer') {
                      void sendWebRtcSignal({
                        kind: 'offer',
                        roomId: parsed.roomId,
                        sdp: parsed.sdp,
                      });
                    } else if (parsed.kind === 'answer') {
                      void sendWebRtcSignal({
                        kind: 'answer',
                        roomId: parsed.roomId,
                        sdp: parsed.sdp,
                      });
                    } else if (parsed.kind === 'ice') {
                      void sendWebRtcSignal({
                        kind: 'ice',
                        roomId: parsed.roomId,
                        candidate: parsed.candidate,
                      });
                    }
                  }
                } catch {
                  // Abaikan pesan non-JSON
                }
              }}
              style={styles.fullWebView}
            />
          </View>
        )}

        {/* Avatar & Info Panggilan (selalu tampil pada Voice Call atau saat memanggil/masuk) */}
        {(session.phase !== 'connected' || session.callType === 'voice') && (
          <View style={styles.centerInfo}>
            {session.peerAvatar ? (
              <Image
                source={{ uri: session.peerAvatar }}
                contentFit="cover"
                style={styles.peerAvatar}
              />
            ) : (
              <View style={styles.peerFallback}>
                <Text style={styles.peerInitial}>
                  {session.peerName.slice(0, 1).toUpperCase()}
                </Text>
              </View>
            )}
            <Text style={styles.peerName}>{session.peerName}</Text>
            <Text style={styles.callStatusText}>
              {session.phase === 'incoming'
                ? session.callType === 'video'
                  ? '📹 Panggilan Video Masuk...'
                  : '📞 Panggilan Suara Masuk...'
                : session.phase === 'outgoing'
                  ? 'Memanggil pasangan...'
                  : formattedDuration}
            </Text>
          </View>
        )}

        {/* Timer mengambang untuk Video Call aktif */}
        {session.phase === 'connected' && session.callType === 'video' && (
          <View style={styles.videoTopBar}>
            <Text style={styles.videoPeerText}>
              {session.peerName} · {formattedDuration}
            </Text>
          </View>
        )}

        {/* Kontrol Tombol Bawah */}
        {session.phase === 'incoming' ? (
          <View style={styles.incomingActions}>
            <Pressable
              onPress={() => void endCurrentCall()}
              style={[styles.roundBtn, styles.hangupBtn]}
            >
              <Ionicons name="close" size={30} color={Colors.white} />
              <Text style={styles.btnCaption}>Tolak</Text>
            </Pressable>

            <Pressable
              onPress={handleAccept}
              style={[styles.roundBtn, styles.acceptBtn]}
            >
              <Ionicons
                name={session.callType === 'video' ? 'videocam' : 'call'}
                size={28}
                color={Colors.white}
              />
              <Text style={styles.btnCaption}>Terima</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.activeControls}>
            {session.phase === 'connected' && (
              <Pressable
                onPress={toggleMic}
                style={[styles.ctrlBtn, micMuted && styles.ctrlBtnActive]}
              >
                <Ionicons
                  name={micMuted ? 'mic-off' : 'mic'}
                  size={23}
                  color={Colors.white}
                />
              </Pressable>
            )}

            {session.phase === 'connected' && session.callType === 'video' && (
              <>
                <Pressable
                  onPress={toggleCam}
                  style={[styles.ctrlBtn, camOff && styles.ctrlBtnActive]}
                >
                  <Ionicons
                    name={camOff ? 'videocam-off' : 'videocam'}
                    size={23}
                    color={Colors.white}
                  />
                </Pressable>
                <Pressable onPress={flipCam} style={styles.ctrlBtn}>
                  <Ionicons
                    name="camera-reverse"
                    size={23}
                    color={Colors.white}
                  />
                </Pressable>
              </>
            )}

            <Pressable
              onPress={() => void endCurrentCall()}
              style={[styles.ctrlBtn, styles.hangupBtn]}
            >
              <Ionicons
                name="call"
                size={24}
                color={Colors.white}
                style={{ transform: [{ rotate: '135deg' }] }}
              />
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1C1114',
    justifyContent: 'space-between',
    paddingVertical: 56,
    paddingHorizontal: 24,
  },
  fullWebView: { flex: 1, backgroundColor: '#1C1114' },
  centerInfo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  peerAvatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 3,
    borderColor: Colors.secondary,
  },
  peerFallback: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Colors.secondary,
  },
  peerInitial: { fontSize: 42, fontWeight: '800', color: Colors.white },
  peerName: { fontSize: 24, fontWeight: '800', color: Colors.white },
  callStatusText: { fontSize: 15, color: Colors.secondary, fontWeight: '600' },
  videoTopBar: {
    alignSelf: 'center',
    backgroundColor: 'rgba(28,17,20,0.65)',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 99,
  },
  videoPeerText: { color: Colors.white, fontWeight: '700', fontSize: 13 },
  incomingActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingBottom: 16,
  },
  roundBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptBtn: { backgroundColor: '#16A34A' },
  hangupBtn: { backgroundColor: Colors.error },
  btnCaption: {
    position: 'absolute',
    bottom: -24,
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  activeControls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 18,
    paddingBottom: 12,
  },
  ctrlBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlBtnActive: { backgroundColor: Colors.primary },
});
