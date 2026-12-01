import React from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  Compass,
  Moon,
  Play,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import { ALL_ROUTE_IDS, ROUTE_SPECS } from '../data/gameData';
import { RouteId, TimeOfDay, WeatherMode } from '../types/game';

interface RouteSelectModalProps {
  selectedRoute: RouteId;
  completedRoutes: RouteId[];
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  onSelectRoute: (routeId: RouteId) => void;
  onChangeTime: (t: TimeOfDay) => void;
  onChangeWeather: (w: WeatherMode) => void;
  onClose: () => void;
  onStartDrive: () => void;
}

export const RouteSelectModal: React.FC<RouteSelectModalProps> = ({
  selectedRoute,
  completedRoutes,
  timeOfDay,
  weather,
  onSelectRoute,
  onChangeTime,
  onChangeWeather,
  onClose,
  onStartDrive,
}) => {
  return (
    <div className="fixed inset-0 z-20 bg-slate-950/82 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl bg-slate-950 border border-white/15 rounded-2xl p-4 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                Karnataka Route Selection
              </h2>
              <p className="text-[11px] text-slate-400">
                6 Intercity & City Routes + Open-World Free Roam on connected roads
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 rounded-lg bg-slate-900 border border-white/12 text-slate-200 hover:bg-slate-800 flex items-center gap-1.5 text-xs font-medium shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>

        {/* Route Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {ALL_ROUTE_IDS.map((id) => {
            const route = ROUTE_SPECS[id];
            const active = selectedRoute === id;
            const done = completedRoutes.includes(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectRoute(id)}
                className={`text-left p-3 rounded-xl border transition-colors flex flex-col justify-between ${
                  active
                    ? 'bg-amber-500/15 border-amber-400 text-white'
                    : 'bg-slate-900/90 border-white/10 text-slate-200 hover:bg-slate-800/90'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="text-amber-400">{route.highwayCode}</span>
                    {done ? (
                      <span className="flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Done
                      </span>
                    ) : (
                      <span className="tabular-nums text-slate-300">
                        {route.isLoop ? 'Endless' : `${route.distanceKm} km · ₹${route.baseReward}`}
                      </span>
                    )}
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1 leading-snug">
                    {route.name}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{route.description}</p>
                </div>

                <div className="text-[11px] text-slate-300 mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between">
                  <span>{route.stops.filter((s) => s.type !== 'fuel').length} Stops</span>
                  <span>{route.stops.filter((s) => s.type === 'fuel').length} Diesel Bunk</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Time & Weather Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pt-2 border-t border-white/10">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1 bg-slate-900 p-1 rounded-xl border border-white/10 text-xs">
              {(
                [
                  ['sunrise', 'Sunrise', Sunrise],
                  ['morning', 'Morning', Sun],
                  ['afternoon', 'Afternoon', Sun],
                  ['evening', 'Evening', Sunset],
                  ['sunset', 'Sunset', Sunset],
                  ['night', 'Night', Moon],
                ] as const
              ).map(([tVal, label, Icon]) => (
                <button
                  key={tVal}
                  type="button"
                  onClick={() => onChangeTime(tVal)}
                  className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-medium whitespace-nowrap ${
                    timeOfDay === tVal ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-slate-900 p-1 rounded-xl border border-white/10 text-xs">
              {(
                [
                  ['sunny', 'Sunny', Sun],
                  ['cloudy', 'Cloudy', Cloud],
                  ['light_rain', 'Light Rain', CloudDrizzle],
                  ['heavy_rain', 'Heavy Rain', CloudRain],
                  ['thunderstorm', 'Storm', CloudLightning],
                  ['morning_fog', 'AM Fog', CloudFog],
                  ['mountain_fog', 'Ghat Fog', CloudFog],
                ] as const
              ).map(([wVal, label, Icon]) => (
                <button
                  key={wVal}
                  type="button"
                  onClick={() => onChangeWeather(wVal)}
                  className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-medium whitespace-nowrap ${
                    weather === wVal ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onStartDrive}
            className="h-11 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Route</span>
          </button>
        </div>
      </div>
    </div>
  );
};
