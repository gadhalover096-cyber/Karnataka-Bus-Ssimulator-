import React, { useEffect, useRef, useState } from 'react';
import {
  Disc3,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { djAudioManager } from '../audio/DJAudioManager';
import {
  DJAudioState,
  DJEqualizerPreset,
  DJLightMode,
  DJLightingSettings,
} from '../types/game';

interface DJControlPanelProps {
  lighting: DJLightingSettings;
  generatorOn?: boolean;
  onToggleGenerator?: () => void;
  onChangeLighting: (next: DJLightingSettings) => void;
  onClose: () => void;
}

const LIGHT_MODES: { id: DJLightMode; label: string }[] = [
  { id: 'party', label: 'Party Mode' },
  { id: 'bass_sync', label: 'Bass Sync' },
  { id: 'laser_show', label: 'Laser Show' },
  { id: 'rainbow', label: 'Rainbow' },
  { id: 'night_dj', label: 'Night DJ' },
  { id: 'custom', label: 'Custom' },
];

const EQ_PRESETS: { id: DJEqualizerPreset; label: string }[] = [
  { id: 'flat', label: 'Flat' },
  { id: 'bass_boost', label: 'Bass Boost' },
  { id: 'festival', label: 'Festival' },
  { id: 'vocal', label: 'Vocal' },
  { id: 'club', label: 'Club' },
];

const COLOR_SWATCHES = [
  '#ff2e93',
  '#00e5ff',
  '#facc15',
  '#22c55e',
  '#a855f7',
  '#f97316',
  '#3b82f6',
  '#ef4444',
];

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const DJControlPanel: React.FC<DJControlPanelProps> = ({
  lighting,
  generatorOn = true,
  onToggleGenerator,
  onChangeLighting,
  onClose,
}) => {
  const [audio, setAudio] = useState<DJAudioState>(() => djAudioManager.getState());
  const [activeTab, setActiveTab] = useState<'music' | 'lights' | 'mixer'>('music');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return djAudioManager.subscribe(setAudio);
  }, []);

  const currentTrack = audio.tracks[audio.currentTrackIndex];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      djAudioManager.addLocalFiles(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-30 bg-slate-950/75 flex items-center justify-center p-2.5 sm:p-5 pointer-events-auto">
      <div className="w-full max-w-2xl bg-slate-950 border border-white/15 rounded-2xl p-4 sm:p-5 max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/40 flex items-center justify-center text-fuchsia-400">
              <Disc3 className={`w-5 h-5 ${audio.isPlaying ? 'animate-spin' : ''}`} />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                DJ Sound & Lighting Rig
              </h2>
              <p className="text-[11px] text-slate-400">
                3D Trailer Audio + Live Beat-Synced Stage Lights (Continues while driving)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close DJ Console"
            className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-3 gap-1.5 bg-slate-900 p-1 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('music')}
            className={`h-9 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 ${
              activeTab === 'music'
                ? 'bg-fuchsia-500 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Music className="w-4 h-4" />
            <span>Music Deck</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('lights')}
            className={`h-9 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 ${
              activeTab === 'lights'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Light Show</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mixer')}
            className={`h-9 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 ${
              activeTab === 'mixer'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>Mixer & Gen</span>
          </button>
        </div>

        {activeTab === 'music' ? (
          <div className="space-y-3.5">
            {/* Now Playing + Live FFT Beat Meter */}
            <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-fuchsia-400">
                    {audio.isPlaying ? 'NOW PLAYING ON 3D TRAILER' : 'DECK STANDBY'}
                  </div>
                  <div className="font-display text-base sm:text-lg font-bold text-white truncate mt-0.5">
                    {currentTrack?.title ?? 'Select a Track'}
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    {currentTrack?.artist ?? 'Karnataka Sound System'}
                  </div>
                </div>

                {/* Live Sub-Bass / Mid / High Spectrum Bars */}
                <div className="flex items-end gap-1 h-8 px-2 py-1 rounded-lg bg-slate-950 border border-white/10 shrink-0">
                  <div
                    className="w-1.5 bg-fuchsia-500 rounded-sm transition-all duration-75"
                    style={{ height: `${Math.max(15, Math.round(audio.lowBassEnergy * 100))}%` }}
                  />
                  <div
                    className="w-1.5 bg-amber-400 rounded-sm transition-all duration-75"
                    style={{ height: `${Math.max(15, Math.round(audio.midEnergy * 100))}%` }}
                  />
                  <div
                    className="w-1.5 bg-cyan-400 rounded-sm transition-all duration-75"
                    style={{ height: `${Math.max(15, Math.round(audio.highEnergy * 100))}%` }}
                  />
                </div>
              </div>

              {/* Progress Seek Slider */}
              <div className="space-y-1">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, audio.durationSec)}
                  step={1}
                  value={Math.min(audio.durationSec, audio.currentTimeSec)}
                  onChange={(e) => djAudioManager.seekTo(Number(e.target.value))}
                  aria-label="Seek Track"
                  className="w-full accent-fuchsia-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono-num text-slate-400">
                  <span>{formatSec(audio.currentTimeSec)}</span>
                  <span>{formatSec(audio.durationSec)}</span>
                </div>
              </div>

              {/* Transport Controls + Add Local Audio */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => djAudioManager.prevTrack()}
                    aria-label="Previous Track"
                    className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => djAudioManager.togglePlay()}
                    aria-label={audio.isPlaying ? 'Pause DJ Music' : 'Play DJ Music'}
                    className="h-10 px-5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5"
                  >
                    {audio.isPlaying ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>Play Beats</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => djAudioManager.nextTrack()}
                    aria-label="Next Track"
                    className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.ogg,.m4a"
                    multiple
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-10 px-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Load Device MP3 / Audio</span>
                  </button>
                </div>
              </div>

              {audio.errorMessage && (
                <div className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-1.5">
                  {audio.errorMessage}
                </div>
              )}
            </div>

            {/* Volume + Equalizer Sliders */}
            <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Master Volume & Equalizer</span>
                </span>
                <button
                  type="button"
                  onClick={() => djAudioManager.setMuted(!audio.muted)}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 text-[11px]"
                >
                  {audio.muted ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-red-400" />
                      <span>Muted</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Active</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>DJ Volume</span>
                    <span className="font-mono-num text-white">{Math.round(audio.volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={audio.volume}
                    onChange={(e) => djAudioManager.setVolume(Number(e.target.value))}
                    className="w-full accent-fuchsia-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>Sub Bass</span>
                    <span className="font-mono-num text-white">{audio.bassDb > 0 ? `+${audio.bassDb}` : audio.bassDb} dB</span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={audio.bassDb}
                    onChange={(e) => djAudioManager.setBassDb(Number(e.target.value))}
                    className="w-full accent-amber-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>Treble</span>
                    <span className="font-mono-num text-white">{audio.trebleDb > 0 ? `+${audio.trebleDb}` : audio.trebleDb} dB</span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={audio.trebleDb}
                    onChange={(e) => djAudioManager.setTrebleDb(Number(e.target.value))}
                    className="w-full accent-cyan-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {EQ_PRESETS.map((eq) => (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => djAudioManager.setEqPreset(eq.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      audio.eqPreset === eq.id
                        ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                        : 'bg-slate-800 text-slate-300 border-white/10 hover:bg-slate-700'
                    }`}
                  >
                    {eq.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Track Playlist */}
            <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3 space-y-1.5 max-h-40 overflow-y-auto">
              <div className="text-[11px] font-semibold text-slate-400 px-1">
                PLAYLIST ({audio.tracks.length} TRACKS)
              </div>
              {audio.tracks.map((tr, idx) => {
                const active = idx === audio.currentTrackIndex;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => djAudioManager.selectTrack(idx, true)}
                    className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                      active
                        ? 'bg-fuchsia-500/20 border border-fuchsia-400/50 text-white'
                        : 'hover:bg-slate-800 text-slate-300'
                    }`}
                  >
                    <span className="truncate font-semibold">{tr.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0">
                      {tr.source === 'local_file' ? 'Device Audio' : 'Built-in'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : activeTab === 'lights' ? (
          /* DJ LIGHT SHOW TAB */
          <div className="space-y-3.5">
            <div className="flex items-center justify-between bg-slate-900/90 border border-white/10 rounded-xl p-3.5">
              <div>
                <div className="font-display text-sm font-bold text-white">
                  Stage Lighting Master Switch
                </div>
                <div className="text-[11px] text-slate-400">
                  Moving heads, RGB strips, speaker rings, LED screen & laser fans
                </div>
              </div>
              <button
                type="button"
                onClick={() => onChangeLighting({ ...lighting, enabled: !lighting.enabled })}
                className={`px-4 h-9 rounded-xl font-bold text-xs transition-colors ${
                  lighting.enabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 border border-white/15'
                }`}
              >
                {lighting.enabled ? 'LIGHTS ON' : 'LIGHTS OFF'}
              </button>
            </div>

            {/* 6 Lighting Modes */}
            <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-slate-300">Light Show Pattern</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {LIGHT_MODES.map((lm) => (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={() => onChangeLighting({ ...lighting, enabled: true, mode: lm.id })}
                    className={`h-9 px-3 rounded-xl text-xs font-bold border transition-colors ${
                      lighting.mode === lm.id
                        ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                        : 'bg-slate-800 text-slate-200 border-white/10 hover:bg-slate-700'
                    }`}
                  >
                    {lm.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Color Swatches + Brightness / Speed + Smoke / Safety */}
            <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400">Primary Stage Color</div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={`p_${hex}`}
                        type="button"
                        onClick={() =>
                          onChangeLighting({ ...lighting, primaryColor: hex, mode: 'custom' })
                        }
                        aria-label={`Primary Color ${hex}`}
                        className={`w-6 h-6 rounded-full border-2 ${
                          lighting.primaryColor === hex ? 'border-white scale-110' : 'border-black/40'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400">Secondary Laser Color</div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={`s_${hex}`}
                        type="button"
                        onClick={() =>
                          onChangeLighting({ ...lighting, secondaryColor: hex, mode: 'custom' })
                        }
                        aria-label={`Secondary Color ${hex}`}
                        className={`w-6 h-6 rounded-full border-2 ${
                          lighting.secondaryColor === hex ? 'border-white scale-110' : 'border-black/40'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>Brightness</span>
                    <span className="font-mono-num text-white">{Math.round(lighting.brightness * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.5}
                    step={0.05}
                    value={lighting.brightness}
                    onChange={(e) =>
                      onChangeLighting({ ...lighting, brightness: Number(e.target.value) })
                    }
                    className="w-full accent-cyan-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>Sweep Speed</span>
                    <span className="font-mono-num text-white">{lighting.speed.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.0}
                    step={0.1}
                    value={lighting.speed}
                    onChange={(e) =>
                      onChangeLighting({ ...lighting, speed: Number(e.target.value) })
                    }
                    className="w-full accent-fuchsia-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeLighting({ ...lighting, smokeEnabled: !lighting.smokeEnabled })
                  }
                  className={`h-9 rounded-xl border text-xs font-bold ${
                    lighting.smokeEnabled
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                      : 'bg-slate-800 border-white/10 text-slate-300'
                  }`}
                >
                  Stage Smoke: {lighting.smokeEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeLighting({ ...lighting, reduceFlashing: !lighting.reduceFlashing })
                  }
                  className={`h-9 rounded-xl border text-xs font-bold ${
                    lighting.reduceFlashing
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                      : 'bg-slate-800 border-white/10 text-slate-300'
                  }`}
                >
                  Reduce Flashing: {lighting.reduceFlashing ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* MIXER & 125 kVA GENERATOR TAB */
          <div className="space-y-3.5">
            {/* 125 kVA Silent Diesel Generator Unit */}
            <div className="flex items-center justify-between gap-3 bg-slate-900/90 border border-white/10 rounded-xl p-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <Zap className={`w-4 h-4 ${generatorOn ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <span className="font-display text-sm font-bold text-white">
                    125 kVA Silent Diesel Generator
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Powers the DJ Truck truss amps, moving-head beams, LED wall & 415V busbars
                </div>
              </div>
              {onToggleGenerator && (
                <button
                  type="button"
                  onClick={onToggleGenerator}
                  className={`px-4 h-9 rounded-xl font-bold text-xs shrink-0 transition-colors ${
                    generatorOn
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-200 border border-white/15 hover:bg-slate-700'
                  }`}
                >
                  {generatorOn ? 'GEN RUNNING' : 'GEN OFF'}
                </button>
              )}
            </div>

            {/* 2-Deck Pro DJ Mixer Console */}
            <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3.5 space-y-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-fuchsia-400" />
                  <span>Live 2-Deck DJ Console Mixer</span>
                </span>
                <span className="text-[10px] font-mono-num text-emerald-400">
                  440V · {generatorOn ? 'POWER STABLE' : 'BATTERY BACKUP'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3 space-y-1.5">
                  <div className="flex justify-between text-slate-300 font-semibold">
                    <span>Deck A Gain</span>
                    <span className="font-mono-num text-fuchsia-300">
                      {Math.round(audio.ch1Gain * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.2}
                    step={0.05}
                    value={audio.ch1Gain}
                    onChange={(e) => djAudioManager.setCh1Gain(Number(e.target.value))}
                    className="w-full accent-fuchsia-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>

                <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3 space-y-1.5">
                  <div className="flex justify-between text-slate-300 font-semibold">
                    <span>Deck B Gain</span>
                    <span className="font-mono-num text-cyan-300">
                      {Math.round(audio.ch2Gain * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.2}
                    step={0.05}
                    value={audio.ch2Gain}
                    onChange={(e) => djAudioManager.setCh2Gain(Number(e.target.value))}
                    className="w-full accent-cyan-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
              </div>

              <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-300 font-semibold">
                  <span>Deck A ↔ Deck B Crossfader</span>
                  <span className="font-mono-num text-amber-300">
                    {audio.crossfader === 0
                      ? 'CENTER'
                      : audio.crossfader < 0
                        ? `A ${Math.round(Math.abs(audio.crossfader) * 100)}%`
                        : `B ${Math.round(audio.crossfader * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={audio.crossfader}
                  onChange={(e) => djAudioManager.setCrossfader(Number(e.target.value))}
                  className="w-full accent-amber-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-300 font-semibold">
                  <span>DJ Mic & Vocal Presence Boost</span>
                  <span className="font-mono-num text-emerald-300">
                    {Math.round(audio.micGain * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.micGain}
                  onChange={(e) => djAudioManager.setMicGain(Number(e.target.value))}
                  className="w-full accent-emerald-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
