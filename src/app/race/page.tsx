'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Bluetooth,
  CheckCircle2,
  Compass,
  Flag,
  Heart,
  Play,
  Radio,
  ShieldAlert,
  Sparkles,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import { useConnectGrc } from '@/components/ConnectGrcProvider';
import { HoldToFinishButton } from '@/components/race/HoldToFinishButton';
import { RouteMapSvg } from '@/components/RouteMapSvg';
import {
  formatMsToRaceTime,
  formatPace,
  getHrZoneIndex,
  HR_ZONE_META,
} from '@/lib/format';
import {
  computeSplitsFromRoute,
  haversineKm,
  isValidGpsStep,
  RACE_DISTANCE_TARGET,
  sortLeaderboard,
} from '@/lib/race/geo';
import { raceAction } from '@/lib/client-api';
import { connectBleHeartRate, isWebBluetoothSupported } from '@/lib/wearable/ble-heart-rate';
import type { RaceCategory, RaceEntry, RoutePoint, Workout } from '@/lib/types';

export default function RacePage() {
  const { db, demoMode, currentUser, refresh, setDarkRaceMode } = useConnectGrc();

  useEffect(() => {
    setDarkRaceMode(true);
    return () => setDarkRaceMode(false);
  }, [setDarkRaceMode]);

  const activeRace = db?.races[0];
  const raceId = activeRace?.id || `race_${new Date().toISOString().slice(0, 10)}`;

  const [category, setCategory] = useState<RaceCategory>('5K');
  // Real users default to real phone GPS; demo mode defaults to simulator
  const [useSimulator, setUseSimulator] = useState(demoMode);
  const [countdown, setCountdown] = useState<number | null>(null);

  const [isRunning, setIsRunning] = useState(false);
  const [startEpochMs, setStartEpochMs] = useState<number>(0);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [distanceKm, setDistanceKm] = useState<number>(0);
  const [currentPaceSec, setCurrentPaceSec] = useState<number>(0);
  const [currentHr, setCurrentHr] = useState<number | undefined>(undefined);
  const [currentCadence, setCurrentCadence] = useState<number | undefined>(undefined);
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([]);
  const [gpsStatus, setGpsStatus] = useState<'ready' | 'tracking' | 'simulating' | 'error'>('ready');
  const [bleDeviceName, setBleDeviceName] = useState<string | null>(null);
  const [bleError, setBleError] = useState<string | null>(null);
  const [finishResult, setFinishResult] = useState<{ entry: RaceEntry; workout: Workout } | null>(
    null,
  );
  const [finishing, setFinishing] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const simTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const clockTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const bleDisconnectRef = useRef<(() => void) | null>(null);

  const latestRef = useRef<{ distanceKm: number; paceSec: number; hr?: number; cadence?: number }>({
    distanceKm: 0,
    paceSec: 0,
  });
  latestRef.current = { distanceKm, paceSec: currentPaceSec, hr: currentHr, cadence: currentCadence };

  const targetInfo = RACE_DISTANCE_TARGET[category];
  const progressPct = Math.min(100, (distanceKm / targetInfo.targetKm) * 100);
  const targetReached = distanceKm >= targetInfo.minValidKm;

  const splits = useMemo(() => computeSplitsFromRoute(routePoints), [routePoints]);

  const liveRank = useMemo(() => {
    if (!db || !activeRace) return { rank: 1, total: 1 };
    const peers = db.raceEntries.filter(
      (e) => e.raceId === activeRace.id && e.category === category,
    );
    const sorted = sortLeaderboard(peers, 'net');
    const aheadCount = sorted.filter(
      (e) =>
        e.userId !== currentUser?.id &&
        (e.status === 'finished' || e.measuredDistanceKm > distanceKm),
    ).length;
    return { rank: aheadCount + 1, total: Math.max(peers.length, aheadCount + 1) };
  }, [db, activeRace, category, currentUser?.id, distanceKm]);

  const myExistingEntry = useMemo(
    () =>
      db?.raceEntries.find((e) => e.raceId === activeRace?.id && e.userId === currentUser?.id),
    [db, activeRace?.id, currentUser?.id],
  );

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (simTimerRef.current) clearInterval(simTimerRef.current);
      if (clockTimerRef.current) clearInterval(clockTimerRef.current);
      if (syncTimerRef.current) clearInterval(syncTimerRef.current);
      wakeLockRef.current?.release().catch(() => {});
      bleDisconnectRef.current?.();
    };
  }, []);

  async function requestWakeLock() {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const nav = navigator as any;
      if (nav.wakeLock) wakeLockRef.current = await nav.wakeLock.request('screen');
    } catch {
      // ignore
    }
  }

  async function handleConnectBle() {
    setBleError(null);
    if (!isWebBluetoothSupported()) {
      setBleError('이 환경에서는 BLE 직접 연결을 지원하지 않습니다. 완주 후 Health Connect 또는 GPX로 심박을 합산하세요.');
      return;
    }
    try {
      const session = await connectBleHeartRate(
        (bpm) => setCurrentHr(bpm),
        () => setBleDeviceName(null),
      );
      bleDisconnectRef.current = session.disconnect;
      setBleDeviceName(session.deviceName);
    } catch (err) {
      setBleError(err instanceof Error ? err.message : 'BLE 심박 연결이 취소되었습니다.');
    }
  }

  async function handleCheckin() {
    if (!currentUser) return;
    raceAction(raceId, { action: 'checkin', userId: currentUser.id, category });
    await refresh();
  }

  async function triggerGunCountdownAndStart(isAdminGun: boolean) {
    if (!currentUser) return;
    setFinishResult(null);

    if (isAdminGun) {
      for (const n of [3, 2, 1]) {
        setCountdown(n);
        await new Promise((r) => setTimeout(r, 650));
      }
      setCountdown(0);
      raceAction(raceId, { action: 'gun_start' });
      await new Promise((r) => setTimeout(r, 350));
      setCountdown(null);
    }

    await startLocalTracking();
  }

  async function startLocalTracking() {
    if (!currentUser) return;

    raceAction(raceId, { action: 'start_individual', userId: currentUser.id, category });
    await refresh();
    await requestWakeLock();

    const now = Date.now();
    setStartEpochMs(now);
    setElapsedMs(0);
    setDistanceKm(0);
    setCurrentPaceSec(0);
    setRoutePoints([]);
    setIsRunning(true);

    clockTimerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - now);
    }, 100);

    syncTimerRef.current = setInterval(() => {
      raceAction(raceId, {
        action: 'progress',
        userId: currentUser.id,
        distanceKm: latestRef.current.distanceKm,
        paceSec: latestRef.current.paceSec,
        hr: latestRef.current.hr,
        cadence: latestRef.current.cadence,
      });
    }, 3000);

    if (useSimulator) {
      setGpsStatus('simulating');
      let step = 0;
      const target = targetInfo.targetKm;
      const kmPerTick = target === 5 ? 0.21 : 0.35;
      setRoutePoints([{ lat: 36.1228, lng: 128.3618, ele: 42.5, hr: 146, cad: 176, ts: now }]);
      simTimerRef.current = setInterval(() => {
        step += 1;
        setDistanceKm((prev) => {
          const nextDist = Number((prev + kmPerTick).toFixed(3));
          const progress = Math.min(1, nextDist / target);
          const simPace = Math.round(272 + Math.sin(step * 0.4) * 14 - (progress > 0.8 ? 10 : 0));
          const simHr = Math.round(148 + progress * 26 + Math.sin(step * 0.7) * 3);
          const simCad = Math.round(175 + Math.sin(step * 0.5) * 4 + (progress > 0.8 ? 3 : 0));

          setCurrentPaceSec(simPace);
          setCurrentHr(simHr);
          setCurrentCadence(simCad);

          const outBack = progress <= 0.5 ? progress * 2 : (1 - progress) * 2;
          const pt: RoutePoint = {
            lat: Number((36.1228 + outBack * (target * 0.0038)).toFixed(6)),
            lng: Number(
              (
                128.3618 +
                outBack * (target * 0.0026) +
                Math.sin(progress * Math.PI) * 0.0016 * (progress <= 0.5 ? 1 : -1)
              ).toFixed(6),
            ),
            ele: Number((42 + Math.sin(progress * Math.PI * 3) * 4).toFixed(1)),
            hr: simHr,
            cad: simCad,
            ts: now + Math.round(nextDist * simPace * 1000),
          };
          setRoutePoints((pts) => [...pts, pt]);
          return nextDist;
        });
      }, 1000);
    } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
      setGpsStatus('tracking');
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const pt: RoutePoint = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            ele: pos.coords.altitude ?? undefined,
            hr: latestRef.current.hr,
            cad: latestRef.current.cadence,
            accuracy: pos.coords.accuracy,
            ts: pos.timestamp || Date.now(),
          };
          setRoutePoints((prev) => {
            const last = prev[prev.length - 1];
            if (!isValidGpsStep(last, pt)) return prev;
            const inc = last ? haversineKm(last, pt) : 0;
            setDistanceKm((d) => {
              const nextD = Number((d + inc).toFixed(3));
              const sec = Math.max(1, (Date.now() - now) / 1000);
              if (nextD > 0.05) setCurrentPaceSec(Math.round(sec / nextD));
              return nextD;
            });
            return [...prev, pt];
          });
        },
        () => setGpsStatus('error'),
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 },
      );
    } else {
      setGpsStatus('error');
    }
  }

  async function handleConfirmFinish() {
    if (!currentUser || finishing) return;
    setFinishing(true);

    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (simTimerRef.current) clearInterval(simTimerRef.current);
    if (clockTimerRef.current) clearInterval(clockTimerRef.current);
    if (syncTimerRef.current) clearInterval(syncTimerRef.current);
    wakeLockRef.current?.release().catch(() => {});

    const finalMs =
      useSimulator && distanceKm > 0.1
        ? Math.round(distanceKm * (currentPaceSec || 278) * 1000)
        : Math.max(1000, Date.now() - startEpochMs);

    try {
      const res = raceAction(raceId, {
        action: 'finish_entry',
        userId: currentUser.id,
        category,
        measuredDistanceKm: distanceKm,
        netElapsedMs: finalMs,
        avgHr: currentHr,
        maxHr: currentHr ? currentHr + 10 : undefined,
        avgCadence: currentCadence,
        routePoints,
        splits,
      });
      if (res.entry && res.workout) {
        setFinishResult({ entry: res.entry, workout: res.workout });
        setIsRunning(false);
        await refresh();
      }
    } finally {
      setFinishing(false);
    }
  }

  const hrZone = currentHr
    ? HR_ZONE_META[getHrZoneIndex(currentHr, currentUser?.maxHr ?? 190)]
    : null;

  return (
    <div className="min-h-[calc(100vh-120px)] px-4 pb-6 pt-4 text-white md:px-0">
      {countdown !== null && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B1020]/95 backdrop-blur-md">
          <p className="text-xs font-extrabold uppercase tracking-[0.3em] text-[#CCFF00]">
            GRC GUN TIME SYNC
          </p>
          <div className="mt-4 text-8xl font-black text-[#CCFF00] drop-shadow-[0_0_40px_rgba(204,255,0,0.6)]">
            {countdown === 0 ? 'GO!' : countdown}
          </div>
          <p className="mt-4 text-sm text-slate-300">전 참가자 동시 기록 측정을 시작합니다</p>
        </div>
      )}

      {/* Race Header */}
      <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-[#131B33] to-[#0E1529] p-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#CCFF00]/15 px-2 py-0.5 text-[10px] font-black text-[#CCFF00]">
                <Radio className="h-3 w-3 animate-pulse" />
                CHIP-LESS RACE MODE
              </span>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                동시+개별 출발
              </span>
            </div>
            <h1 className="mt-1.5 text-base font-black tracking-tight text-white">
              {activeRace?.title || `${currentUser?.clubName || 'GRC'} 주간 5K / 10K 대회`}
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              {activeRace?.locationName || '구미 낙동강 체육공원 출발선'} ·{' '}
              {activeRace?.raceDate || new Date().toISOString().slice(0, 10)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-right">
            <div className="text-[10px] font-bold text-slate-400">참가 종목</div>
            <div className="text-sm font-black text-[#CCFF00]">{category}</div>
          </div>
        </div>
      </div>

      {finishResult && (
        <div className="mt-4 rounded-3xl border border-[#CCFF00]/40 bg-gradient-to-b from-[#17253B] to-[#0F172A] p-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {finishResult.entry.status === 'finished' ? (
                <CheckCircle2 className="h-6 w-6 text-[#CCFF00]" />
              ) : (
                <ShieldAlert className="h-6 w-6 text-amber-400" />
              )}
              <h2 className="text-lg font-black">
                {finishResult.entry.status === 'finished'
                  ? '완주 기록이 순위판에 반영되었습니다!'
                  : '기록 저장됨 (거리 검증 필요)'}
              </h2>
            </div>
            {finishResult.entry.isPb && (
              <span className="rounded-full bg-[#CCFF00] px-2.5 py-0.5 text-xs font-black text-[#0B1020]">
                NEW PB!
              </span>
            )}
          </div>

          {finishResult.entry.reviewReason && (
            <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              ⚠️ {finishResult.entry.reviewReason}
            </p>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400">공식 기록(Net)</div>
              <div className="tabular-nums mt-0.5 text-lg font-black text-[#CCFF00]">
                {formatMsToRaceTime(finishResult.entry.netElapsedMs)}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400">측정 거리</div>
              <div className="tabular-nums mt-0.5 text-lg font-black text-white">
                {finishResult.entry.measuredDistanceKm.toFixed(2)} km
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400">평균 페이스</div>
              <div className="tabular-nums mt-0.5 text-lg font-black text-orange-400">
                {formatPace(finishResult.workout.avgPaceSec)}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Link
              href="/"
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#CCFF00] py-3 text-xs font-black text-[#0B1020]"
            >
              <Trophy className="h-4 w-4" />
              실시간 순위판 확인
            </Link>
            <Link
              href={`/compare?w1=${finishResult.workout.id}`}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-800 py-3 text-xs font-bold text-white"
            >
              <Activity className="h-4 w-4 text-[#CCFF00]" />
              지표 분석 보기
            </Link>
          </div>
        </div>
      )}

      {!isRunning ? (
        <div className="mt-4 space-y-4 md:grid md:grid-cols-12 md:items-start md:gap-5 md:space-y-0">
          <div className="space-y-4 md:col-span-6">
            <div className="rounded-3xl border border-slate-800 bg-[#11182E] p-4">
              <div className="mb-2.5 text-xs font-bold text-slate-400">
                1. 참가 종목 선택 (무칩 기록)
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(['5K', '10K'] as RaceCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-2xl border-2 p-3.5 text-left transition ${
                      category === cat
                        ? 'border-[#CCFF00] bg-[#CCFF00]/10 text-white'
                        : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xl font-black">{cat}</span>
                      {category === cat && (
                        <span className="rounded-full bg-[#CCFF00] px-2 py-0.5 text-[10px] font-black text-[#0B1020]">
                          선택됨
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {cat === '5K' ? '인정 기준 ≥ 4.80 km' : '인정 기준 ≥ 9.65 km'}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => triggerGunCountdownAndStart(false)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#CCFF00] to-lime-400 py-4 text-base font-black text-[#0B1020] shadow-[0_0_30px_rgba(204,255,0,0.3)] transition active:scale-[0.98]"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>출발선 START ({category} 기록 측정 시작)</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleCheckin}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-900 py-3 text-xs font-bold text-slate-200 hover:bg-slate-800"
                >
                  <Flag className="h-4 w-4 text-emerald-400" />
                  {myExistingEntry?.status === 'checked_in' ? '체크인 완료 ✓' : '출발선 체크인'}
                </button>

                <button
                  type="button"
                  onClick={() => triggerGunCountdownAndStart(true)}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-orange-500/40 bg-orange-500/15 py-3 text-xs font-extrabold text-orange-300 hover:bg-orange-500/25"
                >
                  <Zap className="h-4 w-4" />
                  전원 동시 출발 (Gun)
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-3xl border border-slate-800 bg-[#11182E] p-4 md:col-span-6">
            <div className="text-xs font-bold text-slate-400">2. 워치 심박수 & GPS 측정 모드</div>

            <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                  <Bluetooth className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">
                    {bleDeviceName || '가민 · 삼성워치 BLE 심박 연결'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    워치 &ldquo;심박수 전송&rdquo; 켜면 실시간 BPM 수신
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleConnectBle}
                className="rounded-xl bg-sky-500/20 px-3 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-sky-500/30"
              >
                {bleDeviceName ? '연결됨' : '연결'}
              </button>
            </div>
            {bleError && <p className="text-[11px] text-amber-300">{bleError}</p>}

            <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#CCFF00]/15 text-[#CCFF00]">
                  <Compass className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">
                    {useSimulator ? '실내 테스트 GPS 시뮬레이터' : '실제 휴대폰 GPS 측정 (기본)'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {useSimulator
                      ? '실내 테스트용 가상 주행 (야외 대회 시 실제 GPS로 전환)'
                      : '실제 위치 GPS로 거리·페이스·경로 정밀 측정'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUseSimulator((v) => !v)}
                className={`rounded-xl px-3 py-1.5 text-[11px] font-black transition ${
                  useSimulator
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[#CCFF00] text-[#0B1020]'
                }`}
              >
                {useSimulator ? '시뮬레이터' : '실제 GPS'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* LIVE RACE TRACK DARK COCKPIT (2-column when unfolded on Fold8!) */
        <div className="mt-4 space-y-3.5 md:grid md:grid-cols-12 md:items-start md:gap-5 md:space-y-0">
          <div className="space-y-3.5 md:col-span-6">
            <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-[#111932] px-3.5 py-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="h-2 w-2 animate-ping rounded-full bg-[#CCFF00]" />
                <span className="text-slate-300">실시간 예상 순위</span>
                <span className="rounded-md bg-[#CCFF00]/15 px-2 py-0.5 font-black text-[#CCFF00]">
                  #{liveRank.rank} / {liveRank.total}명
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-400">
                {gpsStatus === 'simulating'
                  ? 'SIM GPS'
                  : gpsStatus === 'tracking'
                    ? 'GPS 수신중'
                    : 'GPS 확인'}
              </span>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-gradient-to-b from-[#131C36] to-[#0D1326] p-5 text-center shadow-2xl">
              <div className="flex items-center justify-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                <Timer className="h-3.5 w-3.5 text-[#CCFF00]" />
                <span>{category} LIVE RACE CLOCK</span>
              </div>
              <div className="tabular-nums mt-1 text-6xl font-black tracking-tight text-white">
                {formatMsToRaceTime(
                  useSimulator && distanceKm > 0.05
                    ? Math.round(distanceKm * (currentPaceSec || 278) * 1000)
                    : elapsedMs,
                )}
              </div>

              <div className="mt-4">
                <div className="flex items-end justify-between text-xs">
                  <span className="tabular-nums text-2xl font-black text-[#CCFF00]">
                    {distanceKm.toFixed(2)}{' '}
                    <span className="text-xs font-bold text-slate-400">
                      / {targetInfo.targetKm.toFixed(2)} km
                    </span>
                  </span>
                  <span className="font-extrabold text-slate-300">{Math.round(progressPct)}%</span>
                </div>
                <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#CCFF00] to-[#FF5722] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {targetReached && (
                <div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-[#CCFF00]/15 px-3 py-1.5 text-xs font-extrabold text-[#CCFF00]">
                  <Sparkles className="h-4 w-4" />
                  목표 거리 완주! 결승선에서 END 버튼을 길게 누르세요
                </div>
              )}
            </div>

            {gpsStatus === 'error' && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
                ⚠️ GPS 위치 신호를 받지 못하고 있습니다. 휴대폰 위치 권한(정확한 위치)을 허용하거나 실외에서 측정해 주세요.
              </div>
            )}

            <HoldToFinishButton
              onConfirmFinish={handleConfirmFinish}
              targetReached={targetReached}
              disabled={finishing}
            />
          </div>

          <div className="space-y-3.5 md:col-span-6">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-slate-800 bg-[#111932] p-3 text-center">
                <div className="text-[10px] font-bold text-slate-400">현재 페이스</div>
                <div className="tabular-nums mt-1 text-xl font-black text-white">
                  {formatPace(currentPaceSec)}
                </div>
                <div className="text-[10px] text-slate-500">/km</div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#111932] p-3 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-400">
                  <Heart className="h-3 w-3 text-rose-500" /> 심박수
                </div>
                <div className="tabular-nums mt-1 text-xl font-black text-rose-400">
                  {currentHr ?? '--'}
                </div>
                {hrZone ? (
                  <span
                    className="inline-block rounded px-1.5 py-0.5 text-[9px] font-black text-slate-950"
                    style={{ backgroundColor: hrZone.color }}
                  >
                    {hrZone.zone} {hrZone.name}
                  </span>
                ) : (
                  <div className="text-[10px] text-slate-500">BLE 미연결</div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#111932] p-3 text-center">
                <div className="text-[10px] font-bold text-slate-400">케이던스</div>
                <div className="tabular-nums mt-1 text-xl font-black text-cyan-300">
                  {currentCadence ?? '--'}
                </div>
                <div className="text-[10px] text-slate-500">spm</div>
              </div>
            </div>

            <RouteMapSvg points={routePoints} dark height={160} />

            {splits.length > 0 && (
              <div className="rounded-2xl border border-slate-800 bg-[#111932] p-3">
                <div className="mb-2 text-[11px] font-bold text-slate-400">1km 자동 랩 스플릿</div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar">
                  {splits.map((s) => (
                    <div
                      key={s.km}
                      className="min-w-[76px] rounded-xl border border-slate-800 bg-slate-900/90 px-2.5 py-2 text-center"
                    >
                      <div className="text-[10px] font-bold text-slate-400">{s.km}km</div>
                      <div className="tabular-nums text-xs font-black text-[#CCFF00]">
                        {formatPace(s.paceSec)}
                      </div>
                      {s.avgHr && <div className="text-[10px] text-rose-400">{s.avgHr} bpm</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
