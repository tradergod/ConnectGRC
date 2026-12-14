'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Flag } from 'lucide-react';

interface HoldToFinishButtonProps {
  onConfirmFinish: () => void;
  holdMs?: number;
  targetReached?: boolean;
  disabled?: boolean;
}

/** Accidental-tap-proof hold-to-finish button for the finish line */
export function HoldToFinishButton({
  onConfirmFinish,
  holdMs = 1200,
  targetReached = false,
  disabled = false,
}: HoldToFinishButtonProps) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [shortTapHint, setShortTapHint] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const firedRef = useRef(false);

  const stopHold = () => {
    const wasHolding = holding;
    setHolding(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (wasHolding && !firedRef.current) {
      setProgress(0);
      setShortTapHint(true);
      setTimeout(() => setShortTapHint(false), 2200);
    }
  };

  const startHold = () => {
    if (disabled) return;
    firedRef.current = false;
    setShortTapHint(false);
    setHolding(true);
    startRef.current = performance.now();

    const tick = (now: number) => {
      const pct = Math.min(100, ((now - startRef.current) / holdMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        firedRef.current = true;
        setHolding(false);
        onConfirmFinish();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={disabled}
        onPointerDown={startHold}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        className={`relative w-full select-none overflow-hidden rounded-2xl border-2 px-5 py-4 text-center font-black tracking-wide transition active:scale-[0.99] disabled:opacity-50 ${
          targetReached
            ? 'border-[#CCFF00] bg-[#CCFF00]/15 text-[#CCFF00] shadow-[0_0_30px_rgba(204,255,0,0.28)]'
            : 'border-[#FF5722] bg-[#FF5722]/20 text-white shadow-[0_0_24px_rgba(255,87,34,0.25)]'
        }`}
      >
        <div
          className={`pointer-events-none absolute inset-y-0 left-0 transition-none ${
            targetReached ? 'bg-[#CCFF00]/35' : 'bg-[#FF5722]/55'
          }`}
          style={{ width: `${progress}%` }}
        />
        <div className="relative z-10 flex items-center justify-center gap-2 text-base">
          <Flag className="h-5 w-5" />
          <span>
            {holding
              ? `결승선 종료 확정중... ${Math.round(progress)}%`
              : targetReached
                ? '목표 도달! 1.2초 길게 눌러 FINISH (END)'
                : '결승선 통과 시 1.2초 길게 눌러 END'}
          </span>
        </div>
      </button>
      {shortTapHint && (
        <p className="text-center text-[11px] font-bold text-amber-300">
          👆 실수 방지를 위해 종료 버튼은 1.2초 동안 꾹 누르고 계셔야 완료됩니다.
        </p>
      )}
    </div>
  );
}
