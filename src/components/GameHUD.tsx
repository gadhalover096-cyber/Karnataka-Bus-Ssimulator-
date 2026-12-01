import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  Disc3,
  DoorOpen,
  Fuel,
  Lightbulb,
  Link2,
  MapPinned,
  Maximize2,
  Minimize2,
  Moon,
  MoreVertical,
  Navigation,
  ParkingSquare,
  Pause,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Unlink2,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  CameraMode,
  GearMode,
  SteerControlStyle,
  TelemetryState,
  TimeOfDay,
  WeatherMode,
  WorldMapData,
} from '../types/game';
import { MiniMap } from './MiniMap';
import { TouchSteeringWheel } from './TouchSteeringWheel';

interface GameHUDProps {
  telemetry: TelemetryState;
  mapData: WorldMapData | null;
  money: number;
  cameraMode: CameraMode;
  extCamDistance: number;
  extCamHeight: number;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  gearMode: GearMode;
  steerStyle: SteerControlStyle;
  muted: boolean;
  djLightsOn: boolean;
  generatorOn?: boolean;
  onCycleCamera: () => void;
  onAdjustExternalCam: (dYawRad: number, dHeight: number, dDist: number) => void;
  onSetExternalCam: (distance?: number, height?: number) => void;
  onResetExternalCam: () => void;
  onCycleTime: () => void;
  onCycleWeather: () => void;
  onToggleHeadlights: () => void;
  onToggleWipers: () => void;
  onToggleDoors: () => void;
  onToggleTrailer: () => void;
  onToggleHandbrake: () => void;
  onToggleDJLights: () => void;
  onToggleGenerator?: () => void;
  onOpenDJPanel: () => void;
  onOpenDistrictMap: () => void;
  onCancelDJMission: () => void;
  onToggleIndicator: (side: 'left' | 'right' | 'hazard') => void;
  onToggleMute: () => void;
  onPause: () => void;
  onThrottle: (val: number) => void;
  onBrake: (val: number) => void;
  onReverseHold: (held: boolean) => void;
  onToggleReverse: () => void;
  onAnalogSteer: (val: number, active: boolean) => void;
  onButtonSteer: (left: boolean, right: boolean) => void;
  onHorn: (active: boolean) => void;
  onSetAutoGear: (g: 'D' | 'N' | 'R') => void;
  onShiftManualGear: (delta: 1 | -1) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  telemetry,
  mapData,
  money,
  cameraMode,
  extCamDistance,
  extCamHeight,
  timeOfDay,
  weather,
  gearMode,
  steerStyle,
  muted,
  djLightsOn,
  generatorOn = true,
  onCycleCamera,
  onAdjustExternalCam,
  onSetExternalCam,
  onResetExternalCam,
  onCycleTime,
  onCycleWeather,
  onToggleHeadlights,
  onToggleWipers,
  onToggleDoors,
  onToggleTrailer,
  onToggleHandbrake,
  onToggleDJLights,
  onToggleGenerator,
  onOpenDJPanel,
  onOpenDistrictMap,
  onCancelDJMission,
  onToggleIndicator,
  onToggleMute,
  onPause,
  onThrottle,
  onBrake,
  onReverseHold,
  onToggleReverse,
  onAnalogSteer,
  onButtonSteer,
  onHorn,
  onSetAutoGear,
  onShiftManualGear,
}) => {
  const revPressTimeRef = useRef<number>(0);
  const [revPressed, setRevPressed] = useState(false);
  const [camAdjustOpen, setCamAdjustOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);

  // Touch / Mouse Orbit Drag & Pinch state for External / Trailer / FreeLook Camera
  const dragPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const prevPinchDistRef = useRef<number | null>(null);

  useEffect(() => {
    const checkLayout = () => {
      const portrait = window.innerHeight > window.innerWidth * 1.12 && window.innerWidth < 680;
      setIsPortraitMobile(portrait);
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    checkLayout();
    window.addEventListener('resize', checkLayout);
    document.addEventListener('fullscreenchange', checkLayout);
    return () => {
      window.removeEventListener('resize', checkLayout);
      document.removeEventListener('fullscreenchange', checkLayout);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        if (screen.orientation && 'lock' in screen.orientation) {
          try {
            await (screen.orientation as unknown as { lock: (o: string) => Promise<void> }).lock(
              'landscape'
            );
          } catch {
            // orientation lock not supported on all browsers
          }
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // fullscreen blocked in restricted preview iframe
    }
  };

  const isTractor = telemetry.vehicleType === 'dj_tractor';
  const isConvoy = telemetry.vehicleType === 'dj_convoy';
  const isAnyDJRig = isTractor || isConvoy;
  const isBagalkot = telemetry.worldMode === 'bagalkot_district';
  const isDriverCam = cameraMode === 'driver';
  const camLabel =
    cameraMode === 'driver'
      ? isConvoy
        ? 'Truck Cab'
        : 'Cockpit'
      : cameraMode === 'ganapati_tractor'
        ? 'Ganapati Cam'
        : cameraMode === 'rear_convoy'
          ? 'Rear Convoy'
          : cameraMode === 'dj_operator'
            ? 'DJ Operator'
            : cameraMode === 'trailer'
              ? 'DJ Trailer'
              : cameraMode === 'freelook'
                ? 'Free Look'
                : isConvoy
                  ? 'Convoy Ext'
                  : 'External';

  const fuelLow = telemetry.fuelPercent < 20;
  const isReverseActive = telemetry.gearLabel === 'R';
  const safetyLow = telemetry.safetyScore < 70;
  // Circular Speedometer Needle angle mapped smoothly from 0..120 km/h across -125 deg..+125 deg
  const speedFraction = Math.max(0, Math.min(1, telemetry.speedKmh / 120));
  const needleAngleDeg = -125 + speedFraction * 250;

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDriverCam) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dragPointersRef.current.size === 2) {
      const pts = Array.from(dragPointersRef.current.values());
      prevPinchDistRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDriverCam) return;
    const prev = dragPointersRef.current.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    dragPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (dragPointersRef.current.size >= 2) {
      const pts = Array.from(dragPointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (prevPinchDistRef.current !== null) {
        const delta = prevPinchDistRef.current - dist;
        onAdjustExternalCam(0, 0, delta * 0.035);
      }
      prevPinchDistRef.current = dist;
    } else {
      onAdjustExternalCam(-dx * 0.0085, dy * 0.018, 0);
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragPointersRef.current.delete(e.pointerId);
    if (dragPointersRef.current.size < 2) {
      prevPinchDistRef.current = null;
    }
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-4">
      {/* External Camera Drag-to-Rotate / Height / Pinch-Zoom Layer */}
      {!isDriverCam && (
        <div
          aria-hidden="true"
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          onWheel={(e) => onAdjustExternalCam(0, 0, e.deltaY * 0.012)}
          className="fixed inset-0 z-0 pointer-events-auto touch-none"
        />
      )}

      {/* Subtle red impact vignette */}
      {telemetry.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none border-8 border-red-600/70"
          style={{ opacity: telemetry.damageFlash * 0.85 }}
        />
      )}

      {/* Non-blocking Mobile Landscape Orientation Hint */}
      {isPortraitMobile && !portraitDismissed && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 bg-slate-950/95 border border-amber-400/50 rounded-xl px-3 py-2 flex items-center gap-2 text-xs text-amber-200 pointer-events-auto shadow-xl max-w-[90vw]">
          <Smartphone className="w-4 h-4 text-amber-400 shrink-0 -rotate-90" />
          <span>Rotate to landscape for wider driving view</span>
          <button
            type="button"
            onClick={() => setPortraitDismissed(true)}
            aria-label="Dismiss rotate hint"
            className="p-0.5 text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TOP BAR */}
      <div className="relative z-10 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Top-Left: 3D-Style Circular Speedometer + Gear Indicator + Fuel Indicator */}
          <div className="bg-slate-950/90 border border-white/15 rounded-2xl px-2.5 py-1.5 sm:px-3.5 sm:py-1.5 flex items-center gap-2 sm:gap-3.5 pointer-events-auto">
            {/* Visual 3D-Style Circular Analog Speedometer Dial & Rotating Needle */}
            <div className="flex items-center gap-2">
              <svg
                viewBox="0 0 120 120"
                className="w-[62px] h-[62px] sm:w-[76px] sm:h-[76px] shrink-0 select-none"
                aria-label={`Speedometer ${telemetry.speedKmh} km/h`}
              >
                <defs>
                  <linearGradient id="speedoBezel" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="45%" stopColor="#334155" />
                    <stop offset="100%" stopColor="#0f172a" />
                  </linearGradient>
                  <radialGradient id="speedoFace" cx="50%" cy="46%" r="54%">
                    <stop offset="0%" stopColor="#1e293b" />
                    <stop offset="75%" stopColor="#090d16" />
                    <stop offset="100%" stopColor="#020617" />
                  </radialGradient>
                  <linearGradient id="speedoGlass" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
                    <stop offset="55%" stopColor="#ffffff" stopOpacity="0.02" />
                    <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                  </linearGradient>
                  <radialGradient id="speedoCap" cx="35%" cy="35%" r="65%">
                    <stop offset="0%" stopColor="#e2e8f0" />
                    <stop offset="60%" stopColor="#64748b" />
                    <stop offset="100%" stopColor="#1e293b" />
                  </radialGradient>
                </defs>

                {/* Metallic Bezel & Recessed Face */}
                <circle cx="60" cy="60" r="57" fill="url(#speedoBezel)" stroke="#475569" strokeWidth="1.5" />
                <circle cx="60" cy="60" r="51" fill="url(#speedoFace)" stroke="#0f172a" strokeWidth="2.5" />

                {/* Cyan Safe Arc & Redline Arc (90-120 km/h) */}
                <path
                  d="M 22.8 86.1 A 45.5 45.5 0 0 1 97.2 86.1"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 97.2 33.9 A 45.5 45.5 0 0 1 97.2 86.1"
                  fill="none"
                  stroke="#ef4444"
                  strokeOpacity="0.6"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />

                {/* 0-120 km/h Radial Ticks */}
                {Array.from({ length: 13 }).map((_, idx) => {
                  const val = idx * 10;
                  const deg = -125 + (val / 120) * 250;
                  const rad = ((deg - 90) * Math.PI) / 180;
                  const isMajor = idx % 2 === 0;
                  const rOuter = 47;
                  const rInner = isMajor ? 39.5 : 43;
                  const x1 = 60 + Math.cos(rad) * rInner;
                  const y1 = 60 + Math.sin(rad) * rInner;
                  const x2 = 60 + Math.cos(rad) * rOuter;
                  const y2 = 60 + Math.sin(rad) * rOuter;
                  const tx = 60 + Math.cos(rad) * 32.5;
                  const ty = 60 + Math.sin(rad) * 32.5;
                  const isRedZone = val >= 90;
                  return (
                    <g key={val}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={isRedZone ? '#f87171' : isMajor ? '#e2e8f0' : '#64748b'}
                        strokeWidth={isMajor ? '2' : '1.1'}
                        strokeLinecap="round"
                      />
                      {isMajor && (
                        <text
                          x={tx}
                          y={ty + 2.8}
                          textAnchor="middle"
                          fontSize="7.4"
                          fontWeight="700"
                          fill={isRedZone ? '#fca5a5' : '#94a3b8'}
                        >
                          {val}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Digital Readout in lower dial cutout */}
                <rect x="40" y="75" width="40" height="20" rx="4" fill="#020617" stroke="#334155" strokeWidth="1" />
                <text
                  x="60"
                  y="88.5"
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="800"
                  fill="#ffffff"
                  className="font-mono-num"
                >
                  {telemetry.speedKmh}
                </text>
                <text x="60" y="102.5" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#94a3b8">
                  KM/H
                </text>

                {/* Rotating 3D-Style Red Speedometer Needle */}
                <g
                  transform={`rotate(${needleAngleDeg.toFixed(1)} 60 60)`}
                  style={{ transition: 'transform 75ms linear' }}
                >
                  <polygon points="58.6,64 61.4,64 60.7,19 59.3,19" fill="#000000" fillOpacity="0.45" transform="translate(1.2, 1.5)" />
                  <polygon points="58.4,66 61.6,66 60.5,18 59.5,18" fill="#ef4444" />
                  <polygon points="59.4,66 60.5,66 60.2,18 59.8,18" fill="#fca5a5" />
                </g>

                {/* Center Chrome Pivot Cap */}
                <circle cx="60" cy="60" r="6.2" fill="url(#speedoCap)" stroke="#0f172a" strokeWidth="1.2" />
                <circle cx="60" cy="60" r="2.2" fill="#ef4444" />

                {/* Curved Specular Glass Sheen */}
                <path d="M 14 55 A 47 47 0 0 1 106 55 Q 60 36 14 55 Z" fill="url(#speedoGlass)" />
              </svg>

              {/* Compact RPM Vertical / Mini Bar beside dial */}
              <div className="hidden sm:flex flex-col items-center gap-0.5 h-12 justify-end">
                <div className="w-1.5 h-10 bg-slate-800 rounded-full overflow-hidden flex flex-col justify-end">
                  <div
                    className={`w-full transition-all duration-75 ${
                      telemetry.rpmRatio > 0.82 ? 'bg-red-400' : 'bg-sky-400'
                    }`}
                    style={{ height: `${Math.round(telemetry.rpmRatio * 100)}%` }}
                  />
                </div>
                <span className="text-[8px] font-bold text-slate-400">RPM</span>
              </div>
            </div>

            <div className="w-px h-8 bg-white/12" />

            {/* Gear Indicator */}
            {gearMode === 'auto' ? (
              <div className="flex items-center gap-1 sm:gap-1.5">
                <div className="flex items-center bg-slate-900 rounded-lg p-0.5 border border-white/10">
                  {(['R', 'N', 'D'] as const).map((g) => {
                    const active =
                      (g === 'R' && telemetry.gearLabel === 'R') ||
                      (g === 'N' && telemetry.gearLabel === 'N') ||
                      (g === 'D' && telemetry.gearLabel.startsWith('D'));
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => onSetAutoGear(g)}
                        className={`w-6 h-6 sm:w-7 sm:h-7 rounded-md text-[11px] sm:text-xs font-bold font-mono-num ${
                          active
                            ? g === 'R'
                              ? 'bg-red-600 text-white'
                              : 'bg-amber-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
                <span
                  className={`font-display text-xs sm:text-base font-bold tabular-nums min-w-[20px] sm:min-w-[24px] text-center ${
                    isReverseActive ? 'text-red-400' : 'text-amber-400'
                  }`}
                >
                  {telemetry.gearLabel}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onShiftManualGear(-1)}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm"
                >
                  -
                </button>
                <span
                  className={`w-6 sm:w-7 text-center font-display font-bold text-sm sm:text-base tabular-nums ${
                    isReverseActive ? 'text-red-400' : 'text-amber-400'
                  }`}
                >
                  {telemetry.gearLabel}
                </span>
                <button
                  type="button"
                  onClick={() => onShiftManualGear(1)}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm"
                >
                  +
                </button>
              </div>
            )}

            <div className="w-px h-7 bg-white/12" />

            {/* Fuel Indicator */}
            <div className="flex items-center gap-1.5">
              <Fuel className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${fuelLow ? 'text-red-400' : 'text-emerald-400'}`} />
              <div className="flex flex-col">
                <span
                  className={`text-[11px] sm:text-xs font-bold font-mono-num leading-none ${
                    fuelLow ? 'text-red-400' : 'text-slate-100'
                  }`}
                >
                  {Math.round(telemetry.fuelPercent)}%
                </span>
                <div className="w-9 sm:w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
                  <div
                    className={`h-full transition-all duration-150 ${
                      fuelLow ? 'bg-red-500' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, telemetry.fuelPercent))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Top-Right Utility Controls */}
          <div className="flex items-center gap-1 pointer-events-auto">
            {isAnyDJRig && (
              <>
                <button
                  type="button"
                  onClick={onOpenDJPanel}
                  title="DJ Music, Mixer & Light Controller"
                  className="h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 border border-fuchsia-300/60 text-white flex items-center gap-1 text-xs font-bold shrink-0 whitespace-nowrap"
                >
                  <Disc3 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="hidden lg:inline">DJ Deck</span>
                  <span className="hidden sm:inline lg:hidden">DJ</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleDJLights}
                  title="Quick Toggle DJ Lights"
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border hidden md:flex items-center justify-center shrink-0 ${
                    djLightsOn
                      ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                      : 'bg-slate-950/90 text-slate-300 border-white/15 hover:bg-slate-800'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </button>
              </>
            )}

            {isConvoy && onToggleGenerator && (
              <button
                type="button"
                onClick={onToggleGenerator}
                title="Toggle 125 kVA Silent Diesel Generator"
                className={`h-9 sm:h-10 px-2 rounded-xl border hidden sm:flex items-center gap-1 text-[11px] font-bold shrink-0 whitespace-nowrap ${
                  generatorOn
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                    : 'bg-slate-950/90 text-slate-300 border-white/15 hover:bg-slate-800'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{generatorOn ? 'GEN ON' : 'GEN OFF'}</span>
              </button>
            )}

            {isBagalkot && (
              <button
                type="button"
                onClick={onOpenDistrictMap}
                title="Bagalkot District Map, GPS & DJ Events"
                className="h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl bg-slate-950/92 hover:bg-slate-800 border border-sky-400/60 text-sky-200 flex items-center gap-1 text-xs font-bold shrink-0 whitespace-nowrap"
              >
                <MapPinned className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400" />
                <span className="hidden xl:inline">District GPS</span>
                <span className="hidden md:inline xl:hidden">GPS</span>
              </button>
            )}

            <button
              type="button"
              onClick={onCycleCamera}
              title="Switch Camera (C)"
              className={`h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl border flex items-center gap-1 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                isDriverCam
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : 'bg-slate-950/92 text-slate-100 border-white/18 hover:bg-slate-800'
              }`}
            >
              <Camera className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isDriverCam ? 'text-slate-950' : 'text-amber-400'}`} />
              <span className="hidden xs:inline sm:inline">{camLabel}</span>
            </button>

            {!isDriverCam && (
              <button
                type="button"
                onClick={() => setCamAdjustOpen((v) => !v)}
                title="Adjust External Camera"
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  camAdjustOpen
                    ? 'bg-sky-500 text-slate-950 border-sky-300'
                    : 'bg-slate-950/92 text-slate-200 border-white/18 hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            )}

            {isAnyDJRig ? (
              <button
                type="button"
                onClick={onToggleTrailer}
                title={isConvoy ? 'Attach / Detach Convoy (E)' : 'Attach / Detach DJ Trailer (E)'}
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  telemetry.trailerAttached
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                    : 'bg-amber-500/20 text-amber-300 border-amber-400/60'
                }`}
              >
                {telemetry.trailerAttached ? <Link2 className="w-4 h-4" /> : <Unlink2 className="w-4 h-4" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleDoors}
                title="Doors (E)"
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  telemetry.doorsOpen
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                    : telemetry.atStop
                      ? 'bg-emerald-950/90 text-emerald-300 border-emerald-400'
                      : 'bg-slate-950/90 text-slate-200 border-white/15'
                }`}
              >
                <DoorOpen className="w-4 h-4" />
              </button>
            )}

            {/* Desktop direct utility buttons */}
            <button
              type="button"
              onClick={onToggleHeadlights}
              title="Headlights (L)"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border hidden md:flex items-center justify-center shrink-0 ${
                telemetry.headlightsOn
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : 'bg-slate-950/90 text-slate-200 border-white/15 hover:bg-slate-800'
              }`}
            >
              <Lightbulb className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleWipers}
              title="Wipers (P)"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border hidden md:flex items-center justify-center shrink-0 ${
                telemetry.wipersOn
                  ? 'bg-sky-500 text-slate-950 border-sky-300'
                  : 'bg-slate-950/90 text-slate-200 border-white/15 hover:bg-slate-800'
              }`}
            >
              <Wind className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onCycleTime}
              title={`Time: ${timeOfDay.replace('_', ' ')} (Tap to cycle)`}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-950/90 border border-white/15 text-slate-200 hover:bg-slate-800 hidden md:flex items-center justify-center shrink-0"
            >
              {timeOfDay === 'sunrise' ? (
                <Sunrise className="w-4 h-4 text-rose-300" />
              ) : timeOfDay === 'morning' || timeOfDay === 'afternoon' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : timeOfDay === 'evening' || timeOfDay === 'sunset' ? (
                <Sunset className="w-4 h-4 text-orange-400" />
              ) : (
                <Moon className="w-4 h-4 text-sky-300" />
              )}
            </button>

            <button
              type="button"
              onClick={onCycleWeather}
              title={`Weather: ${weather.replace('_', ' ')} (Tap to cycle)`}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-950/90 border border-white/15 text-slate-200 hover:bg-slate-800 hidden md:flex items-center justify-center shrink-0"
            >
              {weather === 'thunderstorm' ? (
                <CloudLightning className="w-4 h-4 text-amber-300" />
              ) : weather === 'heavy_rain' ? (
                <CloudRain className="w-4 h-4 text-sky-400" />
              ) : weather === 'light_rain' ? (
                <CloudDrizzle className="w-4 h-4 text-sky-300" />
              ) : weather === 'cloudy' ? (
                <Cloud className="w-4 h-4 text-slate-300" />
              ) : weather === 'morning_fog' || weather === 'mountain_fog' ? (
                <CloudFog className="w-4 h-4 text-slate-300" />
              ) : (
                <Sun className="w-4 h-4 text-emerald-400" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title="Mute Audio"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-950/90 border border-white/15 text-slate-200 hover:bg-slate-800 hidden md:flex items-center justify-center shrink-0"
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {/* Mobile Quick Utility Overflow Toggle */}
            <button
              type="button"
              onClick={() => setMobileToolsOpen((v) => !v)}
              title="Lights, Wipers & Weather"
              className={`w-9 h-9 rounded-xl border flex md:hidden items-center justify-center shrink-0 ${
                mobileToolsOpen
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : 'bg-slate-950/90 text-slate-200 border-white/15'
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {/* Fullscreen Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              title="Fullscreen"
              aria-label="Toggle Fullscreen"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-950/90 border border-white/15 text-slate-200 hover:bg-slate-800 flex items-center justify-center shrink-0"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Pause Button */}
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause Game"
              title="Pause (Esc)"
              className="h-9 sm:h-10 px-2 sm:px-3 rounded-xl bg-slate-950/95 border border-white/20 text-white hover:bg-slate-800 flex items-center gap-1.5 text-xs font-semibold shrink-0"
            >
              <Pause className="w-4 h-4 text-amber-400" />
              <span className="hidden lg:inline">Pause</span>
            </button>
          </div>
        </div>

        {/* Mobile Quick Utility Strip when opened */}
        {mobileToolsOpen && (
          <div className="self-end flex flex-wrap md:hidden items-center gap-1.5 bg-slate-950/95 border border-white/15 rounded-xl p-1.5 pointer-events-auto shadow-lg max-w-[92vw]">
            {isAnyDJRig && (
              <button
                type="button"
                onClick={onToggleDJLights}
                className={`px-2.5 h-9 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  djLightsOn ? 'bg-fuchsia-500 text-white' : 'bg-slate-900 text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>DJ Lights</span>
              </button>
            )}
            {isConvoy && onToggleGenerator && (
              <button
                type="button"
                onClick={onToggleGenerator}
                className={`px-2.5 h-9 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  generatorOn ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{generatorOn ? 'Gen ON' : 'Gen OFF'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleHeadlights}
              className={`px-2.5 h-9 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                telemetry.headlightsOn ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-200'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Lights</span>
            </button>
            <button
              type="button"
              onClick={onToggleWipers}
              className={`px-2.5 h-9 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                telemetry.wipersOn ? 'bg-sky-500 text-slate-950' : 'bg-slate-900 text-slate-200'
              }`}
            >
              <Wind className="w-3.5 h-3.5" />
              <span>Wipers</span>
            </button>
            <button
              type="button"
              onClick={onCycleTime}
              className="px-2.5 h-9 rounded-lg bg-slate-900 text-slate-200 text-xs font-semibold capitalize whitespace-nowrap"
            >
              {timeOfDay}
            </button>
            <button
              type="button"
              onClick={onCycleWeather}
              className="px-2.5 h-9 rounded-lg bg-slate-900 text-slate-200 text-xs font-semibold capitalize whitespace-nowrap"
            >
              {weather.replace('_', ' ')}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="w-9 h-9 rounded-lg bg-slate-900 text-slate-200 flex items-center justify-center"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}

        {/* Navigation Strip: MiniMap + Info / GPS / DJ Mission */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <MiniMap
              mapData={mapData}
              busPosX={telemetry.busPosX}
              busPosZ={telemetry.busPosZ}
              busYaw={telemetry.busYaw}
              nextStopId={telemetry.nextStop?.id ?? null}
              collectedStopIds={telemetry.collectedStopIds}
              onOpenFullMap={isBagalkot ? onOpenDistrictMap : undefined}
            />

            <div className="flex flex-col gap-1.5 max-w-[62vw]">
              <div className="bg-slate-950/84 border border-white/12 rounded-xl px-2.5 py-1.5 flex flex-col gap-1 text-[11px] sm:text-xs text-slate-200 tabular-nums">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-semibold text-emerald-300">{telemetry.currentRegion}</span>
                  {telemetry.currentRoadName && (
                    <>
                      <span className="text-slate-500">·</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-800 text-amber-300">
                        {telemetry.currentRoadName}
                      </span>
                    </>
                  )}
                  <span className="text-slate-500">·</span>
                  <span className="font-semibold text-amber-300">₹{money.toLocaleString('en-IN')}</span>

                  {isConvoy ? (
                    <>
                      <span className="text-slate-500">·</span>
                      <span
                        className={`font-semibold ${
                          telemetry.convoyDetached ? 'text-amber-300' : 'text-emerald-400'
                        }`}
                      >
                        {telemetry.convoyDetached
                          ? 'Convoy Detached'
                          : `Convoy ${telemetry.convoyHitchAngleDeg}°`}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className={generatorOn ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                        {generatorOn ? '125kVA ON' : 'Gen OFF'}
                      </span>
                    </>
                  ) : isTractor ? (
                    <>
                      <span className="text-slate-500">·</span>
                      <span
                        className={`font-semibold ${
                          telemetry.trailerAttached ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {telemetry.trailerAttached
                          ? `Trailer ${telemetry.trailerAngleDeg}°`
                          : 'Trailer Detached'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-500">·</span>
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3 text-sky-400" />
                        {telemetry.passengersOnBoard}/{telemetry.maxCapacity}
                      </span>
                    </>
                  )}

                  <span className="text-slate-500">·</span>
                  <span
                    className={`flex items-center gap-1 font-semibold ${
                      safetyLow ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {telemetry.safetyScore}%
                  </span>
                </div>

                {/* Bagalkot GPS Readout */}
                {isBagalkot && telemetry.gpsDestinationName && (
                  <div className="flex items-center gap-1.5 text-[11px] text-sky-300">
                    <Navigation className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      GPS: <strong className="text-white">{telemetry.gpsDestinationName}</strong> ·{' '}
                      <span className="font-mono-num text-sky-200">{telemetry.gpsDistanceM}m</span>
                    </span>
                  </div>
                )}

                {/* Bus Route Next Stop Readout */}
                {!isBagalkot && telemetry.nextStop && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                    <span className="truncate max-w-[165px] sm:max-w-[260px]">
                      Next: <strong className="text-white">{telemetry.nextStop.name}</strong>{' '}
                      <span className="font-mono-num text-amber-300">{telemetry.distanceToNextStopM}m</span>
                    </span>
                    {telemetry.distanceRemainingKm > 0 && (
                      <span className="text-slate-400 font-mono-num">
                        · {telemetry.distanceRemainingKm} km left ({Math.round(telemetry.routeProgress * 100)}%)
                      </span>
                    )}
                  </div>
                )}

                {!isBagalkot && telemetry.distanceRemainingKm > 0 && (
                  <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-150"
                      style={{ width: `${Math.round(telemetry.routeProgress * 100)}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Active DJ Event Mission Tracker */}
              {telemetry.activeDJMission && (
                <div className="bg-slate-950/92 border border-fuchsia-400/50 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] pointer-events-auto">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-fuchsia-300 font-bold truncate">
                      <Disc3 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{telemetry.activeDJMission.mission.title}</span>
                    </div>
                    {telemetry.activeDJMission.phase === 'en_route' ? (
                      <div className="text-slate-300">
                        Drive to village plaza ·{' '}
                        <span className="font-mono-num text-amber-300">
                          {telemetry.activeDJMission.distanceToEventM}m away
                        </span>
                      </div>
                    ) : telemetry.activeDJMission.phase === 'parked_ready' ? (
                      <div className="text-amber-300 font-semibold">
                        Stop rig, open DJ Deck, play music & switch DJ Lights ON!
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-emerald-300 font-semibold">
                          <span>Performing Show</span>
                          <span className="font-mono-num">
                            {Math.round(telemetry.activeDJMission.progressSec)}s /{' '}
                            {telemetry.activeDJMission.mission.showDurationSec}s · Energy{' '}
                            {Math.round(telemetry.activeDJMission.crowdEnergy)}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-fuchsia-400 transition-all duration-150"
                            style={{
                              width: `${Math.min(
                                100,
                                (telemetry.activeDJMission.progressSec /
                                  telemetry.activeDJMission.mission.showDurationSec) *
                                  100
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onCancelDJMission}
                    title="Cancel DJ Mission"
                    className="w-6 h-6 rounded-md bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* External Camera Adjustment Panel */}
          {!isDriverCam && camAdjustOpen && (
            <div className="bg-slate-950/94 border border-white/15 rounded-2xl p-3 w-64 sm:w-72 space-y-2.5 pointer-events-auto shadow-xl">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">External Camera Controls</span>
                <button
                  type="button"
                  onClick={onResetExternalCam}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-400 font-semibold text-[11px]"
                >
                  Reset Behind
                </button>
              </div>

              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between text-slate-300">
                  <span>Distance</span>
                  <span className="font-mono-num text-white">{extCamDistance.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  min={7.5}
                  max={28}
                  step={0.5}
                  value={extCamDistance}
                  onChange={(e) => onSetExternalCam(Number(e.target.value), undefined)}
                  className="w-full accent-amber-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between text-slate-300">
                  <span>Height</span>
                  <span className="font-mono-num text-white">{extCamHeight.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  min={2.2}
                  max={14.0}
                  step={0.2}
                  value={extCamHeight}
                  onChange={(e) => onSetExternalCam(undefined, Number(e.target.value))}
                  className="w-full accent-amber-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onAdjustExternalCam(-0.45, 0, 0)}
                  className="flex-1 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold"
                >
                  ◀ Rotate Left
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustExternalCam(0.45, 0, 0)}
                  className="flex-1 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold"
                >
                  Rotate Right ▶
                </button>
              </div>
              <div className="text-[10px] text-slate-400 text-center">
                Tip: Drag anywhere on screen to orbit & adjust height
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Transient Event Banner */}
      {telemetry.statusBanner && (
        <div className="relative z-10 self-center mt-1 bg-slate-950/92 border border-amber-400/45 text-amber-200 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium tracking-wide text-center max-w-[85vw]">
          {telemetry.statusBanner}
        </div>
      )}

      {/* BOTTOM CONTROLS */}
      <div className="relative z-10 mt-auto flex items-end justify-between gap-3">
        {/* LEFT SIDE: Turn Indicators + Steering Wheel */}
        <div className="flex flex-col items-start gap-2">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={() => onToggleIndicator('left')}
              aria-label="Left Indicator"
              className={`w-10 h-9 rounded-lg border text-xs font-bold ${
                telemetry.leftIndicator || telemetry.hazardOn
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : 'bg-slate-950/88 text-slate-300 border-white/15'
              }`}
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => onToggleIndicator('hazard')}
              aria-label="Hazard Lights"
              className={`w-10 h-9 rounded-lg border text-xs font-bold ${
                telemetry.hazardOn
                  ? 'bg-red-600 text-white border-red-400'
                  : 'bg-slate-950/88 text-slate-300 border-white/15'
              }`}
            >
              ⚠
            </button>
            <button
              type="button"
              onClick={() => onToggleIndicator('right')}
              aria-label="Right Indicator"
              className={`w-10 h-9 rounded-lg border text-xs font-bold ${
                telemetry.rightIndicator || telemetry.hazardOn
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : 'bg-slate-950/88 text-slate-300 border-white/15'
              }`}
            >
              ▶
            </button>
          </div>

          <TouchSteeringWheel
            styleMode={steerStyle}
            currentSteer={telemetry.steeringAngle}
            onAnalogSteer={onAnalogSteer}
            onButtonSteer={onButtonSteer}
          />
        </div>

        {/* RIGHT SIDE: Handbrake + Horn + Reverse + Brake + Accelerator */}
        <div className="flex flex-col items-end gap-2.5 pointer-events-auto touch-none">
          {/* Top Row on Right Side: Handbrake + Horn + Reverse */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label="Handbrake"
              onClick={onToggleHandbrake}
              className={`h-11 sm:h-12 px-2.5 sm:px-3.5 rounded-xl border flex items-center justify-center gap-1 text-xs font-bold active:scale-95 transition-transform touch-none ${
                telemetry.handbrakeOn
                  ? 'bg-red-600 text-white border-red-300'
                  : 'bg-slate-950/92 text-slate-200 border-white/18'
              }`}
            >
              <ParkingSquare className="w-4 h-4" />
              <span>PARK</span>
            </button>

            <button
              type="button"
              aria-label="Horn Button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                onHorn(true);
              }}
              onPointerUp={() => onHorn(false)}
              onPointerCancel={() => onHorn(false)}
              className="h-11 sm:h-12 px-3 sm:px-4 rounded-xl bg-red-600 hover:bg-red-500 active:scale-95 text-white border border-red-300/60 flex items-center justify-center gap-1.5 text-xs font-bold touch-none"
            >
              <Volume2 className="w-4 h-4" />
              <span>HORN</span>
            </button>

            <button
              type="button"
              aria-label="Reverse Button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                revPressTimeRef.current = performance.now();
                setRevPressed(true);
                onReverseHold(true);
              }}
              onPointerUp={() => {
                setRevPressed(false);
                onReverseHold(false);
                if (performance.now() - revPressTimeRef.current < 240) {
                  onToggleReverse();
                }
              }}
              onPointerCancel={() => {
                setRevPressed(false);
                onReverseHold(false);
              }}
              className={`h-11 sm:h-12 px-3 sm:px-4 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold active:scale-95 transition-transform touch-none ${
                revPressed || isReverseActive
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : 'bg-slate-950/92 text-slate-100 border-white/18'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>REV</span>
            </button>
          </div>

          {/* Bottom Row on Right Side: Brake Pedal + Accelerator Pedal */}
          <div className="flex items-end gap-2.5">
            <button
              type="button"
              aria-label="Brake Pedal"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                onBrake(1);
              }}
              onPointerUp={() => onBrake(0)}
              onPointerCancel={() => onBrake(0)}
              className="w-15 h-20 sm:w-[72px] sm:h-24 rounded-xl bg-slate-950/92 active:bg-red-700 border-2 border-red-500/75 flex flex-col items-center justify-end pb-2 text-[11px] font-bold text-red-300 active:text-white active:scale-95 transition-transform touch-none"
            >
              <div className="w-9 h-1.5 bg-red-400/70 rounded-full mb-auto mt-3" />
              <span>BRAKE</span>
            </button>

            <button
              type="button"
              aria-label="Accelerator Pedal"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                onThrottle(1);
              }}
              onPointerUp={() => onThrottle(0)}
              onPointerCancel={() => onThrottle(0)}
              className="w-15 h-26 sm:w-[72px] sm:h-32 rounded-xl bg-slate-950/92 active:bg-emerald-600 border-2 border-emerald-500/80 flex flex-col items-center justify-end pb-2 text-[11px] font-bold text-emerald-300 active:text-white active:scale-95 transition-transform touch-none"
            >
              <div className="w-9 h-1.5 bg-emerald-400/75 rounded-full mb-auto mt-3" />
              <span>GAS</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

