let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function playTone(
  frequency: number,
  duration = 0.08,
  type: OscillatorType = 'square',
  volume = 0.06,
  muted = false
): void {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Audio playback safely ignored if blocked
  }
}

export function playBootChime(muted = false): void {
  if (muted) return;
  playTone(392, 0.14, 'triangle', 0.06, muted);
  setTimeout(() => playTone(523.25, 0.14, 'triangle', 0.06, muted), 95);
  setTimeout(() => playTone(659.25, 0.22, 'triangle', 0.06, muted), 190);
}

export function playRepairChime(muted = false): void {
  if (muted) return;
  playTone(440, 0.09, 'sine', 0.05, muted);
  setTimeout(() => playTone(587.33, 0.12, 'sine', 0.05, muted), 110);
  setTimeout(() => playTone(880, 0.18, 'sine', 0.05, muted), 220);
}

export function playErrorTone(muted = false): void {
  if (muted) return;
  playTone(190, 0.16, 'sawtooth', 0.05, muted);
  setTimeout(() => playTone(145, 0.2, 'sawtooth', 0.05, muted), 130);
}
