import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SteerControlStyle } from '../types/game';

interface TouchSteeringWheelProps {
  styleMode: SteerControlStyle;
  currentSteer: number; // -1..1
  onAnalogSteer: (value: number, active: boolean) => void;
  onButtonSteer: (left: boolean, right: boolean) => void;
}

export const TouchSteeringWheel: React.FC<TouchSteeringWheelProps> = ({
  styleMode,
  currentSteer,
  onAnalogSteer,
  onButtonSteer,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const startAngleRef = useRef<number>(0);
  const [visualAngleDeg, setVisualAngleDeg] = useState(0);
  const [dragging, setDragging] = useState(false);

  const [leftHeld, setLeftHeld] = useState(false);
  const [rightHeld, setRightHeld] = useState(false);

  const getPointerAngle = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx);
  };

  const updateButtons = (l: boolean, r: boolean) => {
    setLeftHeld(l);
    setRightHeld(r);
    onButtonSteer(l, r);
  };

  const displayDeg = dragging ? visualAngleDeg : currentSteer * 135;

  return (
    <div className="flex flex-col items-start gap-2 pointer-events-auto touch-none">
      {/* Interactive Rotary Steering Wheel */}
      <div
        ref={wheelRef}
        role="slider"
        aria-label="Bus Steering Wheel"
        aria-valuemin={-1}
        aria-valuemax={1}
        aria-valuenow={Number(currentSteer.toFixed(2))}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          activePointerRef.current = e.pointerId;
          startAngleRef.current = getPointerAngle(e.clientX, e.clientY);
          setDragging(true);
        }}
        onPointerMove={(e) => {
          if (activePointerRef.current !== e.pointerId) return;
          const angle = getPointerAngle(e.clientX, e.clientY);
          let delta = angle - startAngleRef.current;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;

          const el = wheelRef.current;
          let steerVal = delta / 1.35;
          if (el) {
            const rect = el.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const horiz = (e.clientX - cx) / (rect.width * 0.6);
            if (Math.abs(horiz) > Math.abs(steerVal) * 0.85) {
              steerVal = horiz;
            }
          }
          const clamped = Math.max(-1, Math.min(1, steerVal));
          setVisualAngleDeg(clamped * 135);
          onAnalogSteer(clamped, true);
        }}
        onPointerUp={(e) => {
          if (activePointerRef.current !== e.pointerId) return;
          activePointerRef.current = null;
          setDragging(false);
          setVisualAngleDeg(0);
          onAnalogSteer(0, false);
        }}
        onPointerCancel={() => {
          activePointerRef.current = null;
          setDragging(false);
          setVisualAngleDeg(0);
          onAnalogSteer(0, false);
        }}
        className={`relative rounded-full touch-none flex items-center justify-center cursor-grab active:cursor-grabbing ${
          styleMode === 'buttons'
            ? 'w-24 h-24 sm:w-28 sm:h-28'
            : 'w-28 h-28 sm:w-32 sm:h-32'
        }`}
      >
        <div
          className="w-full h-full rounded-full transition-transform duration-75"
          style={{ transform: `rotate(${displayDeg}deg)` }}
        >
          <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-lg">
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="rgba(15, 23, 42, 0.55)"
              stroke="#1e293b"
              strokeWidth="12"
            />
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke="#64748b"
              strokeWidth="2"
            />
            <rect x="57" y="4" width="6" height="12" rx="2" fill="#f59e0b" />
            <rect x="14" y="55" width="92" height="10" rx="4" fill="#334155" />
            <rect x="55" y="60" width="10" height="46" rx="4" fill="#334155" />
            <circle cx="60" cy="60" r="16" fill="#0f172a" stroke="#64748b" strokeWidth="2.5" />
            <circle cx="60" cy="60" r="6" fill="#dc2626" />
          </svg>
        </div>
      </div>

      {/* Left & Right Touch Steering Buttons */}
      <div className="flex items-center gap-2 touch-none">
        <button
          type="button"
          aria-label="Steer Left"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updateButtons(true, rightHeld);
          }}
          onPointerUp={() => updateButtons(false, rightHeld)}
          onPointerCancel={() => updateButtons(false, rightHeld)}
          className={`w-14 h-12 sm:w-16 sm:h-13 rounded-xl border flex items-center justify-center transition-transform active:scale-95 ${
            leftHeld
              ? 'bg-amber-500 text-slate-950 border-amber-300'
              : 'bg-slate-950/90 text-slate-100 border-white/15'
          }`}
        >
          <ChevronLeft className="w-7 h-7" />
        </button>
        <button
          type="button"
          aria-label="Steer Right"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updateButtons(leftHeld, true);
          }}
          onPointerUp={() => updateButtons(leftHeld, false)}
          onPointerCancel={() => updateButtons(leftHeld, false)}
          className={`w-14 h-12 sm:w-16 sm:h-13 rounded-xl border flex items-center justify-center transition-transform active:scale-95 ${
            rightHeld
              ? 'bg-amber-500 text-slate-950 border-amber-300'
              : 'bg-slate-950/90 text-slate-100 border-white/15'
          }`}
        >
          <ChevronRight className="w-7 h-7" />
        </button>
      </div>
    </div>
  );
};
