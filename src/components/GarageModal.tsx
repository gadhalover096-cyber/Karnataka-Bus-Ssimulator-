import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Disc3,
  Eye,
  Gauge,
  Link2,
  Play,
  RotateCw,
  Settings2,
  Sparkles,
  Truck,
  Users,
  Volume2,
  Wrench,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  DJ_CONVOY_SPEC,
  DJ_TRACTOR_SPEC,
  TRACTOR_PAINT_SWATCHES,
} from '../data/bagalkotData';
import { BUS_SPECS, CORPORATION_META, CORPORATION_ORDER } from '../data/gameData';
import {
  ActiveVehicleType,
  BusCorporation,
  BusId,
  GarageCameraView,
  GearMode,
  GraphicsQuality,
  PlayerProgress,
  SteerControlStyle,
  TractorCustomization,
  VehicleCategory,
} from '../types/game';

interface GarageModalProps {
  progress: PlayerProgress;
  previewBusId: BusId;
  previewVehicleType: ActiveVehicleType;
  onPreviewBus: (busId: BusId) => void;
  onPreviewTractor: () => void;
  onPreviewConvoy: () => void;
  onSelectBus: (busId: BusId) => void;
  onSelectTractor: () => void;
  onSelectConvoy: () => void;
  onChangeTractorCustomization: (next: TractorCustomization) => void;
  onUpgradeBus: (busId: BusId, part: 'engineLevel' | 'brakeLevel' | 'tankLevel') => void;
  onChangeSteerStyle: (style: SteerControlStyle) => void;
  onChangeGearMode: (mode: GearMode) => void;
  onChangeGraphicsQuality: (q: GraphicsQuality) => void;
  onChangeFpsLimit: (fps: 30 | 60) => void;
  onChangeVolume: (vol: number) => void;
  showroomCameraView: GarageCameraView;
  onChangeShowroomCamera: (view: GarageCameraView) => void;
  onOrbitShowroom: (dYawRad: number, dPitchRad?: number, dZoom?: number) => void;
  onClose: () => void;
  onDriveBus: (busId: BusId) => void;
  onDriveTractor: () => void;
  onDriveConvoy: () => void;
}

const SHOWROOM_VIEWS: { id: GarageCameraView; label: string }[] = [
  { id: 'rotate360', label: '360°' },
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
];

const QUALITY_OPTIONS: { id: GraphicsQuality; label: string }[] = [
  { id: 'low', label: 'LOW' },
  { id: 'medium', label: 'MED' },
  { id: 'high', label: 'HIGH' },
  { id: 'ultra', label: 'ULTRA' },
  { id: 'extreme', label: 'EXTREME' },
];

export const GarageModal: React.FC<GarageModalProps> = ({
  progress,
  previewBusId,
  previewVehicleType,
  onPreviewBus,
  onPreviewTractor,
  onPreviewConvoy,
  onSelectBus,
  onSelectTractor,
  onSelectConvoy,
  onChangeTractorCustomization,
  onUpgradeBus,
  onChangeSteerStyle,
  onChangeGearMode,
  onChangeGraphicsQuality,
  onChangeFpsLimit,
  onChangeVolume,
  showroomCameraView,
  onChangeShowroomCamera,
  onOrbitShowroom,
  onClose,
  onDriveBus,
  onDriveTractor,
  onDriveConvoy,
}) => {
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number } | null>(null);
  const spec = BUS_SPECS[previewBusId];
  const resolveCategory = (vType: ActiveVehicleType, bId: BusId): VehicleCategory =>
    vType === 'dj_convoy'
      ? 'DJ_CONVOY'
      : vType === 'dj_tractor'
        ? 'DJ_TRACTOR'
        : BUS_SPECS[bId].corporation;

  const [activeCategory, setActiveCategory] = useState<VehicleCategory>(() =>
    resolveCategory(previewVehicleType, previewBusId)
  );

  useEffect(() => {
    setActiveCategory(resolveCategory(previewVehicleType, previewBusId));
  }, [previewBusId, previewVehicleType]);

  const isTractorTab = activeCategory === 'DJ_TRACTOR';
  const isConvoyTab = activeCategory === 'DJ_CONVOY';
  const isNonBusTab = isTractorTab || isConvoyTab;
  const activeCorp: BusCorporation = isNonBusTab ? spec.corporation : activeCategory;
  const corpInfo = CORPORATION_META[activeCorp];
  const corpBuses = corpInfo.buses;
  const isBusSelected = progress.selectedVehicleType === 'bus' && progress.selectedBus === previewBusId;
  const isTractorSelected = progress.selectedVehicleType === 'dj_tractor';
  const isConvoySelected = progress.selectedVehicleType === 'dj_convoy';
  const upg = progress.upgrades[previewBusId];
  const tractorCustom = progress.tractorCustomization;

  const getUpgradeCost = (lvl: number) => lvl * 350;

  const handleCorpTabClick = (corp: BusCorporation) => {
    setActiveCategory(corp);
    const buses = CORPORATION_META[corp].buses;
    const targetBus = buses.includes(previewBusId)
      ? previewBusId
      : buses.includes(progress.selectedBus)
        ? progress.selectedBus
        : buses[0];
    onPreviewBus(targetBus);
    soundEngine.playEnginePreviewPulse(BUS_SPECS[targetBus].engineProfile);
  };

  const handleTractorTabClick = () => {
    setActiveCategory('DJ_TRACTOR');
    onPreviewTractor();
    soundEngine.playEnginePreviewPulse('tractor_diesel');
  };

  const handleConvoyTabClick = () => {
    setActiveCategory('DJ_CONVOY');
    onPreviewConvoy();
    soundEngine.playEnginePreviewPulse('truck_diesel');
  };

  const handleBusCardClick = (busId: BusId) => {
    onPreviewBus(busId);
    soundEngine.playEnginePreviewPulse(BUS_SPECS[busId].engineProfile);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-5">
      {/* Top Bar + Showroom Camera View Bar leaving center 3D rotating vehicle preview clear */}
      <div className="flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={onClose}
          className="h-10 px-3.5 sm:px-4 rounded-xl bg-slate-950/90 border border-white/15 text-slate-100 hover:bg-slate-800 flex items-center gap-2 text-sm font-medium whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        {/* Showroom Inspection Camera Presets */}
        <div className="flex items-center gap-1 bg-slate-950/92 border border-white/15 rounded-xl p-1">
          <Eye className="w-3.5 h-3.5 text-amber-400 mx-1.5 hidden sm:block shrink-0" />
          {SHOWROOM_VIEWS.map((v) => {
            const active = showroomCameraView === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onChangeShowroomCamera(v.id)}
                className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {v.id === 'rotate360' && <RotateCw className="w-3 h-3" />}
                <span>{v.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden lg:flex items-center gap-2 bg-slate-950/90 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-slate-200">
          {isConvoyTab ? (
            <>
              <Truck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-bold text-white">UTSAV DJ CONVOY</span>
              <span className="text-slate-400">·</span>
              <span>{DJ_CONVOY_SPEC.name}</span>
            </>
          ) : isTractorTab ? (
            <>
              <Disc3 className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
              <span className="font-bold text-white">BAGALKOT DJ RIG</span>
              <span className="text-slate-400">·</span>
              <span>{DJ_TRACTOR_SPEC.name}</span>
            </>
          ) : (
            <>
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: CORPORATION_META[spec.corporation].badgeColor }}
              />
              <span className="font-bold text-white">{spec.corporation}</span>
              <span className="text-slate-400">·</span>
              <span>{spec.name}</span>
            </>
          )}
        </div>

        <div className="bg-slate-950/90 border border-white/15 rounded-xl px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-amber-400 tabular-nums whitespace-nowrap">
          ₹{progress.money.toLocaleString('en-IN')}
        </div>
      </div>

      {/* Interactive Drag-to-Orbit / Scroll-to-Zoom 3D Stage Opening */}
      <div
        className="flex-1 pointer-events-auto cursor-grab active:cursor-grabbing select-none"
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          setDragOrigin({ x: e.clientX, y: e.clientY });
        }}
        onPointerMove={(e) => {
          if (!dragOrigin) return;
          const dx = e.clientX - dragOrigin.x;
          const dy = e.clientY - dragOrigin.y;
          setDragOrigin({ x: e.clientX, y: e.clientY });
          onOrbitShowroom(-dx * 0.0085, dy * 0.0055, 0);
        }}
        onPointerUp={() => setDragOrigin(null)}
        onPointerCancel={() => setDragOrigin(null)}
        onWheel={(e) => {
          onOrbitShowroom(0, 0, e.deltaY * 0.0008);
        }}
      />

      {/* Bottom Vehicle Selection Garage Dock */}
      <div className="w-full max-w-5xl mx-auto bg-slate-950/94 border border-white/15 rounded-2xl p-2 sm:p-2.5 pointer-events-auto max-h-[60vh] overflow-y-auto shadow-2xl">
        {/* 6 Category Tabs: 4 Bus Corporations + DJ Tractor + DJ Convoy */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 sm:gap-1.5 pb-1.5 border-b border-white/10">
          {CORPORATION_ORDER.map((corp) => {
            const info = CORPORATION_META[corp];
            const isTabActive = !isNonBusTab && activeCorp === corp;
            const hasActiveBus =
              progress.selectedVehicleType === 'bus' && info.buses.includes(progress.selectedBus);
            return (
              <button
                key={corp}
                type="button"
                onClick={() => handleCorpTabClick(corp)}
                className={`px-1.5 sm:px-2.5 py-1.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                  isTabActive
                    ? 'bg-amber-500 text-slate-950 border-amber-300'
                    : 'bg-slate-900/90 text-slate-200 border-white/10 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0 border border-black/20"
                      style={{ backgroundColor: info.badgeColor }}
                    />
                    <span className="font-display font-bold text-[11px] sm:text-sm truncate">
                      {info.shortName}
                    </span>
                  </div>
                  <span
                    className={`hidden sm:inline text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      isTabActive
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {info.buses.length}
                  </span>
                </div>
                <div
                  className={`text-[10px] truncate mt-0.5 ${
                    isTabActive ? 'text-slate-900 font-medium' : 'text-slate-400'
                  }`}
                >
                  {hasActiveBus ? 'Active' : info.fullName.split(' ')[0]}
                </div>
              </button>
            );
          })}

          {/* 5th Tab: DJ Tractor */}
          <button
            type="button"
            onClick={handleTractorTabClick}
            className={`px-1.5 sm:px-2.5 py-1.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
              isTractorTab
                ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                : 'bg-slate-900/90 text-slate-200 border-white/10 hover:bg-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <Disc3
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isTractorTab ? 'text-white' : 'text-fuchsia-400'
                  }`}
                />
                <span className="font-display font-bold text-[11px] sm:text-sm truncate">
                  DJ Tractor
                </span>
              </div>
              <span
                className={`hidden sm:inline text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  isTractorTab ? 'bg-black/25 text-white' : 'bg-slate-800 text-fuchsia-300'
                }`}
              >
                DJ
              </span>
            </div>
            <div
              className={`text-[10px] truncate mt-0.5 ${
                isTractorTab ? 'text-fuchsia-100 font-medium' : 'text-slate-400'
              }`}
            >
              {isTractorSelected ? 'Active Rig' : 'Bagalkot 855'}
            </div>
          </button>

          {/* 6th Tab: DJ Truck + Ganapati Convoy */}
              <button
                type="button"
                onClick={handleConvoyTabClick}
                className={`px-1.5 sm:px-2 py-1.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                  isConvoyTab
                    ? 'bg-red-600 text-white border-amber-300'
                    : 'bg-slate-900/90 text-slate-200 border-white/10 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-0.5">
                  <div className="flex items-center gap-1 min-w-0">
                    <Truck
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isConvoyTab ? 'text-amber-300' : 'text-amber-400'
                      }`}
                    />
                    <span className="font-display font-bold text-[11px] sm:text-xs whitespace-nowrap">
                      DJ Convoy
                    </span>
                  </div>
                  <span
                    className={`hidden lg:inline text-[9px] font-bold px-1 py-0.5 rounded shrink-0 ${
                      isConvoyTab ? 'bg-black/25 text-amber-200' : 'bg-slate-800 text-amber-300'
                    }`}
                  >
                    3-UNIT
                  </span>
                </div>
                <div
                  className={`text-[10px] truncate mt-0.5 ${
                    isConvoyTab ? 'text-amber-100 font-medium' : 'text-slate-400'
                  }`}
                >
                  {isConvoySelected ? 'Active Rig' : 'Ganapati Rig'}
                </div>
              </button>
            </div>

        {/* Row 2: Either Corporation Bus Models List OR Tractor Paint & Rig Swatches */}
        {isNonBusTab ? (
          <div className="flex items-center gap-2 overflow-x-auto py-2 border-b border-white/10">
            {TRACTOR_PAINT_SWATCHES.map((sw) => {
              const activePaint = tractorCustom.bodyColor.toLowerCase() === sw.bodyColor.toLowerCase();
              return (
                <button
                  key={sw.name}
                  type="button"
                  onClick={() =>
                    onChangeTractorCustomization({
                      ...tractorCustom,
                      bodyColor: sw.bodyColor,
                      hoodStripeColor: sw.stripeColor,
                    })
                  }
                  className={`min-w-[148px] p-2 rounded-xl border text-left transition-all flex items-center gap-2 shrink-0 ${
                    activePaint
                      ? 'bg-slate-800 border-fuchsia-400 ring-1 ring-fuchsia-400/50'
                      : 'bg-slate-900/80 border-white/10 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg overflow-hidden border border-white/20 shrink-0 flex flex-col">
                    <div className="h-2/3 w-full" style={{ backgroundColor: sw.bodyColor }} />
                    <div className="h-1/3 w-full" style={{ backgroundColor: sw.stripeColor }} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{sw.name}</div>
                    <div className="text-[10px] text-slate-400">60HP Hood Livery</div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto py-2 border-b border-white/10">
            {corpBuses.map((id) => {
              const b = BUS_SPECS[id];
              const isPrev = previewBusId === id;
              const isThisSelected = isBusSelected && progress.selectedBus === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleBusCardClick(id)}
                  className={`min-w-[160px] sm:min-w-[200px] flex-1 p-2 rounded-xl border text-left transition-all flex items-center gap-2 ${
                    isPrev
                      ? 'bg-slate-800 border-amber-400 ring-1 ring-amber-400/50'
                      : 'bg-slate-900/80 border-white/10 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg overflow-hidden border border-white/20 shrink-0 flex flex-col">
                    <div className="h-1/2 w-full" style={{ backgroundColor: b.secondaryColor }} />
                    <div className="h-1/2 w-full" style={{ backgroundColor: b.primaryColor }} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                        {b.name}
                      </span>
                      {isThisSelected && (
                        <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5 tabular-nums">
                      <span>{b.maxSpeedKmh} km/h</span>
                      <span>·</span>
                      <span>{b.capacity} Seats</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Selected Vehicle Details + Upgrades/Customizations + Shared Settings & Actions */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-2.5 pt-1.5">
          {/* Left: Details */}
          {isConvoyTab ? (
            <div className="flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-red-600 text-white">
                      GANAPATI UTSAV CONVOY
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      DJ Truck + Coupled Tractor + Sculpted Ganapati Trailer
                    </span>
                  </div>
                  <h2 className="font-display text-base sm:text-xl font-bold text-white mt-0.5">
                    {DJ_CONVOY_SPEC.name}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {DJ_CONVOY_SPEC.subtitle} · {DJ_CONVOY_SPEC.kannadaLabel}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => soundEngine.playEnginePreviewPulse('truck_diesel')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-amber-300 flex items-center gap-1.5 shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Rev Truck</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-amber-400" />
                    <span>Top Speed</span>
                  </div>
                  <div className="font-mono-num font-bold text-white mt-0.5">
                    {DJ_CONVOY_SPEC.maxSpeedKmh} km/h
                  </div>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Link2 className="w-3 h-3 text-amber-400" />
                    <span>Articulation</span>
                  </div>
                  <div className="font-semibold text-white mt-0.5">3-Unit Coupled</div>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-sky-400" />
                    <span>Sound & Power</span>
                  </div>
                  <div className="font-semibold text-sky-300 mt-0.5">8-Sub + 125kVA Gen + Idol</div>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400">Reg Plate</div>
                  <div className="font-mono-num font-bold text-emerald-400 mt-0.5">
                    {DJ_CONVOY_SPEC.plateNumber}
                  </div>
                </div>
              </div>

              {/* Coupled Tractor Accessories */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['canopyEnabled', 'Tractor Canopy'],
                    ['garlandEnabled', 'Marigold Garland'],
                    ['chromeExhaust', 'Chrome Exhaust'],
                  ] as const
                ).map(([key, label]) => {
                  const enabled = tractorCustom[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        onChangeTractorCustomization({
                          ...tractorCustom,
                          [key]: !enabled,
                        })
                      }
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        enabled
                          ? 'bg-red-600/20 border-amber-400/60 text-white'
                          : 'bg-slate-900 border-white/10 text-slate-400 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-[11px] font-medium">{label}</div>
                      <div className="text-xs font-bold mt-0.5">
                        {enabled ? 'Fitted (ON)' : 'Removed (OFF)'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : isTractorTab ? (
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-fuchsia-600 text-white">
                      BAGALKOT SPECIAL
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      Heavy 60HP Turbo + Articulated DJ Trailer
                    </span>
                  </div>
                  <h2 className="font-display text-base sm:text-xl font-bold text-white mt-0.5">
                    {DJ_TRACTOR_SPEC.name}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {DJ_TRACTOR_SPEC.subtitle} · {DJ_TRACTOR_SPEC.kannadaLabel}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => soundEngine.playEnginePreviewPulse('tractor_diesel')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-fuchsia-300 flex items-center gap-1.5 shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Rev Diesel</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-amber-400" />
                    <span>Top Speed</span>
                  </div>
                  <div className="font-mono-num font-bold text-white mt-0.5">
                    {DJ_TRACTOR_SPEC.maxSpeedKmh} km/h
                  </div>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Link2 className="w-3 h-3 text-fuchsia-400" />
                    <span>Hitch System</span>
                  </div>
                  <div className="font-semibold text-white mt-0.5">Detachable Dual-Axle</div>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-sky-400" />
                    <span>Audio & Lights</span>
                  </div>
                  <div className="font-semibold text-sky-300 mt-0.5">8-Sub + Laser + LED</div>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400">Reg Plate</div>
                  <div className="font-mono-num font-bold text-emerald-400 mt-0.5">
                    {DJ_TRACTOR_SPEC.plateNumber}
                  </div>
                </div>
              </div>

              {/* Tractor Accessories */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['canopyEnabled', 'Roof Canopy'],
                    ['garlandEnabled', 'Marigold Garland'],
                    ['chromeExhaust', 'Chrome Exhaust'],
                  ] as const
                ).map(([key, label]) => {
                  const enabled = tractorCustom[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        onChangeTractorCustomization({
                          ...tractorCustom,
                          [key]: !enabled,
                        })
                      }
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        enabled
                          ? 'bg-fuchsia-500/18 border-fuchsia-400/60 text-white'
                          : 'bg-slate-900 border-white/10 text-slate-400 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-[11px] font-medium">{label}</div>
                      <div className="text-xs font-bold mt-0.5">
                        {enabled ? 'Fitted (ON)' : 'Removed (OFF)'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[11px] font-bold px-2 py-0.5 rounded text-white"
                      style={{ backgroundColor: CORPORATION_META[spec.corporation].badgeColor }}
                    >
                      {spec.corporation}
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">{spec.category}</span>
                  </div>
                  <h2 className="font-display text-base sm:text-xl font-bold text-white mt-0.5">
                    {spec.name}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {spec.subtitle} · {spec.kannadaLabel}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => soundEngine.playEnginePreviewPulse(spec.engineProfile)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-sky-300 flex items-center gap-1.5 shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Rev Engine</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-amber-400" />
                    <span>Max Speed</span>
                  </div>
                  <div className="font-mono-num font-bold text-white mt-0.5">
                    {spec.maxSpeedKmh} km/h
                  </div>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400 flex items-center gap-1">
                    <Users className="w-3 h-3 text-emerald-400" />
                    <span>Capacity</span>
                  </div>
                  <div className="font-mono-num font-bold text-white mt-0.5">
                    {spec.capacity} Passengers
                  </div>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400">Engine Sound</div>
                  <div className="font-semibold text-sky-300 mt-0.5 truncate">{spec.engineLabel}</div>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2 border border-white/10">
                  <div className="text-slate-400">Plate & Fare</div>
                  <div className="font-mono-num font-bold text-emerald-400 mt-0.5">
                    {spec.plateNumber} · {spec.fareMultiplier}x
                  </div>
                </div>
              </div>

              {/* Bus Upgrades */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['engineLevel', 'Engine Power'],
                    ['brakeLevel', 'Air Brakes'],
                    ['tankLevel', 'Fuel Tank'],
                  ] as const
                ).map(([key, label]) => {
                  const lvl = upg[key];
                  const maxed = lvl >= 3;
                  const cost = getUpgradeCost(lvl);
                  const canAfford = progress.money >= cost;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={maxed || !canAfford}
                      onClick={() => onUpgradeBus(previewBusId, key)}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        maxed
                          ? 'bg-slate-900/60 border-emerald-500/30 text-slate-300'
                          : canAfford
                            ? 'bg-slate-900 hover:bg-slate-800 border-white/15 text-white'
                            : 'bg-slate-900/50 border-white/5 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-medium">
                        <span>{label}</span>
                        <Wrench className="w-3 h-3 text-amber-400" />
                      </div>
                      <div className="text-xs font-mono-num mt-0.5">
                        {maxed ? 'Max Lv.3' : `Lv.${lvl} → ₹${cost}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Right: Controls, Sound Volume, Graphics & Actions */}
          <div className="w-full md:w-76 flex flex-col justify-between gap-2 border-t md:border-t-0 md:border-l border-white/10 pt-2 md:pt-0 md:pl-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                <Settings2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Controls, Audio & Performance</span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Touch Steer</span>
                <div className="flex bg-slate-900 rounded-lg p-0.5 border border-white/10">
                  {(['wheel', 'buttons'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onChangeSteerStyle(s)}
                      className={`px-2.5 py-0.5 rounded-md capitalize font-medium ${
                        progress.steerStyle === s ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Transmission</span>
                <div className="flex bg-slate-900 rounded-lg p-0.5 border border-white/10">
                  {(['auto', 'manual'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChangeGearMode(g)}
                      className={`px-2.5 py-0.5 rounded-md capitalize font-medium ${
                        progress.gearMode === g ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">FPS Cap</span>
                <div className="flex bg-slate-900 rounded-lg p-0.5 border border-white/10">
                  {([30, 60] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => onChangeFpsLimit(f)}
                      className={`px-2.5 py-0.5 rounded-md font-mono-num font-bold text-[11px] ${
                        progress.fpsLimit === f ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      {f} FPS
                    </button>
                  ))}
                </div>
              </div>

              {/* Graphics Quality cleanly stacked so all 5 pills never overlap */}
              <div className="space-y-1 text-xs">
                <span className="text-slate-400 block">Graphics Quality</span>
                <div className="grid grid-cols-5 gap-0.5 bg-slate-900 rounded-lg p-0.5 border border-white/10">
                  {QUALITY_OPTIONS.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onChangeGraphicsQuality(q.id)}
                      className={`py-1 rounded-md text-[10px] font-bold text-center ${
                        progress.graphicsQuality === q.id
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-0.5 text-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Sound Volume</span>
                  <span className="font-mono-num text-white">{Math.round(progress.volume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={progress.volume}
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  className="w-full accent-amber-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
            </div>

            {isConvoyTab ? (
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onSelectConvoy();
                    soundEngine.playEnginePreviewPulse('truck_diesel');
                  }}
                  className={`h-9 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                    isConvoySelected
                      ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300'
                      : 'bg-red-600 hover:bg-red-500 text-white'
                  }`}
                >
                  {isConvoySelected && <Check className="w-3.5 h-3.5" />}
                  <span>{isConvoySelected ? 'Selected' : 'Select Convoy'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isConvoySelected) onSelectConvoy();
                    onDriveConvoy();
                  }}
                  className="h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Drive Convoy</span>
                </button>
              </div>
            ) : isTractorTab ? (
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onSelectTractor();
                    soundEngine.playEnginePreviewPulse('tractor_diesel');
                  }}
                  className={`h-9 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                    isTractorSelected
                      ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300'
                      : 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'
                  }`}
                >
                  {isTractorSelected && <Check className="w-3.5 h-3.5" />}
                  <span>{isTractorSelected ? 'Selected' : 'Select Tractor'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isTractorSelected) onSelectTractor();
                    onDriveTractor();
                  }}
                  className="h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Drive Bagalkot</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onSelectBus(previewBusId);
                    soundEngine.playEnginePreviewPulse(spec.engineProfile);
                  }}
                  className={`h-9 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                    isBusSelected
                      ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {isBusSelected && <Check className="w-3.5 h-3.5" />}
                  <span>{isBusSelected ? 'Selected' : 'Select Bus'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isBusSelected) onSelectBus(previewBusId);
                    onDriveBus(previewBusId);
                  }}
                  className="h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Drive Selected Bus</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

