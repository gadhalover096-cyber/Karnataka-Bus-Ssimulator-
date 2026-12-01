import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Truck,
} from 'lucide-react';
import {
  BAGALKOT_DJ_EVENTS,
  BAGALKOT_ROAD_EDGES,
  BAGALKOT_SETTLEMENT_MAP,
  BAGALKOT_SETTLEMENTS,
} from '../data/bagalkotData';
import { ActiveVehicleType, BagalkotSettlement } from '../types/game';

interface BagalkotMapModalProps {
  playerX: number;
  playerZ: number;
  gpsDestinationName: string | null;
  gpsRoutePoints?: { x: number; z: number }[];
  completedDJEvents: string[];
  activeVehicleType: ActiveVehicleType;
  isPlaying: boolean;
  onSetGPS: (settlementId: string) => void;
  onClearGPS: () => void;
  onTeleportToSettlement: (settlementId: string) => void;
  onStartDJEvent: (missionId: string) => void;
  onClose: () => void;
}

export const BagalkotMapModal: React.FC<BagalkotMapModalProps> = ({
  playerX,
  playerZ,
  gpsDestinationName,
  gpsRoutePoints,
  completedDJEvents,
  activeVehicleType,
  isPlaying,
  onSetGPS,
  onClearGPS,
  onTeleportToSettlement,
  onStartDJEvent,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'villages' | 'events'>('villages');
  const [selectedId, setSelectedId] = useState<string>('badami');

  const filteredSettlements = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BAGALKOT_SETTLEMENTS;
    return BAGALKOT_SETTLEMENTS.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.taluk.toLowerCase().includes(q) ||
        s.kannadaName.includes(q) ||
        s.roadCode.toLowerCase().includes(q)
    );
  }, [query]);

  const selectedSettlement: BagalkotSettlement =
    BAGALKOT_SETTLEMENT_MAP[selectedId] ?? BAGALKOT_SETTLEMENTS[0];

  // Aspect-preserving SVG Projection Bounds covering all 26 Bagalkot settlements cleanly
  const svgW = 540;
  const svgH = 380;
  const bounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of BAGALKOT_SETTLEMENTS) {
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.z < minZ) minZ = s.z;
      if (s.z > maxZ) maxZ = s.z;
    }
    const pad = 280;
    return {
      minX: minX - pad,
      maxX: maxX + pad,
      minZ: minZ - pad,
      maxZ: maxZ + pad,
    };
  }, []);

  const innerW = svgW - 44;
  const innerH = svgH - 44;
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
  const svgScale = Math.min(innerW / spanX, innerH / spanZ);
  const offX = 22 + (innerW - spanX * svgScale) / 2;
  const offY = 22 + (innerH - spanZ * svgScale) / 2;

  const toSvg = (wx: number, wz: number) => ({
    x: offX + (wx - bounds.minX) * svgScale,
    y: offY + (wz - bounds.minZ) * svgScale,
  });

  const gpsPolyline = useMemo(() => {
    if (!gpsRoutePoints || gpsRoutePoints.length < 2) return '';
    return gpsRoutePoints
      .map((p) => {
        const pt = toSvg(p.x, p.z);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');
  }, [gpsRoutePoints]);

  const playerPt = toSvg(playerX, playerZ);
  const distToSelectedM = Math.round(
    Math.hypot(playerX - selectedSettlement.x, playerZ - selectedSettlement.z)
  );

  return (
    <div className="fixed inset-0 z-30 bg-slate-950/84 flex items-center justify-center p-2.5 sm:p-5 pointer-events-auto">
      <div className="w-full max-w-5xl bg-slate-950 border border-white/15 rounded-2xl p-3.5 sm:p-5 max-h-[92vh] overflow-y-auto space-y-3.5 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <h2 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight">
              Bagalkot District Open-World Map & GPS
            </h2>
            <p className="text-[11px] text-slate-400">
              {BAGALKOT_SETTLEMENTS.length} Towns & Villages · Search any destination or launch a DJ Village Event
            </p>
          </div>
          <div className="flex items-center gap-2">
            {gpsDestinationName && (
              <button
                type="button"
                onClick={onClearGPS}
                className="h-9 px-3 rounded-xl bg-slate-900 border border-cyan-500/40 text-cyan-300 text-xs font-semibold hover:bg-slate-800"
              >
                Clear GPS ({gpsDestinationName})
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-xl bg-slate-900 border border-white/15 text-slate-200 hover:bg-slate-800 flex items-center gap-1.5 text-xs font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Left: Interactive District SVG Map */}
          <div className="lg:col-span-7 bg-slate-900/90 border border-white/10 rounded-xl p-2.5 space-y-2">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto rounded-lg bg-slate-950 border border-white/5"
              aria-label="Bagalkot District Open-World Road Network Map"
            >
              {/* Malaprabha River Band */}
              <path
                d={`M 0 ${toSvg(0, 310).y} Q ${svgW * 0.35} ${toSvg(0, 240).y}, ${svgW * 0.7} ${toSvg(0, 385).y} T ${svgW} ${toSvg(0, 305).y}`}
                fill="none"
                stroke="#0e7490"
                strokeWidth="6"
                strokeOpacity="0.45"
              />

              {/* Connected NH / SH / MDR / VR Roads */}
              {BAGALKOT_ROAD_EDGES.map((edge) => {
                const a = BAGALKOT_SETTLEMENT_MAP[edge.fromId];
                const b = BAGALKOT_SETTLEMENT_MAP[edge.toId];
                if (!a || !b) return null;
                const pa = toSvg(a.x, a.z);
                const pb = toSvg(b.x, b.z);
                const stroke =
                  edge.roadClass === 'NH'
                    ? '#f59e0b'
                    : edge.roadClass === 'SH'
                      ? '#94a3b8'
                      : edge.roadClass === 'MDR'
                        ? '#64748b'
                        : '#475569';
                return (
                  <line
                    key={edge.id}
                    x1={pa.x}
                    y1={pa.y}
                    x2={pb.x}
                    y2={pb.y}
                    stroke={stroke}
                    strokeWidth={edge.roadClass === 'NH' ? 2.8 : edge.roadClass === 'SH' ? 2.1 : 1.4}
                    strokeOpacity="0.82"
                  />
                );
              })}

              {/* Active GPS Route Line */}
              {gpsPolyline && (
                <polyline
                  points={gpsPolyline}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* 26 Settlements */}
              {BAGALKOT_SETTLEMENTS.map((s) => {
                const pt = toSvg(s.x, s.z);
                const isSel = s.id === selectedSettlement.id;
                const hasEvent = BAGALKOT_DJ_EVENTS.some((ev) => ev.settlementId === s.id);
                const dotColor =
                  s.kind === 'city'
                    ? '#facc15'
                    : hasEvent
                      ? '#ec4899'
                      : s.kind === 'town'
                        ? '#38bdf8'
                        : '#22c55e';
                return (
                  <g
                    key={s.id}
                    transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`}
                    onClick={() => setSelectedId(s.id)}
                    className="cursor-pointer"
                  >
                    {isSel && (
                      <circle r="10" fill="none" stroke="#ffffff" strokeWidth="1.6" />
                    )}
                    <circle
                      r={s.kind === 'city' ? 6 : s.kind === 'town' ? 4.5 : 3.5}
                      fill={dotColor}
                      stroke="#020617"
                      strokeWidth="1.2"
                    />
                    <text
                      x={pt.x > svgW - 85 ? -7 : 7}
                      y="3"
                      textAnchor={pt.x > svgW - 85 ? 'end' : 'start'}
                      fill={isSel ? '#ffffff' : '#cbd5e1'}
                      fontSize={s.kind === 'city' ? '10' : '8.2'}
                      fontWeight={s.kind === 'city' || isSel ? '700' : '500'}
                    >
                      {s.name.replace(' (Bilagi)', '').replace(' Cross', '')}
                    </text>
                  </g>
                );
              })}

              {/* Player Live Position */}
              <g transform={`translate(${playerPt.x.toFixed(1)}, ${playerPt.y.toFixed(1)})`}>
                <circle r="7" fill="#ef4444" stroke="#ffffff" strokeWidth="2" />
              </g>
            </svg>

            {/* Selected Settlement Action Bar */}
            <div className="bg-slate-950/90 border border-white/10 rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display font-bold text-sm sm:text-base text-white">
                    {selectedSettlement.name}
                  </span>
                  <span className="text-xs text-amber-300">{selectedSettlement.kannadaName}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                    {selectedSettlement.roadCode}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {selectedSettlement.landmarkLabel} · {distToSelectedM}m away
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSetGPS(selectedSettlement.id)}
                  className="h-9 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Set GPS Route</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTeleportToSettlement(selectedSettlement.id)}
                  className="h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>{isPlaying ? 'Spawn Here' : 'Drive From Here'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Village Search List OR DJ Village Event Missions */}
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setTab('villages')}
                className={`h-8 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                  tab === 'villages' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Towns & Villages</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('events')}
                className={`h-8 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                  tab === 'events' ? 'bg-fuchsia-500 text-white' : 'text-slate-300'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>DJ Events ({BAGALKOT_DJ_EVENTS.length})</span>
              </button>
            </div>

            {tab === 'villages' ? (
              <div className="bg-slate-900/90 border border-white/10 rounded-xl p-2.5 space-y-2 flex-1 flex flex-col">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Badami, Aihole, Ilkal, Jamkhandi..."
                    className="w-full h-9 pl-8 pr-3 rounded-lg bg-slate-950 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1 max-h-72 overflow-y-auto pr-1">
                  {filteredSettlements.map((s) => {
                    const active = s.id === selectedSettlement.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedId(s.id)}
                        className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                          active
                            ? 'bg-amber-500/18 border border-amber-400/60 text-white'
                            : 'bg-slate-950/60 hover:bg-slate-800 text-slate-200 border border-white/5'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">
                            {s.name}{' '}
                            <span className="text-[11px] font-normal text-amber-300">
                              {s.kannadaName}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {s.taluk} Taluk · {s.roadCode} · {s.populationLabel}
                          </div>
                        </div>
                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                          {s.kind}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="bg-slate-900/90 border border-white/10 rounded-xl p-2.5 space-y-2 max-h-[340px] overflow-y-auto">
                <div className="text-[11px] text-slate-300 px-1">
                  {activeVehicleType === 'bus'
                    ? 'Tip: Accepting a DJ Event deploys your Bagalkot King 855 DJ Rig!'
                    : activeVehicleType === 'dj_convoy'
                      ? 'Drive the DJ Truck + Ganapati Idol Convoy to the glowing Pink Event Zone, stop, and run DJ Beats + Lights!'
                      : 'Drive to the glowing Pink Event Zone, stop, and play DJ Beats + Lights!'}
                </div>
                {BAGALKOT_DJ_EVENTS.map((ev) => {
                  const done = completedDJEvents.includes(ev.id);
                  return (
                    <div
                      key={ev.id}
                      className="p-2.5 rounded-xl bg-slate-950/80 border border-white/10 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display text-sm font-bold text-white leading-tight">
                            {ev.title}
                          </div>
                          <div className="text-[11px] text-fuchsia-300">{ev.kannadaTitle}</div>
                        </div>
                        {done ? (
                          <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Done
                          </span>
                        ) : (
                          <span className="text-xs font-mono-num font-bold text-amber-400 shrink-0">
                            ₹{ev.reward}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">{ev.description}</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] text-slate-400 uppercase">
                          {ev.showDurationSec}s Live Show · {ev.recommendedTime}
                        </span>
                        <button
                          type="button"
                          onClick={() => onStartDJEvent(ev.id)}
                          className="h-8 px-3 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-400 text-white font-bold text-xs"
                        >
                          Accept & Set GPS
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
