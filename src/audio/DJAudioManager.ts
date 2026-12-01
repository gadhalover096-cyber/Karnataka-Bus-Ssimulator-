import { DJAudioState, DJEqualizerPreset, DJTrackInfo } from '../types/game';

const BUILTIN_TRACKS: DJTrackInfo[] = [
  {
    id: 'builtin_bagalkot_dhol',
    title: 'Bagalkot Jatra Bass (Procedural)',
    artist: 'Karnataka Sound System',
    source: 'builtin_synth',
    durationSec: 120,
    synthPatternId: 0,
  },
  {
    id: 'builtin_badami_procession',
    title: 'Badami Utsav Folk Mix (Procedural)',
    artist: 'North KA Roadshow',
    source: 'builtin_synth',
    durationSec: 140,
    synthPatternId: 1,
  },
  {
    id: 'builtin_krishna_night',
    title: 'Krishna Sangam Club Drop (Procedural)',
    artist: 'DJ Tractor Live Rig',
    source: 'builtin_synth',
    durationSec: 150,
    synthPatternId: 2,
  },
];

const EQ_PRESETS: Record<DJEqualizerPreset, { bass: number; mid: number; treble: number }> = {
  flat: { bass: 0, mid: 0, treble: 0 },
  bass_boost: { bass: 9, mid: -1, treble: 2 },
  festival: { bass: 7, mid: 3, treble: 5 },
  vocal: { bass: -2, mid: 5, treble: 4 },
  club: { bass: 8, mid: -2, treble: 6 },
};

class DJAudioManager {
  private ctx: AudioContext | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private midFilter: BiquadFilterNode | null = null;
  private trebleFilter: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private spatialGain: GainNode | null = null;
  private stereoPanner: StereoPannerNode | null = null;
  private masterGain: GainNode | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  private freqBins: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private synthStepTimer = 0;
  private synthStep = 0;
  private syntheticEnergy = 0;

  private tracks: DJTrackInfo[] = [...BUILTIN_TRACKS];
  private currentTrackIndex = 0;
  private isPlaying = false;
  private currentTimeSec = 0;
  private volume = 0.85;
  private muted = false;
  private bassDb = 5;
  private trebleDb = 3;
  private eqPreset: DJEqualizerPreset = 'bass_boost';
  private ch1Gain = 1.0;
  private ch2Gain = 1.0;
  private crossfader = 0.0;
  private micGain = 0.25;
  private errorMessage: string | null = null;

  private lowBassEnergy = 0;
  private midEnergy = 0;
  private highEnergy = 0;
  private beatPulse = 0;
  private spatialDistanceGain = 1.0;
  private spatialPan = 0;
  private pausedByMenu = false;

  private listeners = new Set<(state: DJAudioState) => void>();
  private notifyTimer = 0;

  public subscribe(fn: (state: DJAudioState) => void): () => void {
    this.listeners.add(fn);
    fn(this.getState());
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    const snap = this.getState();
    this.listeners.forEach((fn) => fn(snap));
  }

  public getState(): DJAudioState {
    const track = this.tracks[this.currentTrackIndex] ?? this.tracks[0];
    const duration =
      track?.source === 'local_file' && this.audioEl && Number.isFinite(this.audioEl.duration)
        ? this.audioEl.duration
        : track?.durationSec || 120;
    const cur =
      track?.source === 'local_file' && this.audioEl
        ? this.audioEl.currentTime || 0
        : this.currentTimeSec;

    return {
      isPlaying: this.isPlaying,
      currentTrackIndex: this.currentTrackIndex,
      currentTimeSec: cur,
      durationSec: duration,
      volume: this.volume,
      muted: this.muted,
      bassDb: this.bassDb,
      trebleDb: this.trebleDb,
      eqPreset: this.eqPreset,
      lowBassEnergy: this.lowBassEnergy,
      midEnergy: this.midEnergy,
      highEnergy: this.highEnergy,
      beatPulse: this.beatPulse,
      ch1Gain: this.ch1Gain,
      ch2Gain: this.ch2Gain,
      crossfader: this.crossfader,
      micGain: this.micGain,
      tracks: this.tracks,
      errorMessage: this.errorMessage,
    };
  }

  private ensureContext(): boolean {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.errorMessage = 'Web Audio API is unavailable on this device.';
      return false;
    }

    try {
      this.ctx = new AudioCtx();

      this.bassFilter = this.ctx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 105;
      this.bassFilter.gain.value = this.bassDb;

      this.midFilter = this.ctx.createBiquadFilter();
      this.midFilter.type = 'peaking';
      this.midFilter.frequency.value = 1100;
      this.midFilter.Q.value = 0.9;
      this.midFilter.gain.value = EQ_PRESETS[this.eqPreset].mid;

      this.trebleFilter = this.ctx.createBiquadFilter();
      this.trebleFilter.type = 'highshelf';
      this.trebleFilter.frequency.value = 5600;
      this.trebleFilter.gain.value = this.trebleDb;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.65;
      this.freqBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.spatialGain = this.ctx.createGain();
      this.spatialGain.gain.value = 1;

      this.stereoPanner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.9;

      this.bassFilter.connect(this.midFilter);
      this.midFilter.connect(this.trebleFilter);
      this.trebleFilter.connect(this.analyser);
      this.analyser.connect(this.spatialGain);
      if (this.stereoPanner) {
        this.spatialGain.connect(this.stereoPanner);
        this.stereoPanner.connect(this.masterGain);
      } else {
        this.spatialGain.connect(this.masterGain);
      }
      this.masterGain.connect(this.ctx.destination);

      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.preload = 'auto';
      this.audioEl.addEventListener('ended', () => {
        this.nextTrack();
      });
      this.audioEl.addEventListener('error', () => {
        const t = this.tracks[this.currentTrackIndex];
        if (t?.source === 'local_file') {
          this.errorMessage = `Unsupported or unreadable audio file: ${t.title}`;
          this.isPlaying = false;
          this.emit();
        }
      });

      this.mediaSource = this.ctx.createMediaElementSource(this.audioEl);
      this.mediaSource.connect(this.bassFilter);

      return true;
    } catch {
      this.errorMessage = 'Could not initialize DJ audio deck.';
      return false;
    }
  }

  public addLocalFiles(fileList: FileList | File[]): number {
    const files = Array.from(fileList);
    const added: DJTrackInfo[] = [];
    const rejected: string[] = [];

    for (const file of files) {
      const extOk = /\.(mp3|wav|ogg|m4a|aac|flac|webm|opus)$/i.test(file.name);
      const mimeOk = file.type.startsWith('audio/');
      if (!extOk && !mimeOk) {
        rejected.push(file.name);
        continue;
      }
      try {
        const blobUrl = URL.createObjectURL(file);
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
        added.push({
          id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: cleanTitle,
          artist: 'Local Device Track',
          source: 'local_file',
          durationSec: 180,
          url: blobUrl,
        });
      } catch {
        rejected.push(file.name);
      }
    }

    if (added.length > 0) {
      const firstNewIndex = this.tracks.length;
      this.tracks = [...this.tracks, ...added];
      this.errorMessage =
        rejected.length > 0 ? `Skipped unsupported format: ${rejected.join(', ')}` : null;
      this.selectTrack(firstNewIndex, true);
    } else if (rejected.length > 0) {
      this.errorMessage = `Unsupported audio file(s): ${rejected.join(', ')}`;
      this.emit();
    }

    return added.length;
  }

  public play(): void {
    if (!this.ensureContext()) {
      this.emit();
      return;
    }
    this.errorMessage = null;
    const track = this.tracks[this.currentTrackIndex];
    if (!track) return;

    if (track.source === 'local_file' && track.url && this.audioEl) {
      if (this.audioEl.src !== track.url) {
        this.audioEl.src = track.url;
      }
      this.audioEl
        .play()
        .then(() => {
          this.isPlaying = true;
          this.emit();
        })
        .catch(() => {
          this.errorMessage = `Tap Play again or check audio permissions for "${track.title}".`;
          this.isPlaying = false;
          this.emit();
        });
    } else {
      if (this.audioEl && !this.audioEl.paused) {
        this.audioEl.pause();
      }
      this.isPlaying = true;
      this.emit();
    }
  }

  public pause(): void {
    this.isPlaying = false;
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    this.emit();
  }

  public togglePlay(): void {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  public selectTrack(index: number, autoPlay = true): void {
    const safeIdx = ((index % this.tracks.length) + this.tracks.length) % this.tracks.length;
    this.currentTrackIndex = safeIdx;
    this.currentTimeSec = 0;
    this.synthStep = 0;
    this.errorMessage = null;

    const track = this.tracks[safeIdx];
    if (this.audioEl) {
      this.audioEl.pause();
      if (track?.source === 'local_file' && track.url) {
        this.audioEl.src = track.url;
        this.audioEl.currentTime = 0;
      }
    }

    if (autoPlay) {
      this.play();
    } else {
      this.emit();
    }
  }

  public nextTrack(): void {
    this.selectTrack(this.currentTrackIndex + 1, this.isPlaying);
  }

  public prevTrack(): void {
    this.selectTrack(this.currentTrackIndex - 1, this.isPlaying);
  }

  public seekTo(seconds: number): void {
    const track = this.tracks[this.currentTrackIndex];
    if (!track) return;
    if (track.source === 'local_file' && this.audioEl) {
      const dur = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : track.durationSec;
      this.audioEl.currentTime = Math.max(0, Math.min(dur, seconds));
    } else {
      this.currentTimeSec = Math.max(0, Math.min(track.durationSec, seconds));
    }
    this.emit();
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.applyMasterGain();
    this.emit();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
    this.emit();
  }

  public setBassDb(db: number): void {
    this.bassDb = Math.max(-12, Math.min(12, db));
    if (this.bassFilter && this.ctx) {
      this.bassFilter.gain.setTargetAtTime(this.bassDb, this.ctx.currentTime, 0.04);
    }
    this.emit();
  }

  public setTrebleDb(db: number): void {
    this.trebleDb = Math.max(-12, Math.min(12, db));
    if (this.trebleFilter && this.ctx) {
      this.trebleFilter.gain.setTargetAtTime(this.trebleDb, this.ctx.currentTime, 0.04);
    }
    this.emit();
  }

  public setEqPreset(preset: DJEqualizerPreset): void {
    this.eqPreset = preset;
    const p = EQ_PRESETS[preset];
    this.bassDb = p.bass;
    this.trebleDb = p.treble;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.bassFilter?.gain.setTargetAtTime(p.bass, t, 0.04);
      this.midFilter?.gain.setTargetAtTime(p.mid, t, 0.04);
      this.trebleFilter?.gain.setTargetAtTime(p.treble, t, 0.04);
    }
    this.emit();
  }

  public setCh1Gain(val: number): void {
    this.ch1Gain = Math.max(0, Math.min(1.2, val));
    this.applyMasterGain();
    this.emit();
  }

  public setCh2Gain(val: number): void {
    this.ch2Gain = Math.max(0, Math.min(1.2, val));
    this.applyMasterGain();
    this.emit();
  }

  public setCrossfader(val: number): void {
    this.crossfader = Math.max(-1, Math.min(1, val));
    this.applyMasterGain();
    this.emit();
  }

  public setMicGain(val: number): void {
    this.micGain = Math.max(0, Math.min(1, val));
    if (this.midFilter && this.ctx) {
      const baseMid = EQ_PRESETS[this.eqPreset].mid;
      this.midFilter.gain.setTargetAtTime(baseMid + this.micGain * 5, this.ctx.currentTime, 0.05);
    }
    this.applyMasterGain();
    this.emit();
  }

  public getEffectiveDeckBalance(): number {
    const xfLeft = Math.min(1, 1 - this.crossfader);
    const xfRight = Math.min(1, 1 + this.crossfader);
    const deckMul = Math.max(0.15, (this.ch1Gain * xfLeft + this.ch2Gain * xfRight) * 0.55);
    return Math.min(1.2, deckMul + this.micGain * 0.14);
  }

  public setPausedByMenu(paused: boolean): void {
    this.pausedByMenu = paused;
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const effective =
      this.muted || this.pausedByMenu
        ? 0
        : this.volume * 0.9 * this.getEffectiveDeckBalance();
    this.masterGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.05);
  }

  /**
   * 3D Spatial Audio attenuation & stereo panning from DJ trailer world position to camera
   */
  public updateSpatialListener(
    dx: number,
    dy: number,
    dz: number,
    camRightX: number,
    camRightZ: number
  ): void {
    const dist = Math.hypot(dx, dy, dz);
    // Crisp near trailer (<16m), smooth inverse attenuation farther away
    const atten = Math.max(0.08, Math.min(1.0, 1 / (1 + Math.max(0, dist - 10) * 0.052)));
    this.spatialDistanceGain = atten;

    const flatLen = Math.max(0.001, Math.hypot(dx, dz));
    const pan = Math.max(-0.85, Math.min(0.85, ((dx * camRightX + dz * camRightZ) / flatLen) * 0.7));
    this.spatialPan = pan;

    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.spatialGain?.gain.setTargetAtTime(this.spatialDistanceGain, t, 0.06);
      this.stereoPanner?.pan.setTargetAtTime(this.spatialPan, t, 0.06);
    }
  }

  /**
   * Advances procedural beat patterns (for built-in copyright-free beats) & samples FFT energy
   */
  public update(dt: number): void {
    const track = this.tracks[this.currentTrackIndex];
    const isSynth = track?.source === 'builtin_synth';

    if (this.isPlaying && isSynth && !this.pausedByMenu) {
      this.currentTimeSec += dt;
      if (this.currentTimeSec >= (track?.durationSec ?? 120)) {
        this.nextTrack();
      }
      const bpm = track.synthPatternId === 1 ? 132 : track.synthPatternId === 2 ? 128 : 138;
      const stepDur = 60 / bpm / 2; // 8th-note steps
      this.synthStepTimer += dt;
      if (this.synthStepTimer >= stepDur) {
        this.synthStepTimer -= stepDur;
        this.triggerSynthStep(track.synthPatternId ?? 0, this.synthStep);
        this.synthStep = (this.synthStep + 1) % 16;
      }
    }

    this.syntheticEnergy = Math.max(0, this.syntheticEnergy - dt * 3.8);

    if (this.isPlaying && this.analyser && !this.pausedByMenu) {
      this.analyser.getByteFrequencyData(this.freqBins);
      let lowSum = 0;
      for (let i = 0; i < 6; i++) lowSum += this.freqBins[i];
      let midSum = 0;
      for (let i = 6; i < 28; i++) midSum += this.freqBins[i];
      let highSum = 0;
      for (let i = 28; i < 72; i++) highSum += this.freqBins[i];

      const fftLow = lowSum / (6 * 255);
      const fftMid = midSum / (22 * 255);
      const fftHigh = highSum / (44 * 255);

      const bassBoostMul = 1 + Math.max(0, this.bassDb) * 0.03;
      const targetLow = Math.min(1, Math.max(fftLow * bassBoostMul, this.syntheticEnergy * 0.85));
      this.lowBassEnergy += (targetLow - this.lowBassEnergy) * Math.min(1, dt * 18);
      this.midEnergy += (Math.min(1, fftMid * 1.15) - this.midEnergy) * Math.min(1, dt * 14);
      this.highEnergy += (Math.min(1, fftHigh * 1.35) - this.highEnergy) * Math.min(1, dt * 14);
      this.beatPulse = Math.max(this.beatPulse * Math.exp(-dt * 7), targetLow > 0.52 ? targetLow : 0);
    } else {
      this.lowBassEnergy *= Math.exp(-dt * 8);
      this.midEnergy *= Math.exp(-dt * 8);
      this.highEnergy *= Math.exp(-dt * 8);
      this.beatPulse *= Math.exp(-dt * 8);
    }

    this.notifyTimer += dt;
    if (this.notifyTimer >= 0.16) {
      this.notifyTimer = 0;
      this.emit();
    }
  }

  private triggerSynthStep(patternId: number, step: number): void {
    if (!this.ctx || !this.bassFilter || this.muted || this.pausedByMenu) return;
    const now = this.ctx.currentTime;

    // Kick drum on driving groove beats
    const isKick =
      patternId === 1
        ? step === 0 || step === 3 || step === 6 || step === 8 || step === 11 || step === 14
        : step % 4 === 0 || (patternId === 0 && step === 14);

    if (isKick) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
      g.gain.setValueAtTime(0.46, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(this.bassFilter);
      osc.start(now);
      osc.stop(now + 0.23);
      this.syntheticEnergy = Math.max(this.syntheticEnergy, 0.96);
    }

    // Dhol / snare percussive accent on off-beats
    if (step % 4 === 2 || (patternId === 0 && step % 2 === 1 && step > 8)) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(step % 4 === 2 ? 230 : 320, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(this.bassFilter);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    // Sub-bassline & folk-EDM synth riff (pentatonic scale)
    const bassNotes =
      patternId === 2 ? [55, 55, 65.4, 73.4] : [61.7, 61.7, 73.4, 82.4];
    if (step % 2 === 1) {
      const bassOsc = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bassOsc.type = 'sawtooth';
      const note = bassNotes[Math.floor(step / 4) % bassNotes.length];
      bassOsc.frequency.setValueAtTime(note, now);
      bg.gain.setValueAtTime(0.12, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      bassOsc.connect(bg);
      bg.connect(this.bassFilter);
      bassOsc.start(now);
      bassOsc.stop(now + 0.17);
    }

    const leadScale =
      patternId === 1
        ? [293.66, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63]
        : [261.63, 311.13, 349.23, 392.0, 466.16, 392.0, 349.23, 311.13];
    if (step % 2 === 0 || (patternId === 1 && step % 3 === 0)) {
      const lead = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      lead.type = patternId === 2 ? 'square' : 'triangle';
      lead.frequency.setValueAtTime(leadScale[(step >> 1) % leadScale.length], now);
      lg.gain.setValueAtTime(0.065, now);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      lead.connect(lg);
      lg.connect(this.bassFilter);
      lead.start(now);
      lead.stop(now + 0.15);
    }
  }

  public dispose(): void {
    this.pause();
    if (this.audioEl) {
      this.audioEl.src = '';
    }
    this.tracks.forEach((t) => {
      if (t.url && t.url.startsWith('blob:')) {
        URL.revokeObjectURL(t.url);
      }
    });
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.listeners.clear();
  }
}

export const djAudioManager = new DJAudioManager();
