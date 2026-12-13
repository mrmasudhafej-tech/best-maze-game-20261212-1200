// Tiny WebAudio synth for Lantern Hollow: every sound is generated here with
// oscillators, no audio files, no network. A short chime for embers, a soft
// step tick, a thorn buzz, a wisp whoosh and a rising finish arpeggio.
export class LanternAudio {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.context) return this.context;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    this.context = new AudioContextClass();
    return this.context;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(frequency, durationSeconds, type, volume, delaySeconds = 0) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + delaySeconds;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSeconds);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + durationSeconds + 0.05);
  }

  playStep() {
    this.playTone(190, 0.06, 'triangle', 0.05);
  }

  playEmber() {
    this.playTone(660, 0.18, 'sine', 0.12);
    this.playTone(990, 0.24, 'sine', 0.1, 0.08);
  }

  playThorn() {
    this.playTone(110, 0.22, 'sawtooth', 0.08);
  }

  playWisp() {
    this.playTone(520, 0.35, 'sine', 0.1);
    this.playTone(340, 0.35, 'sine', 0.08, 0.1);
  }

  playGate() {
    this.playTone(440, 0.3, 'sine', 0.11);
    this.playTone(554, 0.3, 'sine', 0.11, 0.12);
    this.playTone(659, 0.4, 'sine', 0.11, 0.24);
  }

  playWin() {
    [523, 659, 784, 1047].forEach((frequency, i) => {
      this.playTone(frequency, 0.35, 'sine', 0.12, i * 0.13);
    });
  }

  playFlare() {
    this.playTone(880, 0.3, 'sine', 0.09);
    this.playTone(1175, 0.35, 'sine', 0.07, 0.09);
  }
}
