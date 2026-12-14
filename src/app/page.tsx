'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  GitCompareArrows,
  Heart,
  MapPin,
  Plus,
  Radio,
  ShieldAlert,
  Timer,
  Trophy,
  Watch,
  X,
} from 'lucide-react';
import { useConnectGrc } from '@/components/ConnectGrcProvider';
import { ShoeGradeBadge, StaffRoleBadge } from '@/components/GradeBadges';
import {
  formatDeltaMs,
  formatMsToRaceTime,
  formatPace,
  formatRelativeTime,
  formatSecToDuration,
  SPORT_META,
  WATCH_META,
} from '@/lib/format';
import { RACE_DISTANCE_TARGET, sortLeaderboard } from '@/lib/race/geo';
import { createWeeklyRace } from '@/lib/client-api';
import type { RaceCategory, SportType } from '@/lib/types';

export default function BoardPage() {
  const { db, loading, currentUser, refresh } = useConnectGrc();
  const [raceCategory, setRaceCategory] = useState<RaceCategory>('5K');
  const [timeBasis, setTimeBasis] = useState<'net' | 'gun'>('net');
  const [sportFilter, setSportFilter] = useState<'all' | SportType>('all');
  const [showNewRaceModal, setShowNewRaceModal] = useState(false);

  const [newRaceTitle, setNewRaceTitle] = useState(
    `${currentUser?.clubName?.split(' ')[0] || 'GRC'} 주간 5K / 10K 대회`,
  );
  const [newRaceLocation, setNewRaceLocation] = useState('구미 낙동강 체육공원 출발선');

  const activeRace = db?.races[0];

  const sortedEntries = useMemo(() => {
    if (!db || !activeRace) return [];
    const filtered = db.raceEntries.filter(
      (e) => e.raceId === activeRace.id && e.category === raceCategory,
    );
    return sortLeaderboard(filtered, timeBasis);
  }, [db, activeRace, raceCategory, timeBasis]);

  const crewDistanceBoard = useMemo(() => {
    if (!db) return [];
    return db.users
      .map((u) => {
        const userWorkouts = db.workouts.filter(
          (w) => w.userId === u.id && (sportFilter === 'all' || w.sportType === sportFilter),
        );
        const totalKm = userWorkouts.reduce((sum, w) => sum + w.distanceKm, 0);
        const totalMin = Math.round(userWorkouts.reduce((sum, w) => sum + w.durationSec, 0) / 60);
        return {
          user: u,
          totalKm: Number(totalKm.toFixed(1)),
          totalMin,
          count: userWorkouts.length,
        };
      })
      .filter((row) => row.count > 0 || db.users.length <= 2)
      .sort((a, b) => b.totalKm - a.totalKm || b.totalMin - a.totalMin);
  }, [db, sportFilter]);

  const recentWorkouts = useMemo(() => {
    if (!db) return [];
    return db.workouts
      .filter((w) => sportFilter === 'all' || w.sportType === sportFilter)
      .slice(0, 10);
  }, [db, sportFilter]);

  async function handleCreateRace(e: React.FormEvent) {
    e.preventDefault();
    if (!newRaceTitle.trim() || !currentUser) return;
    createWeeklyRace({
      title: newRaceTitle.trim(),
      locationName: newRaceLocation.trim(),
      startMode: 'hybrid',
      createdBy: currentUser.id,
    });
    await refresh();
    setShowNewRaceModal(false);
  }

  if (loading || !db) {
    return (
      <div className="space-y-4 p-4">
        <div className="h-36 animate-pulse rounded-3xl bg-slate-200" />
        <div className="h-44 animate-pulse rounded-3xl bg-slate-200" />
      </div>
    );
  }

  const targetKm = RACE_DISTANCE_TARGET[raceCategory].targetKm;
  const leaderTimeMs = sortedEntries.find((e) => e.status === 'finished')?.[
    timeBasis === 'gun' ? 'gunElapsedMs' : 'netElapsedMs'
  ];

  return (
    <div className="space-y-5 px-4 py-4 md:grid md:grid-cols-12 md:items-start md:gap-5 md:space-y-0 md:px-0">
      {/* LEFT COLUMN (Fold8 Unfolded: 7 cols) — Race Hero + Virtual Track & Leaderboard */}
      <div className="space-y-5 md:col-span-7">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0B1020] p-5 text-white shadow-xl">
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#FF4D2E]/25 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-10 left-4 h-28 w-28 rounded-full bg-[#10B981]/20 blur-2xl" />

          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF4D2E]/20 px-2.5 py-1 text-[10px] font-black text-[#FF7A63]">
                <Radio className="h-3 w-3 animate-pulse" />
                무칩(Chip-less) 실시간 대회 현황판
              </span>
              <button
                type="button"
                onClick={() => setShowNewRaceModal(true)}
                className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/20"
              >
                <Plus className="h-3 w-3" />새 대회 열기
              </button>
            </div>

            <h1 className="mt-2.5 text-lg font-black tracking-tight">
              {activeRace?.title || `${currentUser?.clubName || 'GRC'} 주간 5K / 10K 대회`}
            </h1>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#CCFF00]" />
                {activeRace?.locationName || '대회 방을 열거나 바로 Start 측정 가능'}
              </span>
              {activeRace && (
                <>
                  <span>·</span>
                  <span>{activeRace.raceDate}</span>
                </>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2.5">
              <Link
                href="/race"
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#CCFF00] px-4 py-3 text-xs font-black text-[#0B1020] shadow-lg transition active:scale-[0.98]"
              >
                <Timer className="h-4 w-4 stroke-[2.5]" />
                <span>대회 START / 기록 측정하기</span>
              </Link>
              <Link
                href="/workouts"
                className="flex items-center justify-center gap-1 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 text-xs font-bold text-white hover:bg-white/15"
              >
                <Watch className="h-4 w-4 text-[#CCFF00]" />
                <span>워치연동</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Live Virtual Track Board & Leaderboard */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-slate-900">
                🏁 {raceCategory} 라이브 가상 트랙 & 순위
              </h2>
              <p className="text-[11px] text-slate-500">
                실제 참가자 Start/End 기록만 집계됩니다
              </p>
            </div>

            <div className="flex rounded-xl bg-slate-100 p-0.5 text-xs font-extrabold">
              {(['5K', '10K'] as RaceCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setRaceCategory(cat)}
                  className={`rounded-lg px-3 py-1 transition ${
                    raceCategory === cat
                      ? 'bg-white text-[#FF4D2E] shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-cyan-50 to-orange-50 p-3.5">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold text-slate-500">
              <span>START (0km)</span>
              <span>{(targetKm / 2).toFixed(1)}km 반환</span>
              <span className="text-[#FF4D2E]">FINISH ({targetKm}km)</span>
            </div>

            <div className="relative flex h-12 items-center">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90">
                <div className="h-full w-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-[#FF4D2E] opacity-35" />
              </div>

              {sortedEntries.map((entry, idx) => {
                const user = db.users.find((u) => u.id === entry.userId);
                if (!user) return null;
                const pct = Math.min(
                  100,
                  Math.max(4, (entry.measuredDistanceKm / targetKm) * 100),
                );
                const offsetY = idx % 2 === 0 ? '-translate-y-2.5' : 'translate-y-2.5';
                return (
                  <div
                    key={entry.id}
                    style={{ left: `calc(${pct}% - 14px)` }}
                    className={`absolute top-1/2 -mt-3.5 transition-all duration-500 ${offsetY}`}
                    title={`${user.name}: ${entry.measuredDistanceKm.toFixed(2)}km`}
                  >
                    <div
                      className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[10px] font-black text-white shadow-md"
                      style={{ backgroundColor: user.avatarColor }}
                    >
                      {user.avatarInitials}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500">
              참가자 {sortedEntries.length}명 · 완주{' '}
              {sortedEntries.filter((e) => e.status === 'finished').length}명
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setTimeBasis('net')}
                className={`rounded-md px-2 py-0.5 ${
                  timeBasis === 'net' ? 'bg-slate-900 text-white' : 'text-slate-500'
                }`}
              >
                Net Time
              </button>
              <button
                type="button"
                onClick={() => setTimeBasis('gun')}
                className={`rounded-md px-2 py-0.5 ${
                  timeBasis === 'gun' ? 'bg-slate-900 text-white' : 'text-slate-500'
                }`}
              >
                Gun Time
              </button>
            </div>
          </div>

          <div className="mt-2.5 space-y-2">
            {sortedEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center">
                <p className="text-xs font-extrabold text-slate-600">
                  아직 {raceCategory} 대회 기록이 없습니다.
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  대회측정 탭에서 출발선 START → 결승선 END로 첫 기록을 등록해 보세요!
                </p>
                <Link
                  href="/race"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-black text-[#CCFF00]"
                >
                  <Timer className="h-3.5 w-3.5" />
                  지금 대회 측정 시작
                </Link>
              </div>
            ) : (
              sortedEntries.map((entry, idx) => {
                const user = db.users.find((u) => u.id === entry.userId);
                if (!user) return null;
                const isOfficial = entry.status === 'finished';
                const displayMs =
                  timeBasis === 'gun'
                    ? entry.gunElapsedMs ?? entry.netElapsedMs
                    : entry.netElapsedMs;
                const gapSec =
                  isOfficial && leaderTimeMs && displayMs && displayMs > leaderTimeMs
                    ? Math.round((displayMs - leaderTimeMs) / 1000)
                    : 0;
                const delta = isOfficial
                  ? formatDeltaMs(entry.netElapsedMs, entry.previousBestMs)
                  : null;
                const wm = WATCH_META[user.watchBrand];

                return (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 transition ${
                      entry.userId === currentUser?.id
                        ? 'border-[#FF4D2E]/40 bg-orange-50/50'
                        : 'border-slate-100 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="w-6 text-center font-black">
                        {isOfficial ? (
                          idx === 0 ? (
                            <span className="text-base">🥇</span>
                          ) : idx === 1 ? (
                            <span className="text-base">🥈</span>
                          ) : idx === 2 ? (
                            <span className="text-base">🥉</span>
                          ) : (
                            <span className="text-xs text-slate-500">{idx + 1}</span>
                          )
                        ) : entry.status === 'running' ? (
                          <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500" />
                        ) : (
                          <ShieldAlert className="mx-auto h-4 w-4 text-amber-500" />
                        )}
                      </div>

                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white shadow-sm"
                        style={{ backgroundColor: user.avatarColor }}
                      >
                        {user.avatarInitials}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="truncate text-sm font-extrabold text-slate-900">
                            {user.name}
                          </span>
                          <StaffRoleBadge role={user.staffRole} compact />
                          <ShoeGradeBadge grade={user.shoeGrade} compact />
                          {entry.isPb && (
                            <span className="rounded bg-amber-100 px-1 py-0 text-[9px] font-black text-amber-800">
                              PB
                            </span>
                          )}
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                          <span
                            className={`rounded border px-1.5 py-0 font-semibold ${wm.badgeClass}`}
                          >
                            {wm.label.split(' ')[0]}
                          </span>
                          {entry.currentHr && (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-rose-600">
                              <Heart className="h-2.5 w-2.5" />
                              {entry.currentHr}
                            </span>
                          )}
                          {entry.currentCadence && (
                            <span className="font-semibold text-cyan-700">
                              {entry.currentCadence}spm
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {isOfficial ? (
                        <>
                          <div className="tabular-nums text-sm font-black text-slate-900">
                            {formatMsToRaceTime(displayMs, false)}
                          </div>
                          <div className="flex items-center justify-end gap-1 text-[10px]">
                            <span className="font-bold text-slate-500">
                              {formatPace(entry.currentPaceSec)}/km
                            </span>
                            {gapSec > 0 && (
                              <span className="font-bold text-slate-400">
                                +{formatSecToDuration(gapSec)}
                              </span>
                            )}
                            {delta && (
                              <span
                                className={`font-extrabold ${
                                  delta.improved ? 'text-emerald-600' : 'text-rose-500'
                                }`}
                              >
                                {delta.text}
                              </span>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="tabular-nums text-sm font-black text-emerald-700">
                            {entry.measuredDistanceKm.toFixed(2)} km
                          </div>
                          <div className="text-[10px] font-bold text-slate-400">
                            {formatPace(entry.currentPaceSec)}/km
                          </div>
                        </>
                      )}

                      {entry.workoutId && (
                        <Link
                          href={`/compare?w1=${entry.workoutId}`}
                          className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-extrabold text-[#FF4D2E] hover:underline"
                        >
                          지표 비교 <ArrowRight className="h-2.5 w-2.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN (Fold8 Unfolded: 5 cols) — Crew Overall Board + Recent Real Workouts */}
      <div className="space-y-4 md:col-span-5">
        <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-slate-900">🔥 크루 전체 운동 현황판</h2>
              <p className="text-[11px] text-slate-500">
                달리기 · 트레일러닝 · 걷기 · 웨이트 실제 누적 기록
              </p>
            </div>
            <Trophy className="h-5 w-5 text-amber-500" />
          </div>

          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSportFilter('all')}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                sportFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              전체
            </button>
            {(['running', 'trail', 'walking', 'weight'] as SportType[]).map((sport) => {
              const meta = SPORT_META[sport];
              const active = sportFilter === sport;
              return (
                <button
                  key={sport}
                  type="button"
                  onClick={() => setSportFilter(sport)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-extrabold transition ${
                    active
                      ? 'border-transparent text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                  style={active ? { backgroundColor: meta.color } : undefined}
                >
                  {meta.emoji} {meta.shortLabel}
                </button>
              );
            })}
          </div>

          {recentWorkouts.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-200 p-5 text-center">
              <p className="text-xs font-extrabold text-slate-700">
                등록된 실제 운동 기록이 아직 없습니다
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                가민·삼성워치 Health Connect 동기화, .GPX 파일 불러오기, 또는 수동 등록으로 첫 기록을 추가해 보세요.
              </p>
              <Link
                href="/workouts"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#FF4D2E] px-4 py-2 text-xs font-black text-white"
              >
                <Watch className="h-3.5 w-3.5" />
                워치 연동 / 운동 등록하기
              </Link>
            </div>
          ) : (
            <>
              <div className="mt-3 space-y-2.5">
                {crewDistanceBoard.slice(0, 6).map((row, idx) => {
                  const maxVal = Math.max(1, crewDistanceBoard[0]?.totalKm || 1);
                  const pct =
                    sportFilter === 'weight'
                      ? Math.min(
                          100,
                          (row.totalMin / Math.max(1, crewDistanceBoard[0]?.totalMin || 1)) * 100,
                        )
                      : Math.min(100, (row.totalKm / maxVal) * 100);
                  return (
                    <div key={row.user.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="w-4 text-center font-black text-slate-400">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-800">{row.user.name}</span>
                          <StaffRoleBadge role={row.user.staffRole} compact />
                          <ShoeGradeBadge grade={row.user.shoeGrade} compact />
                        </div>
                        <div className="tabular-nums font-extrabold text-slate-900">
                          {sportFilter === 'weight' ? `${row.totalMin}분` : `${row.totalKm} km`}
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(6, pct)}%`,
                            backgroundColor: row.user.avatarColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-700">최근 실제 운동 기록</span>
                  <Link href="/compare" className="text-[11px] font-bold text-[#FF4D2E]">
                    지표 비교 →
                  </Link>
                </div>
                <div className="space-y-2">
                  {recentWorkouts.map((w) => {
                    const user = db.users.find((u) => u.id === w.userId);
                    const meta = SPORT_META[w.sportType];
                    return (
                      <Link
                        key={w.id}
                        href={`/compare?w1=${w.id}`}
                        className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 hover:bg-slate-100/70"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${meta.bgLight} ${meta.textLight}`}
                            >
                              {meta.emoji} {meta.shortLabel}
                            </span>
                            <span className="truncate text-xs font-extrabold text-slate-900">
                              {w.title}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
                            <span className="font-bold text-slate-700">{user?.name}</span>
                            <span>·</span>
                            <span>{formatRelativeTime(w.startedAt)}</span>
                            {w.deviceLabel && <span>· ⌚ {w.deviceLabel.split(' · ')[0]}</span>}
                          </div>
                        </div>
                        <div className="shrink-0 pl-2 text-right">
                          <div className="tabular-nums text-xs font-black text-slate-900">
                            {w.sportType === 'weight'
                              ? `${Math.round(w.durationSec / 60)}분`
                              : `${w.distanceKm.toFixed(2)} km`}
                          </div>
                          <div className="tabular-nums text-[10px] font-semibold text-slate-500">
                            {w.sportType === 'weight'
                              ? `${w.weightNotes?.totalSets ?? 12}세트`
                              : `${formatPace(w.avgPaceSec)}/km`}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>

        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>
              <strong>Health Connect</strong>로 가민·삼성워치 실제 기록(최근 30일)을 바로 불러올 수 있습니다.
            </span>
          </div>
          <Link href="/workouts" className="shrink-0 font-black text-emerald-700 underline">
            연동
          </Link>
        </div>
      </div>

      {showNewRaceModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
          <div className="w-full max-w-[430px] rounded-3xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">새 주간 5K/10K 대회 개설</h3>
              <button
                type="button"
                onClick={() => setShowNewRaceModal(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRace} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600">대회명</label>
                <input
                  type="text"
                  value={newRaceTitle}
                  onChange={(e) => setNewRaceTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#FF4D2E] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">출발선 장소</label>
                <input
                  type="text"
                  value={newRaceLocation}
                  onChange={(e) => setNewRaceLocation(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#FF4D2E] focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-2xl bg-[#FF4D2E] py-3 text-sm font-black text-white hover:bg-orange-600"
              >
                대회 방 열기 (5K / 10K 동시 지원)
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
