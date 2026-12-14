'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bluetooth,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Heart,
  ImagePlus,
  Info,
  Mountain,
  RefreshCw,
  Sparkles,
  Watch,
  Zap,
} from 'lucide-react';
import { useConnectGrc } from '@/components/ConnectGrcProvider';
import { HeartRateZoneBar } from '@/components/HeartRateZoneBar';
import { RouteMapSvg } from '@/components/RouteMapSvg';
import { formatPace, formatSecToDuration, SPORT_META, WATCH_META } from '@/lib/format';
import { addWorkoutRecord, updateUserWatchProfile } from '@/lib/client-api';
import { compressImageFile } from '@/lib/image-utils';
import {
  detectWatchCompanionApps,
  launchWatchCompanionApp,
  openHealthConnectHub,
  syncRealHealthConnectWorkouts,
  type HealthConnectSyncResponse,
  type WatchAppEnvironment,
} from '@/lib/native/bridge';
import { connectBleHeartRate, isWebBluetoothSupported } from '@/lib/wearable/ble-heart-rate';
import {
  parseGpxContent,
  parseTcxContent,
  type ParsedWearableResult,
} from '@/lib/wearable/parsers';
import type { SportType, WatchBrand } from '@/lib/types';

const MUSCLE_GROUPS = ['하체', '코어', '둔근', '등', '가슴', '어깨', '전신'];
const WATCH_BRANDS: WatchBrand[] = [
  'garmin',
  'samsung',
  'apple',
  'coros_polar',
  'xiaomi_amazfit',
  'none',
];

export default function WorkoutsPage() {
  const router = useRouter();
  const { currentUser, refresh } = useConnectGrc();
  const [mode, setMode] = useState<'watch' | 'manual'>('watch');

  const [env, setEnv] = useState<WatchAppEnvironment | null>(null);
  const [syncingWatch, setSyncingWatch] = useState(false);
  const [syncResult, setSyncResult] = useState<HealthConnectSyncResponse | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [bleStatus, setBleStatus] = useState<string | null>(null);
  const [liveBleHr, setLiveBleHr] = useState<number | null>(null);
  const [parsedWatch, setParsedWatch] = useState<ParsedWearableResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  // Manual 4-Sport Form State
  const [sportType, setSportType] = useState<SportType>('running');
  const [title, setTitle] = useState('');
  const [distanceKm, setDistanceKm] = useState('5.0');
  const [durationMin, setDurationMin] = useState('25');
  const [avgHr, setAvgHr] = useState('');
  const [avgCadence, setAvgCadence] = useState('');
  const [elevationGainM, setElevationGainM] = useState('');
  const [selectedMuscles, setSelectedMuscles] = useState<string[]>(['하체', '코어']);
  const [totalSets, setTotalSets] = useState('12');
  const [weightSummary, setWeightSummary] = useState('');
  const [shareToFeed, setShareToFeed] = useState(true);
  const [caption, setCaption] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();

  useEffect(() => {
    detectWatchCompanionApps().then(setEnv);
  }, []);

  const userWatchBrand = currentUser?.watchBrand || 'garmin';
  const watchMeta = WATCH_META[userWatchBrand];

  async function handleChangeWatchBrand(brand: WatchBrand) {
    if (!currentUser) return;
    updateUserWatchProfile({
      userId: currentUser.id,
      watchBrand: brand,
      watchModel: WATCH_META[brand].defaultModel,
    });
    await refresh();
  }

  /** REAL Android Health Connect sync (last 30 days). Never injects fake/mock workouts! */
  async function handleSyncRealWatchData() {
    if (!currentUser) return;
    setSyncingWatch(true);
    setParseError(null);
    setSyncResult(null);

    try {
      const res = await syncRealHealthConnectWorkouts(30);
      setSyncResult(res);

      if (res.status === 'synced' && res.workouts.length > 0) {
        for (const w of res.workouts) {
          addWorkoutRecord({
            id: w.id,
            userId: currentUser.id,
            sportType: w.sportType,
            title: w.title,
            source: 'health_connect',
            deviceLabel: w.sourceApp || `${currentUser.watchModel || watchMeta.defaultModel} · Health Connect`,
            startedAt: w.startedAt,
            durationSec: w.durationSec,
            distanceKm: w.distanceKm,
            avgHr: w.avgHr,
            maxHr: w.maxHr,
            avgCadence: w.avgCadence,
            calories: w.calories,
            steps: w.steps,
            shareToFeed: false,
          });
        }
        updateUserWatchProfile({
          userId: currentUser.id,
          watchBrand: userWatchBrand,
          watchModel: currentUser.watchModel || watchMeta.defaultModel,
          watchConnected: true,
        });
        await refresh();
      }
    } finally {
      setSyncingWatch(false);
    }
  }

  async function handleDirectBleWatch() {
    setBleStatus(null);
    if (!isWebBluetoothSupported()) {
      setBleStatus(
        '현재 환경에서는 브라우저 Web Bluetooth를 사용할 수 없습니다. 안드로이드 Chrome 또는 워치 Health Connect / GPX 연동을 이용해 주세요.',
      );
      return;
    }
    try {
      const session = await connectBleHeartRate(
        (bpm) => setLiveBleHr(bpm),
        () => setBleStatus('BLE 워치 연결이 종료되었습니다.'),
      );
      setBleStatus(`실시간 연결됨: ${session.deviceName}`);
    } catch (err) {
      setBleStatus(err instanceof Error ? err.message : '워치 BLE 연결이 취소되었습니다.');
    }
  }

  async function handleWatchFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    setParseError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.toLowerCase().split('.').pop();
    try {
      const text = await file.text();
      if (ext === 'gpx') {
        setParsedWatch(parseGpxContent(text, currentUser?.maxHr ?? 190));
      } else if (ext === 'tcx') {
        setParsedWatch(parseTcxContent(text, currentUser?.maxHr ?? 190));
      } else {
        setParseError(
          'Garmin Connect / 삼성헬스 / Strava에서 내보낸 .GPX 또는 .TCX 파일을 선택해 주세요.',
        );
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : '워치 파일 파싱 중 오류가 발생했습니다.');
    }
  }

  async function handleSaveWatchImport() {
    if (!parsedWatch || !currentUser) return;
    const saved = addWorkoutRecord({
      userId: currentUser.id,
      sportType: parsedWatch.sportType,
      title: parsedWatch.title,
      source: parsedWatch.source,
      deviceLabel: parsedWatch.detectedDevice || currentUser.watchModel,
      startedAt: parsedWatch.startedAt,
      durationSec: parsedWatch.durationSec,
      distanceKm: parsedWatch.distanceKm,
      avgHr: parsedWatch.avgHr,
      maxHr: parsedWatch.maxHr,
      avgCadence: parsedWatch.avgCadence,
      elevationGainM: parsedWatch.elevationGainM,
      calories: parsedWatch.calories,
      hrZonesSec: parsedWatch.hrZonesSec,
      splits: parsedWatch.splits,
      routePoints: parsedWatch.routePoints,
      shareToFeed: true,
      caption: `${parsedWatch.title} (${parsedWatch.detectedDevice || watchMeta.companionApp}) 기록 등록!`,
    });
    await refresh();
    router.push(`/compare?w1=${saved.id}`);
  }

  function toggleMuscle(m: string) {
    setSelectedMuscles((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
    );
  }

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoDataUrl(compressed);
    } catch {
      setActionNotice('사진을 불러오지 못했습니다. 다른 사진을 선택해 주세요.');
    }
  }

  async function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return;
    const defaultTitle = `${SPORT_META[sportType].label} (${
      sportType === 'weight' ? `${durationMin}분` : `${distanceKm}km`
    })`;
    addWorkoutRecord({
      userId: currentUser.id,
      sportType,
      title: title.trim() || defaultTitle,
      source: 'manual',
      deviceLabel: '수동 등록',
      durationSec: Math.max(1, Number(durationMin) || 30) * 60,
      distanceKm: sportType === 'weight' ? 0 : Number(distanceKm) || 0,
      avgHr: Number(avgHr) || undefined,
      avgCadence: sportType === 'weight' ? undefined : Number(avgCadence) || undefined,
      elevationGainM: sportType === 'trail' ? Number(elevationGainM) || 0 : 0,
      weightNotes:
        sportType === 'weight'
          ? {
              muscleGroups: selectedMuscles,
              totalSets: Number(totalSets) || 12,
              summary: weightSummary.trim(),
            }
          : undefined,
      shareToFeed,
      caption: caption.trim() || `${title.trim() || defaultTitle} 완료! 💪`,
      photoUrl: photoDataUrl,
    });
    await refresh();
    router.push(shareToFeed ? '/feed' : '/');
  }

  return (
    <div className="space-y-4 px-4 py-4 md:px-0">
      <div>
        <h1 className="text-lg font-black text-slate-900">⌚ 스마트워치 실제 연동 & 운동 등록</h1>
        <p className="text-xs text-slate-500">
          가상 데이터 없이 실제 Android Health Connect · BLE · GPX/TCX 파일 또는 수동 입력 데이터만 저장합니다.
        </p>
      </div>

      {/* Mode Switcher on mobile (on Fold8 unfolded, show side-by-side or switch smoothly) */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-200/70 p-1 md:max-w-md">
        <button
          type="button"
          onClick={() => setMode('watch')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
            mode === 'watch' ? 'bg-slate-900 text-[#CCFF00] shadow-sm' : 'text-slate-600'
          }`}
        >
          <Watch className="h-3.5 w-3.5" />
          스마트워치 실제 연동
        </button>
        <button
          type="button"
          onClick={() => setMode('manual')}
          className={`rounded-xl py-2.5 text-xs font-extrabold transition ${
            mode === 'manual' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          4종목 수동 입력
        </button>
      </div>

      {mode === 'watch' ? (
        <div className="space-y-4 md:grid md:grid-cols-12 md:items-start md:gap-5 md:space-y-0">
          {/* Left Pane: Watch Sync Hub */}
          <div className="space-y-4 md:col-span-7">
            <section className="rounded-3xl bg-gradient-to-br from-[#0F172A] to-[#1E293B] p-4 text-white shadow-lg">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#CCFF00]/15 px-2 py-0.5 text-[10px] font-black text-[#CCFF00]">
                    <CheckCircle2 className="h-3 w-3" />
                    등록된 스마트워치
                  </span>
                  <h2 className="mt-1.5 text-base font-black">
                    {currentUser?.watchModel || watchMeta.defaultModel}
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    연동 경로: <strong>{watchMeta.companionApp} → Android Health Connect → ConnectGRC</strong>
                  </p>
                </div>
                <select
                  value={userWatchBrand}
                  onChange={(e) => handleChangeWatchBrand(e.target.value as WatchBrand)}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white"
                >
                  {WATCH_BRANDS.map((b) => (
                    <option key={b} value={b}>
                      {WATCH_META[b].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-bold ${
                    env?.healthConnectInstalled
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Health Connect {env?.healthConnectInstalled ? '설치됨 ✓' : '미감지'}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-bold ${
                    env?.garminInstalled
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Garmin Connect {env?.garminInstalled ? '설치됨 ✓' : '미설치'}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-bold ${
                    env?.samsungHealthInstalled
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Samsung Health {env?.samsungHealthInstalled ? '설치됨 ✓' : '미설치'}
                </span>
              </div>

              {/* REAL Android Health Connect Sync Trigger */}
              <button
                type="button"
                onClick={handleSyncRealWatchData}
                disabled={syncingWatch}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#CCFF00] py-3.5 text-xs font-black text-[#0B1020] shadow-md transition active:scale-[0.98] disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${syncingWatch ? 'animate-spin' : ''}`} />
                <span>
                  {syncingWatch
                    ? 'Android Health Connect에서 최근 30일 기록 읽는 중...'
                    : 'Health Connect 실제 운동 데이터 동기화 (최근 30일)'}
                </span>
              </button>

              {syncResult && (
                <div
                  className={`mt-3 rounded-2xl border p-3 text-xs leading-relaxed ${
                    syncResult.status === 'synced'
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                      : 'border-amber-400/40 bg-amber-500/15 text-amber-100'
                  }`}
                >
                  <div className="font-extrabold">
                    {syncResult.status === 'synced'
                      ? `✅ 실제 운동 ${syncResult.workouts.length}건을 가져왔습니다!`
                      : 'ℹ️ 동기화 안내'}
                  </div>
                  <p className="mt-1 text-[11px] opacity-90">{syncResult.message}</p>
                </div>
              )}

              <div className="mt-2.5 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await openHealthConnectHub();
                    setActionNotice(res.message);
                  }}
                  className="flex items-center justify-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-500/15 py-2.5 text-[11px] font-bold text-emerald-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Health Connect
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await launchWatchCompanionApp(userWatchBrand);
                    setActionNotice(res.message);
                  }}
                  className="flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/10 py-2.5 text-[11px] font-bold text-slate-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {watchMeta.companionApp.split(' ')[0]}
                </button>
                <button
                  type="button"
                  onClick={handleDirectBleWatch}
                  className="flex items-center justify-center gap-1 rounded-xl border border-sky-400/30 bg-sky-500/15 py-2.5 text-[11px] font-bold text-sky-200"
                >
                  <Bluetooth className="h-3.5 w-3.5" />
                  BLE 심박
                </button>
              </div>

              {actionNotice && (
                <div className="mt-2.5 rounded-xl border border-slate-700 bg-black/30 px-3 py-2 text-[11px] text-slate-200">
                  💬 {actionNotice}
                </div>
              )}

              {(bleStatus || liveBleHr) && (
                <div className="mt-2.5 flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-[11px] text-sky-200">
                  <span>{bleStatus || 'BLE 심박 수신 중'}</span>
                  {liveBleHr && (
                    <span className="tabular-nums font-black text-rose-400">❤️ {liveBleHr} bpm</span>
                  )}
                </div>
              )}
            </section>

            {/* Clear Technical Guide on Garmin / Samsung Sync Range */}
            <section className="rounded-3xl border border-sky-200 bg-sky-50/70 p-4 text-xs text-sky-950">
              <div className="flex items-center gap-1.5 font-black">
                <Info className="h-4 w-4 text-sky-600" />
                <span>가민 · 삼성워치 연동 방법 & 조회 기간 안내</span>
              </div>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[11px] leading-relaxed text-sky-900">
                <li>
                  <strong>1회 연동 설정:</strong> Garmin Connect(또는 삼성헬스) 앱의{' '}
                  <strong>설정 → 연결된 앱 → Health Connect</strong>를 켜두면 Connect 앱에 GRC를 별도 등록하지 않아도 Health Connect를 통해 데이터가 전달됩니다.
                </li>
                <li>
                  <strong>자동 조회 기간:</strong> Health Connect 기본 권한으로 <strong>최근 30일</strong>의 실제 운동(거리·시간·심박·칼로리)을 가져옵니다.
                </li>
                <li>
                  <strong>전체 기간·정밀 랩/케이던스:</strong> 30일 이전 기록이나 1km 상세 랩·케이던스·GPS 궤적은 아래{' '}
                  <strong>.GPX / .TCX 파일 가져오기</strong>로 기간 제한 없이 불러올 수 있습니다.
                </li>
              </ul>
            </section>
          </div>

          {/* Right Pane: Real GPX/TCX File Import + Parsed Preview */}
          <div className="space-y-4 md:col-span-5">
            <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                  <FileUp className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-900">
                    실제 워치 파일(.GPX / .TCX) 가져오기
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    기간 제한 없이 GPS 경로·심박존(Z1~Z5)·케이던스·1km 랩 100% 추출
                  </p>
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/50 py-4 text-xs font-extrabold text-sky-800 hover:border-sky-400">
                <Sparkles className="h-4 w-4" />
                <span>.GPX / .TCX 워치 파일 선택</span>
                <input
                  type="file"
                  accept=".gpx,.tcx,.xml"
                  onChange={handleWatchFileUpload}
                  className="hidden"
                />
              </label>

              {parseError && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                  ⚠️ {parseError}
                </p>
              )}
            </section>

            {parsedWatch && (
              <section className="space-y-3 rounded-3xl border border-emerald-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-sm font-black text-emerald-700">
                    <CheckCircle2 className="h-5 w-5" />
                    <span>워치 파일 파싱 완료!</span>
                  </div>
                  {parsedWatch.detectedDevice && (
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-800">
                      {parsedWatch.detectedDevice}
                    </span>
                  )}
                </div>

                <div className="text-xs font-extrabold text-slate-900">{parsedWatch.title}</div>
                <RouteMapSvg points={parsedWatch.routePoints} height={135} />

                <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
                  <div className="rounded-xl bg-slate-50 p-2">
                    <div className="text-[10px] text-slate-400">거리</div>
                    <div className="text-xs font-black text-slate-900">
                      {parsedWatch.distanceKm.toFixed(2)}km
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2">
                    <div className="text-[10px] text-slate-400">시간</div>
                    <div className="text-xs font-black text-slate-900">
                      {formatSecToDuration(parsedWatch.durationSec)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2">
                    <div className="text-[10px] text-slate-400">평균심박</div>
                    <div className="text-xs font-black text-rose-600">
                      {parsedWatch.avgHr ?? '-'} bpm
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2">
                    <div className="text-[10px] text-slate-400">케이던스</div>
                    <div className="text-xs font-black text-cyan-700">
                      {parsedWatch.avgCadence ?? '-'} spm
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-[11px] font-bold text-slate-500">
                    추출된 심박존 (Z1~Z5) · 평균 페이스 {formatPace(parsedWatch.avgPaceSec)}/km
                  </div>
                  <HeartRateZoneBar zonesSec={parsedWatch.hrZonesSec} />
                </div>

                <button
                  type="button"
                  onClick={handleSaveWatchImport}
                  className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-black text-white shadow-md hover:bg-emerald-700"
                >
                  내 기록으로 저장하고 지표 비교 보기 →
                </button>
              </section>
            )}
          </div>
        </div>
      ) : (
        /* MANUAL 4-SPORT REGISTRATION */
        <form
          onSubmit={handleSaveManual}
          className="space-y-4 md:grid md:grid-cols-12 md:items-start md:gap-5 md:space-y-0"
        >
          <div className="space-y-4 md:col-span-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-2.5 text-xs font-extrabold text-slate-700">
                1. 운동 종목 선택 (4종)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['running', 'trail', 'walking', 'weight'] as SportType[]).map((s) => {
                  const meta = SPORT_META[s];
                  const active = sportType === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSportType(s)}
                      className={`flex items-center gap-2 rounded-2xl border-2 px-3 py-3 text-left transition ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="text-xl">{meta.emoji}</span>
                      <div>
                        <div className="text-xs font-black">{meta.label}</div>
                        <div className={`text-[10px] ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                          {s === 'running'
                            ? '5K/10K·로드'
                            : s === 'trail'
                              ? '고도·산악러닝'
                              : s === 'walking'
                                ? '리커버리·산책'
                                : '근력·보강운동'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800">
                  📸 크루 인스타 피드에 바로 공유하기
                </span>
                <input
                  type="checkbox"
                  checked={shareToFeed}
                  onChange={(e) => setShareToFeed(e.target.checked)}
                  className="h-4 w-4 accent-[#FF4D2E]"
                />
              </label>

              {shareToFeed && (
                <div className="space-y-2.5 pt-1">
                  <textarea
                    rows={2}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="오늘 운동 소감을 한 줄 적어보세요..."
                    className="w-full rounded-xl border border-slate-200 p-2.5 text-xs"
                  />
                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-2.5 text-xs font-bold text-slate-600">
                    <ImagePlus className="h-4 w-4 text-[#FF4D2E]" />
                    <span>{photoDataUrl ? '인증 사진 선택됨 (변경)' : '인증 사진 추가 (선택)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoPick}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </section>
          </div>

          <div className="space-y-4 md:col-span-6">
            <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-extrabold text-slate-700">2. 실제 운동 기록 입력</div>

              <div>
                <label className="text-[11px] font-bold text-slate-500">운동 제목</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 구미 낙동강 5K 러닝"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#FF4D2E] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {sportType !== 'weight' && (
                  <div>
                    <label className="text-[11px] font-bold text-slate-500">거리 (km)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.1"
                      value={distanceKm}
                      onChange={(e) => setDistanceKm(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-black tabular-nums"
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-bold text-slate-500">운동 시간 (분)</label>
                  <input
                    type="number"
                    min="1"
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-black tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                    <Heart className="h-3 w-3 text-rose-500" /> 평균 심박 (bpm, 선택)
                  </label>
                  <input
                    type="number"
                    min="60"
                    max="220"
                    value={avgHr}
                    onChange={(e) => setAvgHr(e.target.value)}
                    placeholder="워치 측정값"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </div>

                {sportType !== 'weight' ? (
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                      <Zap className="h-3 w-3 text-cyan-600" /> 케이던스 (spm, 선택)
                    </label>
                    <input
                      type="number"
                      min="80"
                      max="220"
                      value={avgCadence}
                      onChange={(e) => setAvgCadence(e.target.value)}
                      placeholder="예: 176"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold tabular-nums"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="text-[11px] font-bold text-slate-500">총 세트 수</label>
                    <input
                      type="number"
                      min="1"
                      value={totalSets}
                      onChange={(e) => setTotalSets(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold tabular-nums"
                    />
                  </div>
                )}
              </div>

              {sportType === 'trail' && (
                <div>
                  <label className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <Mountain className="h-3.5 w-3.5" /> 획득 고도 (m)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={elevationGainM}
                    onChange={(e) => setElevationGainM(e.target.value)}
                    placeholder="예: 210"
                    className="mt-1 w-full rounded-xl border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </div>
              )}

              {sportType === 'weight' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-slate-500">운동 부위</label>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {MUSCLE_GROUPS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => toggleMuscle(m)}
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            selectedMuscles.includes(m)
                              ? 'bg-violet-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          #{m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-500">루틴 메모</label>
                    <textarea
                      rows={2}
                      value={weightSummary}
                      onChange={(e) => setWeightSummary(e.target.value)}
                      placeholder="예: 스쿼트 4세트, 런지 4세트, 플랭크 3세트"
                      className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs"
                    />
                  </div>
                </div>
              )}
            </section>

            <button
              type="submit"
              className="w-full rounded-2xl bg-[#FF4D2E] py-3.5 text-sm font-black text-white shadow-lg hover:bg-orange-600"
            >
              {SPORT_META[sportType].emoji} 수동 운동 기록 등록 완료
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
