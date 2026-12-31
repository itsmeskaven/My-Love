import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';

export type UnoSfxKey = 'card_slide' | 'button_pop' | 'win_chime';

let bgmPlayer: AudioPlayer | null = null;
let sfxPlayers: Partial<Record<UnoSfxKey, AudioPlayer>> = {};
let isMuted = false;
let audioInitialized = false;

async function ensureAudioMode(): Promise<void> {
  if (audioInitialized) return;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'mixWithOthers',
    });
    audioInitialized = true;
  } catch {
    // Fallback aman jika perangkat/emulator tidak mendukung audio session
  }
}

function getOrCreateSfxPlayer(key: UnoSfxKey): AudioPlayer | null {
  if (sfxPlayers[key]) return sfxPlayers[key] ?? null;
  try {
    const source =
      key === 'card_slide'
        ? require('../../assets/audio/card_slide.wav')
        : key === 'button_pop'
          ? require('../../assets/audio/button_pop.wav')
          : require('../../assets/audio/win_chime.wav');
    const player = createAudioPlayer(source);
    player.loop = false;
    player.volume = key === 'win_chime' ? 0.55 : 0.48;
    sfxPlayers[key] = player;
    return player;
  } catch {
    return null;
  }
}

export async function startUnoBgm(): Promise<void> {
  await ensureAudioMode();
  try {
    if (!bgmPlayer) {
      bgmPlayer = createAudioPlayer(require('../../assets/audio/uno_bgm.wav'));
      bgmPlayer.loop = true;
      bgmPlayer.volume = 0.25;
    }
    bgmPlayer.muted = isMuted;
    if (!isMuted) {
      bgmPlayer.play();
    }
  } catch {
    // Fallback tanpa error jika audio gagal dimuat
  }
}

export function stopUnoBgm(): void {
  try {
    if (bgmPlayer) {
      bgmPlayer.pause();
      bgmPlayer.remove();
      bgmPlayer = null;
    }
  } catch {
    bgmPlayer = null;
  }

  for (const key of Object.keys(sfxPlayers) as UnoSfxKey[]) {
    try {
      sfxPlayers[key]?.pause();
      sfxPlayers[key]?.remove();
    } catch {
      // ignore cleanup error
    }
  }
  sfxPlayers = {};
}

export function getUnoMuted(): boolean {
  return isMuted;
}

export function toggleUnoMute(): boolean {
  isMuted = !isMuted;
  try {
    if (bgmPlayer) {
      bgmPlayer.muted = isMuted;
      if (isMuted) {
        bgmPlayer.pause();
      } else {
        bgmPlayer.play();
      }
    }
  } catch {
    // ignore toggle error
  }
  return isMuted;
}

export function playUnoSfx(key: UnoSfxKey): void {
  if (isMuted) return;
  try {
    const player = getOrCreateSfxPlayer(key);
    if (!player) return;
    void player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // Fallback aman tanpa crash
  }
}
