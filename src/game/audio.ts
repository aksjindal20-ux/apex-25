export class F1AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private muted = false;
  private initialized = false;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(next ? 0 : 0.36, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (
      typeof navigator !== 'undefined' &&
      'userActivation' in navigator &&
      navigator.userActivation &&
      !navigator.userActivation.hasBeenActive
    ) {
      return;
    }
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.36;
      master.connect(ctx.destination);
      this.masterGain = master;

      // V6 Turbo-Hybrid engine synth
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 650;
      filter.Q.value = 2.4;

      const eGain = ctx.createGain();
      eGain.gain.value = 0.0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 110;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 220;

      const turbo = ctx.createOscillator();
      turbo.type = 'sine';
      turbo.frequency.value = 1200;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0.04;

      osc1.connect(filter);
      osc2.connect(filter);
      turbo.connect(turboGain);
      turboGain.connect(filter);
      filter.connect(eGain);
      eGain.connect(master);

      osc1.start();
      osc2.start();
      turbo.start();

      // Continuous filtered noise for tyre scrub / kerb rumble
      const bufLen = ctx.sampleRate * 1.5;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const sFilter = ctx.createBiquadFilter();
      sFilter.type = 'bandpass';
      sFilter.frequency.value = 950;
      sFilter.Q.value = 3.2;

      const sGain = ctx.createGain();
      sGain.gain.value = 0;

      noiseSrc.connect(sFilter);
      sFilter.connect(sGain);
      sGain.connect(master);
      noiseSrc.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.turboOsc = turbo;
      this.engineGain = eGain;
      this.engineFilter = filter;
      this.screechGain = sGain;
      this.screechFilter = sFilter;
      this.initialized = true;
    } catch {
      // AudioContext unavailable in restricted environments
    }
  }

  updateContinuous(
    active: boolean,
    rpm: number,
    throttle: number,
    slipAngleDeg: number,
    onKerb: boolean,
    speedMs: number,
    ersDeploying: boolean,
  ): void {
    if (!this.initialized || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.turboOsc || !this.engineGain || !this.engineFilter || !this.screechGain || !this.screechFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    // V6 F1 pitch: 4800..13200 RPM -> ~85..260 Hz fundamental + 2x harmonic
    const normRpm = Math.max(0, Math.min(1, (rpm - 4500) / 8700));
    const baseFreq = 82 + normRpm * 178 + (ersDeploying ? 14 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.03);
    this.turboOsc.frequency.setTargetAtTime(1100 + normRpm * 2100 + throttle * 400, now, 0.05);

    const filterCutoff = 380 + normRpm * 1500 + throttle * 650;
    this.engineFilter.frequency.setTargetAtTime(filterCutoff, now, 0.04);

    const targetGain = 0.14 + throttle * 0.14 + normRpm * 0.06;
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.04);

    // Tyre screech + kerb rumble
    const absSlip = Math.abs(slipAngleDeg);
    const slipVol = speedMs > 10 && absSlip > 6 ? Math.min(0.22, (absSlip - 6) * 0.022) : 0;
    const kerbVol = onKerb && speedMs > 8 ? 0.14 : 0;
    this.screechFilter.frequency.setTargetAtTime(onKerb ? 180 : 1080, now, 0.03);
    this.screechGain.gain.setTargetAtTime(Math.max(slipVol, kerbVol), now, 0.04);
  }

  playBeep(freq = 580, duration = 0.12, gainVal = 0.25): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playWheelGun(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(1150, now + 0.09);
    osc.frequency.setValueAtTime(760, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.2);
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playImpact(strength = 1): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
    g.gain.setValueAtTime(Math.min(0.45, 0.2 * strength), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playVictoryFanfare(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      setTimeout(() => this.playBeep(f, 0.22, 0.24), idx * 110);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
