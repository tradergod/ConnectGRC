'use client';

import React from 'react';
import { SHOE_GRADE_META, STAFF_ROLE_META } from '@/lib/format';
import type { ShoeGrade, StaffRole } from '@/lib/types';

export function ShoeGradeBadge({ grade, compact = false }: { grade: ShoeGrade; compact?: boolean }) {
  const meta = SHOE_GRADE_META[grade] || SHOE_GRADE_META.straw_sandal;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full border font-extrabold ${meta.badgeClass} ${
        compact ? 'px-1.5 py-0 text-[9px]' : 'px-2 py-0.5 text-[10px]'
      }`}
    >
      <span>{meta.emoji}</span>
      <span>{meta.label}</span>
    </span>
  );
}

export function StaffRoleBadge({ role, compact = false }: { role: StaffRole; compact?: boolean }) {
  if (role === 'member') return null;
  const meta = STAFF_ROLE_META[role];
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full border font-black ${meta.badgeClass} ${
        compact ? 'px-1.5 py-0 text-[9px]' : 'px-2 py-0.5 text-[10px]'
      }`}
    >
      <span>{meta.emoji}</span>
      <span>{meta.label}</span>
    </span>
  );
}
