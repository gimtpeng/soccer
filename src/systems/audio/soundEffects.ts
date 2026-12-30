// Procedural Web Audio Football Sound Effects Engine (zero external asset dependencies)

class FootballAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crowdSource: AudioBufferSourceNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  public muted = false;
  public masterVolume = 0.85;

  public setVolume(v: number): void {
    this.masterVolume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
    }
  }

  private out(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.masterVolume <= 0.001 || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.masterVolume;
        this.masterGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playKick(type: 'pass' | 'shoot' | 'power' | 'chip' | 'header' = 'pass'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'header') {
      // Forehead-on-leather dull "퍽!" header thud
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }

    // Core leather impact body
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type === 'power' ? 'sawtooth' : type === 'pass' ? 'sine' : 'triangle';

    const startFreq =
      type === 'power' ? 165 : type === 'shoot' ? 175 : type === 'chip' ? 275 : 230;
    const endFreq = type === 'power' ? 26 : type === 'shoot' ? 40 : type === 'chip' ? 105 : 78;
    const dur = type === 'power' ? 0.26 : type === 'shoot' ? 0.16 : type === 'chip' ? 0.11 : 0.095;
    const vol = type === 'power' ? 0.46 : type === 'shoot' ? 0.31 : type === 'chip' ? 0.2 : 0.19;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + dur + 0.02);

    // Crisp boot-leather contact transient ("툭" for pass / explosive "펑!" air crack for power shot!)
    const snapDur = type === 'power' ? 0.12 : 0.045;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * snapDur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.2);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(type === 'power' ? 950 : type === 'pass' ? 1650 : 1250, now);
    filt.Q.setValueAtTime(1.4, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(type === 'power' ? 0.36 : type === 'shoot' ? 0.2 : 0.12, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + snapDur);
    noise.connect(filt);
    filt.connect(ng);
    ng.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + snapDur + 0.01);
  }

  public playWhistle(style: 'short' | 'long' | 'fulltime' = 'short'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const triggerBlast = (startOffset: number, dur: number, vol = 0.14) => {
      const now = ctx.currentTime + startOffset;
      const carrier = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(2860, now);
      lfo.frequency.setValueAtTime(38, now);
      lfoGain.gain.setValueAtTime(145, now);

      lfo.connect(lfoGain);
      lfoGain.connect(carrier.frequency);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.025);
      gain.gain.setValueAtTime(vol, now + dur - 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      // Subtle stadium reverb echo tail
      const delay = ctx.createDelay();
      delay.delayTime.setValueAtTime(0.14, now);
      const echoGain = ctx.createGain();
      echoGain.gain.setValueAtTime(0.32, now);

      carrier.connect(gain);
      gain.connect(this.out(ctx));
      gain.connect(delay);
      delay.connect(echoGain);
      echoGain.connect(this.out(ctx));

      lfo.start(now);
      carrier.start(now);
      lfo.stop(now + dur + 0.04);
      carrier.stop(now + dur + 0.04);
    };

    if (style === 'fulltime') {
      triggerBlast(0, 0.22, 0.14);
      triggerBlast(0.3, 0.22, 0.14);
      triggerBlast(0.62, 0.62, 0.16);
    } else {
      triggerBlast(0, style === 'long' ? 0.5 : 0.22, 0.14);
    }
  }

  public playPostHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Metallic goalpost/crossbar resonant "CLANG!" (깡!)
    const freqs = [310, 625, 1180, 1790];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.55);

      const amp = idx === 0 ? 0.34 : idx === 1 ? 0.22 : 0.11;
      const dur = idx === 0 ? 0.58 : 0.42 - idx * 0.06;
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain);
      gain.connect(this.out(ctx));
      osc.start(now);
      osc.stop(now + dur + 0.02);
    });
  }

  public playCrowdOoh(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 1.15;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + dur);
    filter.Q.setValueAtTime(1.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + dur);
  }

  public playCardStinger(isRed = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isRed ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isRed ? 220 : 440, now);
    osc.frequency.exponentialRampToValueAtTime(isRed ? 140 : 520, now + 0.24);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playCrowdGoal(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 3.2;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.75;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    // Swelling stadium eruption -> sustained roar -> natural gradual fade
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.linearRampToValueAtTime(1350, now + 0.45);
    filter.frequency.linearRampToValueAtTime(1020, now + 1.6);
    filter.frequency.exponentialRampToValueAtTime(520, now + dur);
    filter.Q.setValueAtTime(0.85, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.22);
    gain.gain.setValueAtTime(0.26, now + 1.3);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + dur);
  }

  public playTackle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Layered grass-rip slide scrape ("스으윽-탁!") + boot/body thud
    const dur = 0.28;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - (i / data.length) * 0.75);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.frequency.exponentialRampToValueAtTime(480, now + dur);
    filter.Q.setValueAtTime(0.85, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + dur);

    // Body/ball contact thump
    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(110, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.1);
    tg.gain.setValueAtTime(0.2, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    thump.connect(tg);
    tg.connect(this.out(ctx));
    thump.start(now);
    thump.stop(now + 0.12);
  }

  public playChampionFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Triumphant brass fanfare arpeggio + grand major chord
    const notes: Array<[number, number, number, number]> = [
      [523.25, 0.0, 0.22, 0.16],   // C5
      [659.25, 0.16, 0.22, 0.16],  // E5
      [783.99, 0.32, 0.24, 0.18],  // G5
      [1046.5, 0.52, 1.35, 0.22],  // C6
      [523.25, 0.52, 1.35, 0.12],  // C5 harmony
      [659.25, 0.52, 1.35, 0.12],  // E5 harmony
      [783.99, 0.52, 1.35, 0.13],  // G5 harmony
    ];

    notes.forEach(([freq, offset, dur, vol]) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + offset);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now + offset);
      filter.frequency.exponentialRampToValueAtTime(950, now + offset + dur);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(vol, now + offset + 0.04);
      gain.gain.setValueAtTime(vol * 0.85, now + offset + dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.out(ctx));
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.04);
    });

    // Stadium eruption roar
    this.playCrowdGoal();
  }

  public playCrowdBoo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 2.1;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.7;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    // Low resonant hostile stadium booing ("BOOOOOO!")
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.linearRampToValueAtTime(260, now + dur);
    filter.Q.setValueAtTime(2.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + dur);
  }

  public playCameraShutter(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.085, 0.17].forEach((off) => {
      const dur = 0.04;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200, now + off);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + dur);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.out(ctx));
      src.start(now + off);
      src.stop(now + off + dur);
    });
  }

  public playSlipFail(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Comedic downward whiff + turf thud!
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.36);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + 0.4);
  }

  /** Crisp EA FC Green Timed Finishing crystalline harmonic chime */
  public playTimedFinishChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1318.5, 1760].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.035);
      g.gain.setValueAtTime(0.12, now + idx * 0.035);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.035 + 0.24);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(now + idx * 0.035);
      osc.stop(now + idx * 0.035 + 0.26);
    });
  }

  /** FC Online Card Enhancement (+1~+8) Success Fanfare! */
  public playUpgradeSuccess(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(2800, now + idx * 0.07);
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      g.gain.setValueAtTime(0.11, now + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.45);
      osc.connect(f);
      f.connect(g);
      g.connect(this.out(ctx));
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.48);
    });
  }

  /** FC Online Card Enhancement Fail Glass-Crack Thud */
  public playUpgradeFail(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 174.6].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + idx * 0.14 + 0.35);
      g.gain.setValueAtTime(0.14, now + idx * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.38);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.4);
    });
  }

  /** Stadium Goal Horn + Crowd Roar Swell for Home Goals & Training Arena Target Hits! */
  public playGoalRoar(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Deep Brass Stadium Goal Horn (two detuned sawtooth oscillators through warm lowpass)
    [146.83, 220.0, 293.66].forEach((freq) => {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(950, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.065, now + 0.08);
      g.gain.setValueAtTime(0.06, now + 0.72);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.out(ctx));
      osc.start(now);
      osc.stop(now + 1.3);
    });

    // 2. Layered Crowd Eruption Swell
    const dur = 2.1;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(720, now);
    bp.Q.setValueAtTime(0.85, now);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(0.24, now + 0.25);
    cg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(cg);
    cg.connect(this.out(ctx));
    src.start(now);
    src.stop(now + dur);
  }

  /** Dramatic Stadium Crowd Gasp on Hard Fouls, Cards & Crossbar Hits */
  public playCrowdGasp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.65;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const env = Math.sin((i / d.length) * Math.PI);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + dur);
    bp.Q.setValueAtTime(1.4, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.out(ctx));
    src.start(now);
    src.stop(now + dur);
  }

  /** Crisp Ascending Tiki-Taka Pass Streak Audio Ping */
  public playPassStreakChime(streak: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = streak >= 10 ? 784 : streak >= 8 ? 659.25 : 523.25;
    [base, base * 1.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.setValueAtTime(0.085, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.18);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.2);
    });
  }

  /** Subtle Stadium Tension Heartbeat / Bass Drum Thump for 82'+ Close Thriller Finishes! */
  public playHeartbeatPulse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.22].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 64 : 56, now + offset);
      osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.14);
      g.gain.setValueAtTime(i === 0 ? 0.14 : 0.09, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);
      osc.connect(g);
      g.connect(this.out(ctx));
      osc.start(now + offset);
      osc.stop(now + offset + 0.16);
    });
  }

  /** Stadium Crowd "Olé!" Cheer Swell when a 5-Star Skill Move beats a defender! */
  public playCrowdOle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.55;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length;
      const env = Math.sin(u * Math.PI) * (0.4 + 0.6 * u);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1180, now + dur * 0.72);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.out(ctx));
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /** Iconic Crisp Nylon Goal-Net Swish ("촥!") when a shot slams into the back of the net! */
  public playNetSwish(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.28;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const env = Math.sin((i / d.length) * Math.PI) * Math.pow(1 - i / d.length, 0.85);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.frequency.exponentialRampToValueAtTime(880, now + dur);
    hp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.out(ctx));
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /**
   * Subtle Live 60,000-Seat Stadium Crowd Murmur & Emotional Swell Soundscape
   * Modulates filter brightness & volume smoothly from `stadiumFx.crowdExcitement` (0..1) and rainy weather!
   */
  public updateCrowdAmbience(excitement: number, isRaining = false): void {
    if (this.muted || this.masterVolume <= 0.001) {
      if (this.crowdGain && this.ctx) {
        this.crowdGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      }
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;

    if (!this.crowdSource) {
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 3.0);
      const buf = this.ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      // Warm pink-ish stadium crowd murmur noise (zero harsh hiss!)
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = (b0 + b1 + b2) * 0.55;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520;
      bp.Q.value = 0.65;

      const g = this.ctx.createGain();
      g.gain.value = 0.025;

      src.connect(bp);
      bp.connect(g);
      g.connect(this.out(this.ctx));
      src.start();

      this.crowdSource = src;
      this.crowdFilter = bp;
      this.crowdGain = g;
    }

    const ex = Math.max(0, Math.min(1, excitement));
    const now = this.ctx.currentTime;
    this.crowdGain?.gain.setTargetAtTime(0.024 + ex * 0.068 + (isRaining ? 0.018 : 0), now, 0.25);
    this.crowdFilter?.frequency.setTargetAtTime(440 + ex * 480 + (isRaining ? 360 : 0), now, 0.25);
  }

  public stopCrowdAmbience(): void {
    try {
      this.crowdSource?.stop();
      this.crowdSource?.disconnect();
    } catch {
      // ignore
    }
    this.crowdSource = null;
    this.crowdGain = null;
    this.crowdFilter = null;
  }
}

export const footballAudio = new FootballAudioEngine();

