import React, { useMemo, useState } from 'react';
import { Map as MapIcon, Minimize2 } from 'lucide-react';
import { WorldMapData } from '../types/game';

interface MiniMapProps {
  mapData: WorldMapData | null;
  busPosX: number;
  busPosZ: number;
  busYaw: number;
  nextStopId: string | null;
  collectedStopIds: string[];
  onOpenFullMap?: () => void;
}

export const MiniMap: React.FC<MiniMapProps> = ({
  mapData,
  busPosX,
  busPosZ,
  busYaw,
  nextStopId,
  collectedStopIds,
  onOpenFullMap,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const bounds = useMemo(() => {
    if (!mapData) {
      return { minX: -250, maxX: 1100, minZ: -700, maxZ: 650 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    const expand = (x: number, z: number) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    };

    for (const p of mapData.mainPath) expand(p.x, p.z);
    if (mapData.roadEdges) {
      for (const edge of mapData.roadEdges) {
        for (const p of edge.points) expand(p.x, p.z);
      }
    }
    if (minX === Infinity) {
      for (const s of mapData.stops) expand(s.x, s.z);
    }
    if (minX === Infinity) {
      return { minX: -250, maxX: 1100, minZ: -700, maxZ: 650 };
    }

    const pad = mapData.mode === 'bagalkot_district' ? 160 : 95;
    return {
      minX: minX - pad,
      maxX: maxX + pad,
      minZ: minZ - pad,
      maxZ: maxZ + pad,
    };
  }, [mapData]);

  if (!mapData) return null;

  const size = 120;
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
  const scale = size / Math.max(spanX, spanZ);
  const offX = (size - spanX * scale) / 2;
  const offZ = (size - spanZ * scale) / 2;

  const toSvg = (wx: number, wz: number) => ({
    x: offX + (wx - bounds.minX) * scale,
    y: offZ + (wz - bounds.minZ) * scale,
  });

  const mainPoints = mapData.mainPath
    .map((p) => {
      const s = toSvg(p.x, p.z);
      return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
    })
    .join(' ');

  const bypassPoints = mapData.bypassPath
    .map((p) => {
      const s = toSvg(p.x, p.z);
      return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
    })
    .join(' ');

  const gpsPoints = mapData.gpsRoutePoints
    ? mapData.gpsRoutePoints
        .map((p) => {
          const s = toSvg(p.x, p.z);
          return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
        })
        .join(' ')
    : '';

  const busPt = toSvg(busPosX, busPosZ);
  const busDeg = (-busYaw * 180) / Math.PI;

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        title="Show Navigation Map"
        className="w-10 h-10 rounded-xl bg-slate-950/90 border border-white/15 text-amber-400 flex items-center justify-center pointer-events-auto"
      >
        <MapIcon className="w-4 h-4" />
      </button>
    );
  }

  return (
    <div className="relative bg-slate-950/90 border border-white/15 rounded-2xl p-1.5 pointer-events-auto shadow-lg w-[104px] h-[104px] sm:w-[126px] sm:h-[126px]">
      <button
        type="button"
        onClick={() => setCollapsed(true)}
        title="Minimize Map"
        className="absolute top-1 right-1 z-10 w-5 h-5 rounded-md bg-slate-900/90 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center"
      >
        <Minimize2 className="w-3 h-3" />
      </button>

      <svg
        viewBox={`0 0 ${size} ${size}`}
        onClick={onOpenFullMap}
        className={`w-full h-full rounded-xl bg-slate-900/90 ${onOpenFullMap ? 'cursor-pointer' : ''}`}
        aria-label={
          mapData.mode === 'bagalkot_district'
            ? 'Bagalkot District Navigation Map'
            : 'Karnataka Route Navigation Map'
        }
      >
        {mapData.mode === 'bagalkot_district' ? (
          <>
            {/* Connected District Road Network */}
            {mapData.roadEdges?.map((edge) => {
              const pts = edge.points
                .map((p) => {
                  const s = toSvg(p.x, p.z);
                  return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
                })
                .join(' ');
              const stroke =
                edge.roadClass === 'NH'
                  ? '#d97706'
                  : edge.roadClass === 'SH'
                    ? '#64748b'
                    : '#475569';
              const strokeWidth = edge.roadClass === 'NH' ? 2.4 : edge.roadClass === 'SH' ? 1.7 : 1.1;
              return (
                <polyline
                  key={edge.id}
                  points={pts}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

            {/* Active GPS Route Polyline */}
            {gpsPoints && (
              <polyline
                points={gpsPoints}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Settlements / DJ Event Pins */}
            {mapData.stops.map((st) => {
              const pt = toSvg(st.x, st.z);
              const fill =
                st.type === 'event'
                  ? '#e879f9'
                  : st.kind === 'city'
                    ? '#facc15'
                    : st.kind === 'heritage' || st.kind === 'pilgrimage'
                      ? '#38bdf8'
                      : st.kind === 'town'
                        ? '#cbd5e1'
                        : '#64748b';
              const r = st.type === 'event' ? 3.1 : st.kind === 'city' ? 2.7 : 1.6;
              return (
                <circle
                  key={st.id}
                  cx={pt.x.toFixed(1)}
                  cy={pt.y.toFixed(1)}
                  r={r}
                  fill={fill}
                  stroke="#0f172a"
                  strokeWidth="0.6"
                />
              );
            })}
          </>
        ) : (
          <>
            {/* Bypass Road */}
            {bypassPoints && (
              <polyline
                points={bypassPoints}
                fill="none"
                stroke="#475569"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Main Connected Highway Loop */}
            <polygon
              points={mainPoints}
              fill="none"
              stroke="#64748b"
              strokeWidth="4.2"
              strokeLinejoin="round"
            />
            <polygon
              points={mainPoints}
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              strokeLinejoin="round"
            />

            {/* Bus Stops & Fuel Stations */}
            {mapData.stops.map((st) => {
              const pt = toSvg(st.x, st.z);
              const isDone = collectedStopIds.includes(st.id);
              const isNext = nextStopId === st.id;
              const fill =
                st.type === 'fuel'
                  ? '#f59e0b'
                  : isDone
                    ? '#475569'
                    : st.type === 'terminal'
                      ? '#38bdf8'
                      : '#22c55e';
              return (
                <g key={st.id} transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`}>
                  {isNext && <circle r="5.5" fill="none" stroke="#facc15" strokeWidth="1.4" />}
                  <circle
                    r={st.type === 'terminal' ? 3.2 : 2.5}
                    fill={fill}
                    stroke="#0f172a"
                    strokeWidth="0.8"
                  />
                </g>
              );
            })}
          </>
        )}

        {/* Player Vehicle Marker + Heading */}
        <g transform={`translate(${busPt.x.toFixed(1)}, ${busPt.y.toFixed(1)}) rotate(${busDeg.toFixed(1)})`}>
          <polygon
            points="0,-6.5 4.8,5 0,2.2 -4.8,5"
            fill="#facc15"
            stroke="#0f172a"
            strokeWidth="1.2"
          />
        </g>
      </svg>
    </div>
  );
};

