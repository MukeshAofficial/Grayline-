import { WeaponId } from './types';

export class TacticalAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private volume = 0.75;
  private muted = false;
  private started = false;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Shared 2-second white noise buffer for shots, wind, impacts, footsteps
      const sampleRate = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      this.startAmbientWind();
      this.startAmbientMusic();
      this.started = true;
    } catch {
      // Gracefully disable audio if restricted
    }
  }

  public setVolume(vol: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public setWindIntensity(normalized: number): void {
    if (!this.windGain || !this.windFilter || !this.ctx) return;
    const lvl = Math.max(0.02, Math.min(0.24, normalized * 0.14));
    this.windGain.gain.setTargetAtTime(lvl, this.ctx.currentTime, 0.3);
    this.windFilter.frequency.setTargetAtTime(280 + normalized * 460, this.ctx.currentTime, 0.4);
  }

  public setPaused(paused: boolean): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted || paused ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  private startAmbientWind(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 380;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.06;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.windFilter = filter;
    this.windGain = gain;
  }

  private startAmbientMusic(): void {
    if (!this.ctx || !this.masterGain) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.065;
    gain.connect(this.masterGain);
    this.musicGain = gain;

    const notes = [65.41, 77.78, 73.42, 65.41, 58.27, 65.41]; // subtle low tactical drone motif
    let idx = 0;

    const triggerPulse = () => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = notes[idx % notes.length];
      idx++;

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(220, now);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.28, now + 0.8);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);

      osc.connect(lp);
      lp.connect(env);
      env.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 3.7);
    };

    triggerPulse();
    this.musicTimer = window.setInterval(triggerPulse, 3800);
  }

  public playWeaponFire(weaponId: WeaponId): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    if (weaponId === 'knife') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(240, now + 0.14);
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.28, now + 0.03);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(bp).connect(env).connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.16);
      return;
    }

    if (weaponId === 'grenade') {
      // Throw whoosh
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(600, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 0.18);
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.22, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      src.connect(lp).connect(env).connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.21);
      return;
    }

    // Gunfire noise crack + low punch
    const isSniper = weaponId === 'sniper';
    const isSuppressed = weaponId === 'pistol';
    const dur = isSniper ? 0.65 : isSuppressed ? 0.14 : 0.24;
    const vol = isSniper ? 0.72 : isSuppressed ? 0.24 : 0.44;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = jitter;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isSuppressed ? 1600 : isSniper ? 3800 : 2800, now);
    filter.frequency.exponentialRampToValueAtTime(isSniper ? 260 : 380, now + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(vol, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter).connect(env).connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.02);

    // Sub punch oscillator
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((isSniper ? 145 : isSuppressed ? 190 : 120) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + (isSniper ? 0.22 : 0.09));
    const oEnv = this.ctx.createGain();
    oEnv.gain.setValueAtTime(isSniper ? 0.58 : isSuppressed ? 0.16 : 0.3, now);
    oEnv.gain.exponentialRampToValueAtTime(0.001, now + (isSniper ? 0.24 : 0.1));
    osc.connect(oEnv).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isSniper ? 0.26 : 0.12));

    // Distant canyon tail + bolt cycle for sniper rifle
    if (isSniper) {
      window.setTimeout(() => this.playBoltCycle(), 520);
    }
  }

  private playBoltCycle(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const clicks = [0, 0.14, 0.28];
    clicks.forEach((offset, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 1 ? 680 : 920, now + offset);
      osc.frequency.exponentialRampToValueAtTime(280, now + offset + 0.045);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      osc.connect(bp).connect(g).connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    });
  }

  public playReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.55].forEach((offset, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i === 0 ? 520 : 740, now + offset);
      osc.frequency.exponentialRampToValueAtTime(190, now + offset + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.11);
    });
  }

  public playFootstep(sprint: boolean, snowOrForest: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.8 + Math.random() * 0.3;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = snowOrForest ? 620 : 410;
    filter.Q.value = snowOrForest ? 0.9 : 1.5;

    const env = this.ctx.createGain();
    const peak = sprint ? 0.16 : 0.085;
    env.gain.setValueAtTime(peak, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    src.connect(filter).connect(env).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.1);
  }

  public playHitMarker(headshot: boolean, kill: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = headshot ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1680 : kill ? 980 : 680, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 1120 : 380, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(headshot ? 0.28 : 0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playEnemyShot(pan: number, distance: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.08, Math.min(0.65, 1 - distance / 170));
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.max(450, 2600 - distance * 14);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.32 * atten, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(lp).connect(env).connect(panner).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playExplosion(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + 1.15);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.85, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    src.connect(lp).connect(env).connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.25);
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(lp).connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playHeartbeat(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.18].forEach((off, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, now + off);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.12);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + off);
      osc.stop(now + off + 0.13);
    });
  }

  public playOutcome(victory: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = victory ? [261.6, 329.6, 392.0, 523.2] : [220, 196, 164.8];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.65);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.68);
    });
  }

  public isStarted(): boolean {
    return this.started;
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
