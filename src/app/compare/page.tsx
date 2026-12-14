'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  Heart,
  MessageSquarePlus,
  Send,
  Sparkles,
  Timer,
  TrendingUp,
  Watch,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useConnectGrc } from '@/components/ConnectGrcProvider';
import { ShoeGradeBadge, StaffRoleBadge } from '@/components/GradeBadges';
import { HeartRateZoneBar } from '@/components/HeartRateZoneBar';
import { RouteMapSvg } from '@/components/RouteMapSvg';
import {
  formatPace,
  formatRelativeTime,
  formatSecToDuration,
  SPORT_META,
  WATCH_META,
} from '@/lib/format';
import { generateCoachingInsights } from '@/lib/race/geo';
import { addCommentRecord } from '@/lib/client-api';

const METRIC_TAGS = [
  '#초반페이스',
  '#3km구간',
  '#후반스퍼트',
  '#심박Z4',
  '#심박Z5',
  '#케이던스',
  '#호흡/자세',
];

function CompareContent() {
  const { db, currentUser, refresh } = useConnectGrc();
  const searchParams = useSearchParams();
  const qW1 = searchParams.get('w1');
  const qW2 = searchParams.get('w2');

  const comparableWorkouts = useMemo(
    () => (db?.workouts ?? []).filter((w) => w.sportType !== 'weight'),
    [db],
  );

  const [primaryId, setPrimaryId] = useState<string>('');
  const [peerId, setPeerId] = useState<string>('');
  const [chartMetric, setChartMetric] = useState<'pace_hr' | 'cadence'>('pace_hr');

  const [selectedTag, setSelectedTag] = useState<string>('#케이던스');
  const [adviceBody, setAdviceBody] = useState('');

  useEffect(() => {
    if (comparableWorkouts.length === 0) return;
    if (!primaryId || !comparableWorkouts.some((w) => w.id === primaryId)) {
      const target =
        (qW1 && comparableWorkouts.find((w) => w.id === qW1)?.id) ||
        comparableWorkouts.find((w) => w.userId === currentUser?.id)?.id ||
        comparableWorkouts[0].id;
      setPrimaryId(target);
    }
    if (!peerId || !comparableWorkouts.some((w) => w.id === peerId)) {
      const fallbackPeer =
        (qW2 && comparableWorkouts.find((w) => w.id === qW2)?.id) ||
        comparableWorkouts.find((w) => w.id !== (qW1 || primaryId))?.id ||
        comparableWorkouts[0].id;
      setPeerId(fallbackPeer);
    }
  }, [comparableWorkouts, qW1, qW2, currentUser?.id, primaryId, peerId]);

  const primary = comparableWorkouts.find((w) => w.id === primaryId) ?? comparableWorkouts[0];
  const peer = comparableWorkouts.find((w) => w.id === peerId);

  const primaryUser = db?.users.find((u) => u.id === primary?.userId);
  const peerUser = db?.users.find((u) => u.id === peer?.userId);

  const splitChartData = useMemo(() => {
    if (!primary) return [];
    const maxKm = Math.max(primary.splits.length, peer?.splits.length ?? 0);
    const rows = [];
    for (let k = 1; k <= maxKm; k++) {
      const s1 = primary.splits.find((s) => s.km === k);
      const s2 = peer?.splits.find((s) => s.km === k);
      rows.push({
        km: `${k}km`,
        hrA: s1?.avgHr ?? null,
        hrB: s2?.avgHr ?? null,
        cadA: s1?.avgCadence ?? null,
        cadB: s2?.avgCadence ?? null,
      });
    }
    return rows;
  }, [primary, peer]);

  const insights = useMemo(() => {
    if (!primary) return [];
    return generateCoachingInsights(primary, peer && peer.id !== primary.id ? peer : undefined);
  }, [primary, peer]);

  const workoutComments = useMemo(() => {
    if (!db || !primary) return [];
    return db.comments.filter((c) => c.workoutId === primary.id);
  }, [db, primary]);

  async function handleSubmitAdvice(e: React.FormEvent) {
    e.preventDefault();
    if (!adviceBody.trim() || !primary || !currentUser) return;
    addCommentRecord({
      workoutId: primary.id,
      authorId: currentUser.id,
      commentType: 'advice',
      metricTag: selectedTag,
      body: adviceBody.trim(),
    });
    setAdviceBody('');
    await refresh();
  }

  if (!db) {
    return (
      <div className="p-4">
        <div className="h-48 animate-pulse rounded-3xl bg-slate-200" />
      </div>
    );
  }

  // Clean Empty State when real user has 0 workouts yet
  if (!primary || !primaryUser) {
    return (
      <div className="px-4 py-6 md:px-0">
        <div className="mx-auto max-w-lg rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <TrendingUp className="h-7 w-7" />
          </div>
          <h1 className="mt-3 text-base font-black text-slate-900">
            아직 비교할 실제 운동 기록이 없습니다
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            가상 데이터를 제거한 실제 계정 상태입니다. 스마트워치(Health Connect / GPX)를 연동하거나 무칩 대회 기록을 측정하면 심박·케이던스·구간 페이스 비교 차트가 표시됩니다.
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            <Link
              href="/workouts"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-black text-[#CCFF00]"
            >
              <Watch className="h-4 w-4" />
              워치 연동하기
            </Link>
            <Link
              href="/race"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF4D2E] px-4 py-2.5 text-xs font-black text-white"
            >
              <Timer className="h-4 w-4" />
              대회 측정하기
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 px-4 py-4 md:px-0">
      <div>
        <h1 className="text-lg font-black text-slate-900">📊 워치 지표 비교 & 러닝 코칭</h1>
        <p className="text-xs text-slate-500">
          실제 연동된 스마트워치·대회 기록의 심박수, 케이던스, 구간 페이스를 비교하고 조언을 남겨보세요.
        </p>
      </div>

      {/* Fold8 Unfolded 2-column grid */}
      <div className="space-y-4 md:grid md:grid-cols-12 md:items-start md:gap-5 md:space-y-0">
        {/* Left Pane: Runner Selection + Metrics + HR Zones */}
        <div className="space-y-4 md:col-span-5">
          <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold text-[#FF4D2E]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FF4D2E]" />
                  기준 기록 (A)
                </label>
                <select
                  value={primary.id}
                  onChange={(e) => setPrimaryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#FF4D2E] focus:outline-none"
                >
                  {comparableWorkouts.map((w) => {
                    const u = db.users.find((x) => x.id === w.userId);
                    return (
                      <option key={w.id} value={w.id}>
                        [{u?.name}] {w.title} · {w.distanceKm}km ({formatPace(w.avgPaceSec)}/km)
                      </option>
                    );
                  })}
                </select>
              </div>

              {comparableWorkouts.length >= 2 && (
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold text-sky-600">
                    <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                    비교 대상 기록 (B)
                  </label>
                  <select
                    value={peer?.id || ''}
                    onChange={(e) => setPeerId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                  >
                    {comparableWorkouts.map((w) => {
                      const u = db.users.find((x) => x.id === w.userId);
                      return (
                        <option key={w.id} value={w.id}>
                          [{u?.name}] {w.title} · {w.distanceKm}km ({formatPace(w.avgPaceSec)}/km)
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="rounded-2xl bg-slate-50 p-2.5">
                <div className="text-[10px] font-bold text-slate-400">평균 페이스</div>
                <div className="tabular-nums mt-1 text-sm font-black text-[#FF4D2E]">
                  {formatPace(primary.avgPaceSec)}
                </div>
                {peer && peer.id !== primary.id && (
                  <div className="tabular-nums text-[11px] font-bold text-sky-600">
                    vs {formatPace(peer.avgPaceSec)}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-slate-50 p-2.5">
                <div className="flex items-center justify-center gap-0.5 text-[10px] font-bold text-slate-400">
                  <Heart className="h-3 w-3 text-rose-500" /> 평균 심박
                </div>
                <div className="tabular-nums mt-1 text-sm font-black text-[#FF4D2E]">
                  {primary.avgHr ? `${primary.avgHr} bpm` : '-'}
                </div>
                {peer && peer.id !== primary.id && (
                  <div className="tabular-nums text-[11px] font-bold text-sky-600">
                    vs {peer.avgHr ? `${peer.avgHr} bpm` : '-'}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-slate-50 p-2.5">
                <div className="flex items-center justify-center gap-0.5 text-[10px] font-bold text-slate-400">
                  <Zap className="h-3 w-3 text-amber-500" /> 케이던스
                </div>
                <div className="tabular-nums mt-1 text-sm font-black text-[#FF4D2E]">
                  {primary.avgCadence ? `${primary.avgCadence} spm` : '-'}
                </div>
                {peer && peer.id !== primary.id && (
                  <div className="tabular-nums text-[11px] font-bold text-sky-600">
                    vs {peer.avgCadence ? `${peer.avgCadence} spm` : '-'}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1 font-bold">
                <Watch className="h-3.5 w-3.5 text-slate-400" />
                {primaryUser.name}
                <StaffRoleBadge role={primaryUser.staffRole} compact />
                <ShoeGradeBadge grade={primaryUser.shoeGrade} compact />
                <span>· {primary.deviceLabel || WATCH_META[primaryUser.watchBrand].label}</span>
              </span>
              <span className="rounded-md bg-white px-2 py-0.5 font-extrabold text-slate-700 shadow-xs">
                {SPORT_META[primary.sportType].emoji} {primary.distanceKm}km (
                {formatSecToDuration(primary.durationSec)})
              </span>
            </div>
          </section>

          <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-rose-500" />
              <h2 className="text-sm font-black text-slate-900">심박존(Z1~Z5) 분포</h2>
            </div>

            <div>
              <div className="mb-1 text-xs font-extrabold text-slate-700">
                A · {primaryUser.name} (최대심박 {primary.maxHr ?? primaryUser.maxHr} bpm)
              </div>
              <HeartRateZoneBar zonesSec={primary.hrZonesSec} />
            </div>

            {peer && peerUser && peer.id !== primary.id && (
              <div className="border-t border-slate-100 pt-3">
                <div className="mb-1 text-xs font-extrabold text-slate-700">
                  B · {peerUser.name} (최대심박 {peer.maxHr ?? peerUser.maxHr} bpm)
                </div>
                <HeartRateZoneBar zonesSec={peer.hrZonesSec} />
              </div>
            )}

            {primary.routePoints.length >= 2 && (
              <div className="pt-1">
                <RouteMapSvg points={primary.routePoints} height={115} />
              </div>
            )}
          </section>
        </div>

        {/* Right Pane: Split Charts + Automatic Insights + Coaching Comments */}
        <div className="space-y-4 md:col-span-7">
          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-[#FF4D2E]" />
                <h2 className="text-sm font-black text-slate-900">1km 구간별 오버레이 비교</h2>
              </div>
              <div className="flex rounded-lg bg-slate-100 p-0.5 text-[10px] font-extrabold">
                <button
                  type="button"
                  onClick={() => setChartMetric('pace_hr')}
                  className={`rounded-md px-2.5 py-1 ${
                    chartMetric === 'pace_hr' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  심박 & 페이스
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('cadence')}
                  className={`rounded-md px-2.5 py-1 ${
                    chartMetric === 'cadence' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  케이던스
                </button>
              </div>
            </div>

            {splitChartData.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                1km 구간 스플릿이 없는 기록입니다. (.GPX/.TCX 또는 GPS 대회 측정 기록에서 자동 생성됩니다)
              </p>
            ) : chartMetric === 'pace_hr' ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={splitChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="km" tick={{ fontSize: 11 }} />
                    <YAxis domain={['auto', 'auto']} width={52} tick={{ fontSize: 11 }} unit="bpm" />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line
                      type="monotone"
                      dataKey="hrA"
                      name={`${primaryUser.name} 심박(bpm)`}
                      stroke="#FF4D2E"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    {peerUser && peer?.id !== primary.id && (
                      <Line
                        type="monotone"
                        dataKey="hrB"
                        name={`${peerUser.name} 심박(bpm)`}
                        stroke="#0EA5E9"
                        strokeWidth={2.5}
                        strokeDasharray="5 3"
                        dot={{ r: 3 }}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={splitChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="km" tick={{ fontSize: 11 }} />
                    <YAxis domain={[140, 200]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="cadA"
                      name={`${primaryUser.name} (spm)`}
                      fill="#FF4D2E"
                      radius={[6, 6, 0, 0]}
                    />
                    {peerUser && peer?.id !== primary.id && (
                      <Bar
                        dataKey="cadB"
                        name={`${peerUser.name} (spm)`}
                        fill="#0EA5E9"
                        radius={[6, 6, 0, 0]}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {primary.splits.length > 0 && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400">
                      <th className="py-1.5 font-bold">구간</th>
                      <th className="py-1.5 font-bold text-[#FF4D2E]">{primaryUser.name} 페이스</th>
                      <th className="py-1.5 font-bold text-rose-500">심박</th>
                      <th className="py-1.5 font-bold text-cyan-600">케이던스</th>
                      {peerUser && peer?.id !== primary.id && (
                        <th className="py-1.5 font-bold text-sky-600">{peerUser.name}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 tabular-nums">
                    {primary.splits.map((s) => {
                      const sPeer = peer?.splits.find((x) => x.km === s.km);
                      return (
                        <tr key={s.km}>
                          <td className="py-1.5 font-extrabold text-slate-700">{s.km}km</td>
                          <td className="py-1.5 font-black text-slate-900">
                            {formatPace(s.paceSec)}
                          </td>
                          <td className="py-1.5 font-bold text-rose-600">{s.avgHr ?? '-'}</td>
                          <td className="py-1.5 font-bold text-cyan-700">{s.avgCadence ?? '-'}</td>
                          {peerUser && peer?.id !== primary.id && (
                            <td className="py-1.5 font-bold text-sky-700">
                              {sPeer ? `${formatPace(sPeer.paceSec)} (${sPeer.avgHr ?? '-'})` : '-'}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {insights.length > 0 && (
            <section className="space-y-2.5 rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-cyan-50/70 p-4">
              <div className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                <span>자동 지표 분석 리포트</span>
              </div>
              {insights.map((ins, i) => (
                <div key={i} className="rounded-2xl bg-white/90 p-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900">{ins.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        ins.level === 'positive'
                          ? 'bg-emerald-100 text-emerald-700'
                          : ins.level === 'caution'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {ins.metricTag}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{ins.detail}</p>
                </div>
              ))}
            </section>
          )}

          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5">
              <MessageSquarePlus className="h-4 w-4 text-[#FF4D2E]" />
              <h2 className="text-sm font-black text-slate-900">
                {primaryUser.name}님에게 지표 기반 조언 남기기
              </h2>
            </div>

            <div className="mt-3 space-y-2.5">
              {workoutComments.length === 0 ? (
                <p className="rounded-2xl bg-slate-50 p-3 text-center text-xs text-slate-400">
                  아직 지표 조언이 없습니다. 첫 러닝 코칭 팁을 남겨보세요!
                </p>
              ) : (
                workoutComments.map((c) => {
                  const author = db.users.find((u) => u.id === c.authorId);
                  return (
                    <div key={c.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold text-slate-900">
                            {author?.name || '크루원'}
                          </span>
                          {author && <StaffRoleBadge role={author.staffRole} compact />}
                          {c.metricTag && (
                            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-black text-[#FF4D2E]">
                              {c.metricTag}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {formatRelativeTime(c.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{c.body}</p>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSubmitAdvice} className="mt-3 border-t border-slate-100 pt-3">
              <div className="mb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                {METRIC_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold transition ${
                      selectedTag === tag
                        ? 'bg-[#FF4D2E] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={adviceBody}
                  onChange={(e) => setAdviceBody(e.target.value)}
                  placeholder={`${selectedTag} 관련 조언이나 응원을 적어보세요...`}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#FF4D2E] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!adviceBody.trim()}
                  className="flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  등록
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-slate-400">비교 데이터 로딩중...</div>}>
      <CompareContent />
    </Suspense>
  );
}
