'use client';

import React from 'react';
import type { RoutePoint } from '@/lib/types';

interface RouteMapSvgProps {
  points: RoutePoint[];
  dark?: boolean;
  height?: number;
  accentColor?: string;
  showBadges?: boolean;
}

/** Lightweight, offline-ready SVG GPS route visualizer with Start/Finish markers and elevation/pace feel */
export function RouteMapSvg({
  points,
  dark = false,
  height = 140,
  accentColor = '#FF4D2E',
  showBadges = true,
}: RouteMapSvgProps) {
  if (!points || points.length < 2) {
    return (
      <div
        style={{ height }}
        className={`flex items-center justify-center rounded-2xl border text-xs ${
          dark
            ? 'border-slate-800 bg-slate-900/70 text-slate-500'
            : 'border-slate-200 bg-slate-100 text-slate-400'
        }`}
      >
        GPS 경로 데이터 대기중
      </div>
    );
  }

  const width = 360;
  const pad = 22;

  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const spanLat = Math.max(0.0005, maxLat - minLat);
  const spanLng = Math.max(0.0005, maxLng - minLng);

  const coords = points.map((p) => {
    const x = pad + ((p.lng - minLng) / spanLng) * (width - pad * 2);
    const y = height - pad - ((p.lat - minLat) / spanLat) * (height - pad * 2);
    return { x, y };
  });

  const pathD = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');

  const start = coords[0];
  const end = coords[coords.length - 1];

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border ${
        dark
          ? 'border-slate-800 bg-[#0D1528]'
          : 'border-slate-200/80 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900'
      }`}
    >
      {/* Subtle topographic grid */}
      <svg viewBox={`0 0 ${width} ${height}`} className="block w-full" style={{ height }}>
        <defs>
          <pattern id="grcGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="rgba(148,163,184,0.12)"
              strokeWidth="0.8"
            />
          </pattern>
          <linearGradient id="routeGlow" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={dark ? '#CCFF00' : accentColor} />
            <stop offset="100%" stopColor={dark ? '#FF5722' : '#F59E0B'} />
          </linearGradient>
        </defs>
        <rect width={width} height={height} fill="url(#grcGrid)" />

        {/* Glow underlay */}
        <path
          d={pathD}
          fill="none"
          stroke={dark ? '#CCFF00' : accentColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.22"
        />
        {/* Crisp main polyline */}
        <path
          d={pathD}
          fill="none"
          stroke="url(#routeGlow)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Start dot */}
        <circle cx={start.x} cy={start.y} r="5.5" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" />
        {/* Finish / Current dot */}
        <circle
          cx={end.x}
          cy={end.y}
          r="6"
          fill={dark ? '#CCFF00' : '#FF4D2E'}
          stroke="#FFFFFF"
          strokeWidth="2"
        />
      </svg>

      {showBadges && (
        <div className="pointer-events-none absolute bottom-2 left-2.5 flex items-center gap-1.5">
          <span className="rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-bold text-slate-200 backdrop-blur">
            구미 GPS 트랙 · {points.length}pt
          </span>
        </div>
      )}
    </div>
  );
}
