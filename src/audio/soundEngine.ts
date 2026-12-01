import { EngineSoundProfile, WeatherMode } from '../types/game';

interface EngineProfileParams {
  osc1Type: OscillatorType;
  osc2Type: OscillatorType;
  baseHz: number;
  maxHzSpan: number;
  harmonicRatio: number;
  filterBase: number;
  filterSpan: number;
  filterQ: number;
  gainBase: number;
  turboWhine: number; // 0 for non-turbo, >0 for turbo whistle
}

const ENGINE_PROFILES: Record<EngineSoundProfile, EngineProfileParams> = {
  ordinary_diesel: {
    osc1Type: 'sawtooth',
    osc2Type: 'square',
    baseHz: 31,
    maxHzSpan: 56,
    harmonicRatio: 1.5,
    filterBase: 105,
    filterSpan: 240,
    filterQ: 2.8,
    gainBase: 0.088,
    turboWhine: 0,
  },
  express_diesel: {
    osc1Type: 'sawtooth',
    osc2Type: 'triangle',
    baseHz: 37,
    maxHzSpan: 68,
    harmonicRatio: 1.98,
    filterBase: 130,
    filterSpan: 310,
    filterQ: 3.1,
    gainBase: 0.082,
    turboWhine: 0.012,
  },
  volvo_coach: {
    osc1Type: 'triangle',
    osc2Type: 'sine',
    baseHz: 44,
    maxHzSpan: 76,
    harmonicRatio: 2.02,
    filterBase: 165,
    filterSpan: 340,
    filterQ: 1.9,
    gainBase: 0.075,
    turboWhine: 0.024,
  },
  city_diesel: {
    osc1Type: 'sawtooth',
    osc2Type: 'triangle',
    baseHz: 34,
    maxHzSpan: 64,
    harmonicRatio: 1.75,
    filterBase: 120,
    filterSpan: 270,
    filterQ: 2.5,
    gainBase: 0.084,
    turboWhine: 0.005,
  },
  volvo_city: {
    osc1Type: 'triangle',
    osc2Type: 'triangle',
    baseHz: 42,
    maxHzSpan: 74,
    harmonicRatio: 2.0,
    filterBase: 155,
    filterSpan: 330,
    filterQ: 2.1,
    gainBase: 0.074,
    turboWhine: 0.02,
  },
  tractor_diesel: {
    osc1Type: 'sawtooth',
    osc2Type: 'square',
    baseHz: 23,
    maxHzSpan: 44,
    harmonicRatio: 1.5,
    filterBase: 92,
    filterSpan: 215,
    filterQ: 3.4,
    gainBase: 0.095,
    turboWhine: 0,
  },
  truck_diesel: {
    osc1Type: 'sawtooth',
    osc2Type: 'triangle',
    baseHz: 29,
    maxHzSpan: 52,
    harmonicRatio: 1.75,
    filterBase: 112,
    filterSpan: 255,
    filterQ: 2.6,
    gainBase: 0.09,
    turboWhine: 0.015,
  },
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private currentProfile: EngineSoundProfile = 'ordinary_diesel';

  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornOsc3: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private hornActive = false;

  private rainGain: GainNode | null = null;
  private rainBedFilter: BiquadFilterNode | null = null;
  private rainPatterFilter: BiquadFilterNode | null = null;
  private rainPatterGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private weather: WeatherMode = 'sunny';
  private rainTargetLevel = 0;
  private rainPausedFactor = 1;
  private rainInteriorDamping = false;

  private generatorOsc1: OscillatorNode | null = null;
  private generatorOsc2: OscillatorNode | null = null;
  private generatorGain: GainNode | null = null;
  private generatorRunning = false;

  private volume = 0.75;
  private muted = false;
  private started = false;

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.85,
        this.ctx.currentTime,
        0.04
      );
    }
    this.applyRainGain(0.08);
    this.applyGeneratorGain(0.08);
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.volume * 0.85,
        this.ctx.currentTime,
        0.05
      );
    }
    this.applyRainGain(0.08);
    this.applyGeneratorGain(0.08);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public applySoundSettings(settings: { volume?: number; muted?: boolean }): void {
    if (typeof settings.volume === 'number') {
      this.setVolume(settings.volume);
    }
    if (typeof settings.muted === 'boolean') {
      this.setMuted(settings.muted);
    }
  }

  public setEngineProfile(profile: EngineSoundProfile): void {
    this.currentProfile = profile;
    const params = ENGINE_PROFILES[profile];
    if (this.engineOsc1) {
      this.engineOsc1.type = params.osc1Type;
    }
    if (this.engineOsc2) {
      this.engineOsc2.type = params.osc2Type;
    }
    if (this.engineFilter && this.ctx) {
      this.engineFilter.Q.setTargetAtTime(params.filterQ, this.ctx.currentTime, 0.08);
    }
  }

  public ensureStarted(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.85;
      this.masterGain.connect(this.ctx.destination);

      const params = ENGINE_PROFILES[this.currentProfile];

      // Diesel / Volvo bus engine synthesizer
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = params.filterBase;
      this.engineFilter.Q.value = params.filterQ;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0001;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = params.osc1Type;
      this.engineOsc1.frequency.value = params.baseHz;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = params.osc2Type;
      this.engineOsc2.frequency.value = params.baseHz * params.harmonicRatio;

      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 920;

      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0.0001;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.masterGain);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.turboOsc.start();

      // Seamless stereo looping procedural rain ambient audio
      const loopSeconds = 4;
      const bufferSize = this.ctx.sampleRate * loopSeconds;
      const fadeSamples = Math.floor(this.ctx.sampleRate * 0.25);
      const noiseBuffer = this.ctx.createBuffer(2, bufferSize, this.ctx.sampleRate);

      for (let ch = 0; ch < 2; ch++) {
        const output = noiseBuffer.getChannelData(ch);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          // Paul Kellet pink-noise approximation for natural rain spectrum
          b0 = 0.99765 * b0 + white * 0.099046;
          b1 = 0.963 * b1 + white * 0.2965164;
          b2 = 0.57 * b2 + white * 1.0526913;
          const droplet = Math.random() > 0.996 ? (Math.random() * 2 - 1) * 0.45 : 0;
          output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11 + droplet;
        }
        // Equal-power crossfade over loop boundary to guarantee zero audible click
        for (let i = 0; i < fadeSamples; i++) {
          const t = i / fadeSamples;
          const fadeIn = Math.sin(t * Math.PI * 0.5);
          const fadeOut = Math.cos(t * Math.PI * 0.5);
          const tailIdx = bufferSize - fadeSamples + i;
          const headVal = output[i];
          const tailVal = output[tailIdx];
          const blended = tailVal * fadeOut + headVal * fadeIn;
          output[i] = blended;
          output[tailIdx] = tailVal * fadeIn + headVal * fadeOut;
        }
      }

      this.rainSource = this.ctx.createBufferSource();
      this.rainSource.buffer = noiseBuffer;
      this.rainSource.loop = true;

      this.rainBedFilter = this.ctx.createBiquadFilter();
      this.rainBedFilter.type = 'lowpass';
      this.rainBedFilter.frequency.value = this.rainInteriorDamping ? 760 : 1450;
      this.rainBedFilter.Q.value = 0.6;

      this.rainPatterFilter = this.ctx.createBiquadFilter();
      this.rainPatterFilter.type = 'bandpass';
      this.rainPatterFilter.frequency.value = 3400;
      this.rainPatterFilter.Q.value = 0.85;

      this.rainPatterGain = this.ctx.createGain();
      this.rainPatterGain.gain.value = this.rainInteriorDamping ? 0.14 : 0.36;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;

      this.rainSource.connect(this.rainBedFilter);
      this.rainBedFilter.connect(this.rainGain);

      this.rainSource.connect(this.rainPatterFilter);
      this.rainPatterFilter.connect(this.rainPatterGain);
      this.rainPatterGain.connect(this.rainGain);

      this.rainGain.connect(this.masterGain);
      this.rainSource.start();

      // Silent 125 kVA diesel generator hum (steady 50Hz/100Hz low-pass pulse)
      const genFilter = this.ctx.createBiquadFilter();
      genFilter.type = 'lowpass';
      genFilter.frequency.value = 195;
      genFilter.Q.value = 1.4;

      this.generatorGain = this.ctx.createGain();
      this.generatorGain.gain.value = 0.0001;

      this.generatorOsc1 = this.ctx.createOscillator();
      this.generatorOsc1.type = 'sawtooth';
      this.generatorOsc1.frequency.value = 50;

      this.generatorOsc2 = this.ctx.createOscillator();
      this.generatorOsc2.type = 'triangle';
      this.generatorOsc2.frequency.value = 100;

      this.generatorOsc1.connect(genFilter);
      this.generatorOsc2.connect(genFilter);
      genFilter.connect(this.generatorGain);
      this.generatorGain.connect(this.masterGain);

      this.generatorOsc1.start();
      this.generatorOsc2.start();

      this.started = true;
      if (this.rainTargetLevel > 0) {
        this.applyRainGain(0.55);
      }
      if (this.generatorRunning) {
        this.applyGeneratorGain(0.35);
      }
    } catch {
      // Audio blocked or unsupported
    }
  }

  public updateEngine(rpmRatio: number, throttle: number, active: boolean): void {
    if (
      !this.ctx ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineFilter ||
      !this.engineGain ||
      !this.turboOsc ||
      !this.turboGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.15);
      this.turboGain.gain.setTargetAtTime(0.0001, now, 0.12);
      return;
    }

    const params = ENGINE_PROFILES[this.currentProfile];
    const baseFreq = params.baseHz + rpmRatio * params.maxHzSpan;
    const cutoff = params.filterBase + rpmRatio * params.filterSpan + throttle * 115;
    const vol = params.gainBase + rpmRatio * 0.068 + throttle * 0.042;

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * params.harmonicRatio, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);

    const turboFreq = 780 + rpmRatio * 1400 + throttle * 320;
    const turboVol = params.turboWhine * Math.max(0, rpmRatio * 0.8 + throttle * 0.35 - 0.15);
    this.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.08);
    this.turboGain.gain.setTargetAtTime(Math.max(0.0001, turboVol), now, 0.08);
  }

  public playEnginePreviewPulse(profile: EngineSoundProfile): void {
    this.setEngineProfile(profile);
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;

    const params = ENGINE_PROFILES[profile];
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = params.osc1Type;
    osc2.type = params.osc2Type;
    filter.type = 'lowpass';
    filter.Q.value = params.filterQ;

    osc1.frequency.setValueAtTime(params.baseHz * 1.05, now);
    osc1.frequency.exponentialRampToValueAtTime(params.baseHz + params.maxHzSpan * 0.82, now + 0.34);
    osc1.frequency.exponentialRampToValueAtTime(params.baseHz * 1.1, now + 0.78);

    osc2.frequency.setValueAtTime(params.baseHz * 1.05 * params.harmonicRatio, now);
    osc2.frequency.exponentialRampToValueAtTime(
      (params.baseHz + params.maxHzSpan * 0.82) * params.harmonicRatio,
      now + 0.34
    );
    osc2.frequency.exponentialRampToValueAtTime(params.baseHz * 1.1 * params.harmonicRatio, now + 0.78);

    filter.frequency.setValueAtTime(params.filterBase, now);
    filter.frequency.exponentialRampToValueAtTime(params.filterBase + params.filterSpan * 0.9, now + 0.34);
    filter.frequency.exponentialRampToValueAtTime(params.filterBase + 30, now + 0.78);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.85);
    osc2.stop(now + 0.85);

    if (params.turboWhine > 0) {
      const turbo = this.ctx.createOscillator();
      const tGain = this.ctx.createGain();
      turbo.type = 'sine';
      turbo.frequency.setValueAtTime(900, now);
      turbo.frequency.exponentialRampToValueAtTime(2100, now + 0.35);
      turbo.frequency.exponentialRampToValueAtTime(1050, now + 0.78);
      tGain.gain.setValueAtTime(0.0001, now);
      tGain.gain.linearRampToValueAtTime(params.turboWhine * 1.4, now + 0.22);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      turbo.connect(tGain);
      tGain.connect(this.masterGain);
      turbo.start(now);
      turbo.stop(now + 0.82);
    }
  }

  public setWeather(weather: WeatherMode): void {
    this.weather = weather;
    const targetLevel =
      weather === 'thunderstorm'
        ? 1.0
        : weather === 'heavy_rain'
          ? 0.9
          : weather === 'light_rain'
            ? 0.48
            : 0;
    this.rainTargetLevel = targetLevel;
    this.applyRainGain(targetLevel > 0 ? 0.55 : 0.65);
  }

  public getWeather(): WeatherMode {
    return this.weather;
  }

  public playThunder(intensity = 0.85): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain || this.muted || this.volume <= 0.001) return;

    const now = this.ctx.currentTime;
    const dur = 2.6;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      const t = i / bufferSize;
      // Sharp crack at t=0.04 followed by rolling multi-echo tail
      const crack = t < 0.08 ? Math.sin((t / 0.08) * Math.PI) * 1.4 : 0;
      const rumble = Math.pow(1 - t, 1.35) * (0.65 + 0.35 * Math.sin(t * 28));
      data[i] = lastOut * (crack + rumble) * 3.8;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + dur);

    const g = this.ctx.createGain();
    const peak = Math.max(0.05, Math.min(0.45, intensity * 0.36 * (this.rainInteriorDamping ? 0.62 : 1)));
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  public setRainIntensity(level: number): void {
    this.rainTargetLevel = Math.max(0, Math.min(1, level));
    this.applyRainGain(0.45);
  }

  public setRainContext(paused: boolean, interior: boolean): void {
    this.rainPausedFactor = paused ? 0.25 : 1;
    this.rainInteriorDamping = interior;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.rainBedFilter) {
        this.rainBedFilter.frequency.setTargetAtTime(interior ? 760 : 1450, now, 0.25);
      }
      if (this.rainPatterGain) {
        this.rainPatterGain.gain.setTargetAtTime(interior ? 0.14 : 0.36, now, 0.25);
      }
    }
    this.applyRainGain(0.25);
  }

  private applyRainGain(timeConstant = 0.5): void {
    if (!this.ctx || !this.rainGain) return;
    const effectiveGain =
      this.muted || this.volume <= 0.001
        ? 0
        : this.rainTargetLevel * this.rainPausedFactor * 0.28;
    this.rainGain.gain.setTargetAtTime(effectiveGain, this.ctx.currentTime, timeConstant);
  }

  public setGeneratorRunning(on: boolean): void {
    this.generatorRunning = on;
    if (on) this.ensureStarted();
    this.applyGeneratorGain(0.22);
  }

  public isGeneratorRunning(): boolean {
    return this.generatorRunning;
  }

  private applyGeneratorGain(timeConstant = 0.2): void {
    if (!this.ctx || !this.generatorGain) return;
    const effective =
      this.generatorRunning && !this.muted && this.volume > 0.001 ? 0.036 : 0.0001;
    this.generatorGain.gain.setTargetAtTime(effective, this.ctx.currentTime, timeConstant);
  }

  public startHorn(): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain || this.hornActive) return;
    this.hornActive = true;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1850;

    this.hornGain = this.ctx.createGain();
    this.hornGain.gain.setValueAtTime(0.001, now);
    this.hornGain.gain.exponentialRampToValueAtTime(0.22, now + 0.04);

    // Classic Indian highway bus dual-tone air horn chord
    this.hornOsc1 = this.ctx.createOscillator();
    this.hornOsc1.type = 'sawtooth';
    this.hornOsc1.frequency.setValueAtTime(340, now);
    this.hornOsc1.frequency.exponentialRampToValueAtTime(355, now + 0.06);

    this.hornOsc2 = this.ctx.createOscillator();
    this.hornOsc2.type = 'sawtooth';
    this.hornOsc2.frequency.setValueAtTime(432, now);
    this.hornOsc2.frequency.exponentialRampToValueAtTime(446, now + 0.06);

    this.hornOsc3 = this.ctx.createOscillator();
    this.hornOsc3.type = 'triangle';
    this.hornOsc3.frequency.setValueAtTime(530, now);

    this.hornOsc1.connect(filter);
    this.hornOsc2.connect(filter);
    this.hornOsc3.connect(filter);
    filter.connect(this.hornGain);
    this.hornGain.connect(this.masterGain);

    this.hornOsc1.start(now);
    this.hornOsc2.start(now);
    this.hornOsc3.start(now);
  }

  public stopHorn(): void {
    if (!this.ctx || !this.hornActive || !this.hornGain) return;
    this.hornActive = false;
    const now = this.ctx.currentTime;
    const gain = this.hornGain;
    const o1 = this.hornOsc1;
    const o2 = this.hornOsc2;
    const o3 = this.hornOsc3;

    gain.gain.setTargetAtTime(0.0001, now, 0.03);
    window.setTimeout(() => {
      try {
        o1?.stop();
        o2?.stop();
        o3?.stop();
        o1?.disconnect();
        o2?.disconnect();
        o3?.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    }, 140);

    this.hornOsc1 = null;
    this.hornOsc2 = null;
    this.hornOsc3 = null;
    this.hornGain = null;
  }

  public playIndicatorTick(high: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = high ? 960 : 720;
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playAirBrake(): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.22);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  public playBoardingChime(): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = now + idx * 0.07;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playGearShift(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playDoorSound(opening: boolean): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Pneumatic air door hiss
    const dur = 0.34;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opening ? 1400 : 950, now);
    filter.frequency.linearRampToValueAtTime(opening ? 2200 : 620, now + dur);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);

    // Latch click
    const latch = this.ctx.createOscillator();
    const lGain = this.ctx.createGain();
    latch.type = 'square';
    latch.frequency.value = opening ? 320 : 210;
    const tLatch = opening ? now + 0.02 : now + 0.27;
    lGain.gain.setValueAtTime(0.05, tLatch);
    lGain.gain.exponentialRampToValueAtTime(0.0001, tLatch + 0.05);
    latch.connect(lGain);
    lGain.connect(this.masterGain);
    latch.start(tLatch);
    latch.stop(tLatch + 0.055);
  }

  public playPassengerCrowd(): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Soft conductor ticket-bell + subtle passenger boarding murmur tones
    const bellNotes = [660, 880];
    bellNotes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const t = now + idx * 0.14;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playImpact(): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public dispose(): void {
    this.stopHorn();
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.turboOsc?.stop();
      this.rainSource?.stop();
      this.rainSource?.disconnect();
      this.rainBedFilter?.disconnect();
      this.rainPatterFilter?.disconnect();
      this.rainPatterGain?.disconnect();
      this.rainGain?.disconnect();
      this.generatorOsc1?.stop();
      this.generatorOsc2?.stop();
      this.generatorOsc1?.disconnect();
      this.generatorOsc2?.disconnect();
      this.generatorGain?.disconnect();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.rainSource = null;
    this.rainBedFilter = null;
    this.rainPatterFilter = null;
    this.rainPatterGain = null;
    this.rainGain = null;
    this.generatorOsc1 = null;
    this.generatorOsc2 = null;
    this.generatorGain = null;
    this.started = false;
  }
}

export const soundEngine = new SoundEngine();
