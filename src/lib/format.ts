import type { ShoeGrade, SportType, StaffRole, WatchBrand } from './types';

export function formatMsToRaceTime(ms?: number, showTenths = true): string {
  if (ms === undefined || ms === null || Number.isNaN(ms) || ms < 0) return '--:--';
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  const base = hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
  return showTenths ? `${base}.${tenths}` : base;
}

export function formatSecToDuration(sec: number): string {
  if (!sec || sec < 0) return '00:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatPace(paceSec?: number): string {
  if (!paceSec || paceSec <= 0 || !Number.isFinite(paceSec)) return '-:--';
  const m = Math.floor(paceSec / 60);
  const s = Math.round(paceSec % 60);
  if (s === 60) return `${m + 1}:00`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatDeltaMs(currentMs?: number, prevMs?: number): { text: string; improved: boolean } | null {
  if (!currentMs || !prevMs) return null;
  const diffSec = Math.round((currentMs - prevMs) / 1000);
  const absSec = Math.abs(diffSec);
  const m = Math.floor(absSec / 60);
  const s = absSec % 60;
  const formatted = `${m}:${String(s).padStart(2, '0')}`;
  if (diffSec < 0) return { text: `▲ -${formatted}`, improved: true };
  if (diffSec > 0) return { text: `▼ +${formatted}`, improved: false };
  return { text: '±0:00', improved: true };
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return '방금 전';
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}일 전`;
  return iso.slice(0, 10);
}

export const SPORT_META: Record<
  SportType,
  { label: string; shortLabel: string; color: string; bgLight: string; textLight: string; emoji: string }
> = {
  running: {
    label: '달리기',
    shortLabel: '달리기',
    color: '#FF4D2E',
    bgLight: 'bg-orange-50 border-orange-200',
    textLight: 'text-orange-700',
    emoji: '🏃',
  },
  trail: {
    label: '트레일러닝',
    shortLabel: '트레일',
    color: '#10B981',
    bgLight: 'bg-emerald-50 border-emerald-200',
    textLight: 'text-emerald-700',
    emoji: '⛰️',
  },
  walking: {
    label: '걷기',
    shortLabel: '걷기',
    color: '#06B6D4',
    bgLight: 'bg-cyan-50 border-cyan-200',
    textLight: 'text-cyan-700',
    emoji: '🚶',
  },
  weight: {
    label: '웨이트',
    shortLabel: '웨이트',
    color: '#8B5CF6',
    bgLight: 'bg-violet-50 border-violet-200',
    textLight: 'text-violet-700',
    emoji: '🏋️',
  },
};

export const WATCH_META: Record<
  WatchBrand,
  { label: string; companionApp: string; androidPackage: string; badgeClass: string; defaultModel: string }
> = {
  garmin: {
    label: 'Garmin (가민)',
    companionApp: 'Garmin Connect',
    androidPackage: 'com.garmin.android.apps.connectmobile',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    defaultModel: 'Forerunner 265',
  },
  samsung: {
    label: '삼성 갤럭시워치',
    companionApp: 'Samsung Health',
    androidPackage: 'com.sec.android.app.shealth',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    defaultModel: 'Galaxy Watch 7',
  },
  apple: {
    label: 'Apple Watch',
    companionApp: 'Apple 건강 / Strava',
    androidPackage: 'com.strava',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
    defaultModel: 'Apple Watch Ultra 2',
  },
  coros_polar: {
    label: 'Coros / Polar / Suunto',
    companionApp: 'COROS / Polar Flow',
    androidPackage: 'com.yf.smart.coros',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
    defaultModel: 'COROS PACE 3',
  },
  xiaomi_amazfit: {
    label: '샤오미 / 어메이즈핏',
    companionApp: 'Zepp / Mi Fitness',
    androidPackage: 'com.huami.watch.hmwatchmanager',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
    defaultModel: 'Amazfit Cheetah',
  },
  none: {
    label: '휴대폰 GPS',
    companionApp: 'ConnectGRC GPS',
    androidPackage: '',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    defaultModel: 'Android GPS',
  },
};

export const SHOE_GRADE_ORDER: ShoeGrade[] = [
  'straw_sandal',
  'sneakers',
  'jogging_shoe',
  'racing_shoe',
];

export const SHOE_GRADE_META: Record<
  ShoeGrade,
  { label: string; emoji: string; desc: string; badgeClass: string; level: number }
> = {
  straw_sandal: {
    label: '짚신',
    emoji: '🩴',
    desc: '신규 가입 러너 (크루 인증 대기)',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    level: 1,
  },
  sneakers: {
    label: '운동화',
    emoji: '👟',
    desc: '크루 정회원 인증 완료',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    level: 2,
  },
  jogging_shoe: {
    label: '조깅화',
    emoji: '🏃',
    desc: '정기 5K/10K 완주 중급 러너',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    level: 3,
  },
  racing_shoe: {
    label: '레이싱화',
    emoji: '⚡',
    desc: '크루 엘리트 · 기록 인증 러너',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    level: 4,
  },
};

export const STAFF_ROLE_META: Record<
  StaffRole,
  { label: string; emoji: string; badgeClass: string; canApproveGrades: boolean; canAssignManagers: boolean }
> = {
  president: {
    label: '회장',
    emoji: '👑',
    badgeClass: 'bg-slate-900 text-[#CCFF00] border-slate-700',
    canApproveGrades: true,
    canAssignManagers: true,
  },
  manager: {
    label: '매니저',
    emoji: '🛡️',
    badgeClass: 'bg-indigo-900 text-white border-indigo-700',
    canApproveGrades: true,
    canAssignManagers: false,
  },
  member: {
    label: '회원',
    emoji: '',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    canApproveGrades: false,
    canAssignManagers: false,
  },
};

export const HR_ZONE_META = [
  { zone: 'Z1', name: '회복', range: '<60%', color: '#94A3B8' },
  { zone: 'Z2', name: '유산소', range: '60-70%', color: '#38BDF8' },
  { zone: 'Z3', name: '템포', range: '70-80%', color: '#10B981' },
  { zone: 'Z4', name: '역치', range: '80-90%', color: '#F59E0B' },
  { zone: 'Z5', name: '최대', range: '90%+', color: '#EF4444' },
] as const;

export function getHrZoneIndex(hr: number, maxHr = 190): number {
  const ratio = hr / Math.max(maxHr, 120);
  if (ratio < 0.6) return 0;
  if (ratio < 0.7) return 1;
  if (ratio < 0.8) return 2;
  if (ratio < 0.9) return 3;
  return 4;
}
