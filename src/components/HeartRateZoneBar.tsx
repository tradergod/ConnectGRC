'use client';

import React from 'react';
import { HR_ZONE_META } from '@/lib/format';

interface HeartRateZoneBarProps {
  zonesSec: [number, number, number, number, number];
  compact?: boolean;
}

export function HeartRateZoneBar({ zonesSec, compact = false }: HeartRateZoneBarProps) {
  const total = zonesSec.reduce((a, b) => a + b, 0);
  if (total <= 0) {
    return <p className="text-xs text-slate-400">심박존 데이터 없음</p>;
  }

  return (
    <div className="space-y-1.5">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
        {zonesSec.map((sec, idx) => {
          const pct = (sec / total) * 100;
          if (pct <= 0) return null;
          return (
            <div
              key={HR_ZONE_META[idx].zone}
              style={{ width: `${pct}%`, backgroundColor: HR_ZONE_META[idx].color }}
              title={`${HR_ZONE_META[idx].zone} ${HR_ZONE_META[idx].name}: ${Math.round(pct)}%`}
            />
          );
        })}
      </div>

      {!compact && (
        <div className="grid grid-cols-5 gap-1 text-center">
          {zonesSec.map((sec, idx) => {
            const pct = Math.round((sec / total) * 100);
            const meta = HR_ZONE_META[idx];
            return (
              <div key={meta.zone} className="rounded-lg bg-slate-50 px-1 py-1">
                <div className="flex items-center justify-center gap-1">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span className="text-[10px] font-extrabold text-slate-700">{meta.zone}</span>
                </div>
                <div className="tabular-nums text-[11px] font-bold text-slate-900">{pct}%</div>
                <div className="text-[9px] text-slate-400">{meta.name}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
