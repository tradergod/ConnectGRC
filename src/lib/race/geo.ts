import type {
  CoachingInsight,
  RaceCategory,
  RaceEntry,
  RaceEntryStatus,
  RoutePoint,
  Workout,
  WorkoutSplit,
} from '../types';
import { getHrZoneIndex } from '../format';

const EARTH_RADIUS_KM = 6371.0088;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Haversine distance between two GPS coordinates in kilometers */
export function haversineKm(
  a: Pick<RoutePoint, 'lat' | 'lng'>,
  b: Pick<RoutePoint, 'lat' | 'lng'>,
): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Filters out GPS accuracy spikes and physically impossible jumps (> 11 m/s) */
export function isValidGpsStep(prev: RoutePoint | undefined, next: RoutePoint): boolean {
  if (next.accuracy !== undefined && next.accuracy > 35) return false;
  if (!prev) return true;
  const dtSec = (next.ts - prev.ts) / 1000;
  if (dtSec <= 0) return false;
  const distMeters = haversineKm(prev, next) * 1000;
  const speedMs = distMeters / dtSec;
  // Filter teleport spikes (> 11 m/s ~ 39.6 km/h) and micro-jitter (< 1.2m when stationary)
  if (speedMs > 11.0) return false;
  if (distMeters < 1.2 && dtSec < 3) return false;
  return true;
}

/** Total distance in km across route points */
export function calculateRouteDistanceKm(points: RoutePoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(points[i - 1], points[i]);
  }
  return Number(total.toFixed(3));
}

/** Compute elevation gain (positive climbing only, ignoring micro noise < 0.8m) */
export function calculateElevationGain(points: RoutePoint[]): number {
  let gain = 0;
  let prevEle: number | undefined;
  for (const pt of points) {
    if (pt.ele === undefined) continue;
    if (prevEle !== undefined) {
      const diff = pt.ele - prevEle;
      if (diff >= 0.8) {
        gain += diff;
        prevEle = pt.ele;
      } else if (diff <= -0.8) {
        prevEle = pt.ele;
      }
    } else {
      prevEle = pt.ele;
    }
  }
  return Math.round(gain * 10) / 10;
}

/** Compute 1km automatic splits from GPS route points */
export function computeSplitsFromRoute(points: RoutePoint[]): WorkoutSplit[] {
  if (points.length < 2) return [];
  const splits: WorkoutSplit[] = [];
  let accumKm = 0;
  let nextKmTarget = 1;
  let splitStartTs = points[0].ts;
  let splitStartEle = points[0].ele ?? 0;
  let hrSum = 0;
  let hrCount = 0;
  let cadSum = 0;
  let cadCount = 0;

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const segKm = haversineKm(prev, curr);
    accumKm += segKm;

    if (curr.hr) {
      hrSum += curr.hr;
      hrCount += 1;
    }
    if (curr.cad) {
      cadSum += curr.cad;
      cadCount += 1;
    }

    if (accumKm >= nextKmTarget) {
      const elapsedSec = Math.max(1, Math.round((curr.ts - splitStartTs) / 1000));
      splits.push({
        km: nextKmTarget,
        paceSec: elapsedSec,
        avgHr: hrCount > 0 ? Math.round(hrSum / hrCount) : undefined,
        avgCadence: cadCount > 0 ? Math.round(cadSum / cadCount) : undefined,
        eleDiffM:
          curr.ele !== undefined ? Math.round((curr.ele - splitStartEle) * 10) / 10 : undefined,
      });
      nextKmTarget += 1;
      splitStartTs = curr.ts;
      splitStartEle = curr.ele ?? splitStartEle;
      hrSum = 0;
      hrCount = 0;
      cadSum = 0;
      cadCount = 0;
    }
  }

  return splits;
}

/** Compute HR Zones (Z1..Z5 seconds) from route points */
export function computeHrZones(
  points: RoutePoint[],
  maxHr = 190,
): [number, number, number, number, number] {
  const zones: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  if (points.length < 2) return zones;

  for (let i = 1; i < points.length; i++) {
    const hr = points[i].hr ?? points[i - 1].hr;
    if (!hr) continue;
    const dtSec = Math.max(0, Math.min(30, (points[i].ts - points[i - 1].ts) / 1000));
    const idx = getHrZoneIndex(hr, maxHr);
    zones[idx] += Math.round(dtSec);
  }
  return zones;
}

export const RACE_DISTANCE_TARGET: Record<RaceCategory, { targetKm: number; minValidKm: number }> = {
  '5K': { targetKm: 5.0, minValidKm: 4.8 },
  '10K': { targetKm: 10.0, minValidKm: 9.65 },
};

/** Evaluate whether a chip-less race finish meets fair distance thresholds and achieves PB */
export function evaluateRaceFinish(params: {
  category: RaceCategory;
  measuredDistanceKm: number;
  elapsedMs: number;
  previousBestMs?: number;
}): {
  status: RaceEntryStatus;
  isPb: boolean;
  reviewReason?: string;
} {
  const { targetKm, minValidKm } = RACE_DISTANCE_TARGET[params.category];
  if (params.measuredDistanceKm < minValidKm) {
    return {
      status: 'needs_review',
      isPb: false,
      reviewReason: `측정 거리 ${params.measuredDistanceKm.toFixed(2)}km (기준 ${minValidKm}km / 목표 ${targetKm}km 미달)`,
    };
  }
  const avgSpeedKmh = params.measuredDistanceKm / (Math.max(params.elapsedMs, 1000) / 3600000);
  if (avgSpeedKmh > 25) {
    return {
      status: 'needs_review',
      isPb: false,
      reviewReason: `평균 속도 ${avgSpeedKmh.toFixed(1)}km/h — 차량/GPS 오차 확인 필요`,
    };
  }
  const isPb =
    params.previousBestMs === undefined ? true : params.elapsedMs < params.previousBestMs;
  return {
    status: 'finished',
    isPb,
  };
}

/** Sort leaderboard: official finished (by time asc) -> running (by distance desc) -> needs_review -> checked_in */
export function sortLeaderboard(entries: RaceEntry[], timeBasis: 'net' | 'gun' = 'net'): RaceEntry[] {
  const statusWeight: Record<RaceEntryStatus, number> = {
    finished: 0,
    running: 1,
    needs_review: 2,
    checked_in: 3,
  };

  return [...entries].sort((a, b) => {
    const wa = statusWeight[a.status];
    const wb = statusWeight[b.status];
    if (wa !== wb) return wa - wb;

    if (a.status === 'finished' && b.status === 'finished') {
      const ta =
        timeBasis === 'gun'
          ? (a.gunElapsedMs ?? a.netElapsedMs ?? Number.MAX_SAFE_INTEGER)
          : (a.netElapsedMs ?? a.gunElapsedMs ?? Number.MAX_SAFE_INTEGER);
      const tb =
        timeBasis === 'gun'
          ? (b.gunElapsedMs ?? b.netElapsedMs ?? Number.MAX_SAFE_INTEGER)
          : (b.netElapsedMs ?? b.gunElapsedMs ?? Number.MAX_SAFE_INTEGER);
      return ta - tb;
    }

    if (a.status === 'running' && b.status === 'running') {
      return b.measuredDistanceKm - a.measuredDistanceKm;
    }

    return b.measuredDistanceKm - a.measuredDistanceKm;
  });
}

/** Generate realistic GPS route points along Gumi Nakdong River Sports Park */
export function generateGumiNakdongRoute(params: {
  targetKm: number;
  avgPaceSec: number;
  baseHr: number;
  baseCadence: number;
  startTs: number;
  seedOffset?: number;
  isTrail?: boolean;
}): RoutePoint[] {
  const { targetKm, avgPaceSec, baseHr, baseCadence, startTs, seedOffset = 0, isTrail = false } =
    params;
  const totalSec = Math.round(targetKm * avgPaceSec);
  const stepSec = 10; // point every 10 seconds
  const steps = Math.max(12, Math.floor(totalSec / stepSec));
  const points: RoutePoint[] = [];

  // Starting near Gumi Nakdong River Sports Park (구미 낙동강 체육공원)
  const startLat = isTrail ? 36.0985 : 36.1228;
  const startLng = isTrail ? 128.3012 : 128.3618;

  // Out-and-back or riverside loop scaled to targetKm
  // 1 deg lat ~= 111 km, 1 deg lng at 36N ~= 89.8 km
  const halfKm = targetKm / 2;
  const latSpan = (halfKm * 0.85) / 111.0;
  const lngSpan = (halfKm * 0.52) / 89.8;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0..1
    const angle = t * Math.PI * 2;
    const progressOutBack = t <= 0.5 ? t * 2 : (1 - t) * 2;
    const curveWobble = Math.sin(angle * 2 + seedOffset) * 0.0014;
    const loopWidth = Math.sin(t * Math.PI) * (0.0018 + (seedOffset % 3) * 0.0003);

    const lat = startLat + progressOutBack * latSpan + curveWobble;
    const lng = startLng + progressOutBack * lngSpan + loopWidth * (t <= 0.5 ? 1 : -1);

    const ele = isTrail
      ? 140 + Math.sin(t * Math.PI) * 215 + Math.sin(t * Math.PI * 5) * 18
      : 42 + Math.sin(t * Math.PI * 3 + seedOffset) * 4.5;

    // Realistic cardiac drift (+10~15 bpm over the race)
    const hr = Math.round(baseHr - 8 + t * 17 + Math.sin(t * Math.PI * 4) * 3);
    const cad = Math.round(baseCadence + Math.sin(t * Math.PI * 3) * 3 + (t > 0.82 ? 3 : 0));

    points.push({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      ele: Number(ele.toFixed(1)),
      hr,
      cad,
      ts: startTs + i * stepSec * 1000,
    });
  }

  return points;
}

/** Generate automatic coaching insights for a workout (optionally comparing with another runner) */
export function generateCoachingInsights(
  primary: Workout,
  peer?: Workout,
): CoachingInsight[] {
  const insights: CoachingInsight[] = [];

  if (primary.splits.length >= 3) {
    const firstHalf = primary.splits.slice(0, Math.floor(primary.splits.length / 2));
    const secondHalf = primary.splits.slice(Math.floor(primary.splits.length / 2));
    const avgFirst = firstHalf.reduce((s, x) => s + x.paceSec, 0) / firstHalf.length;
    const avgSecond = secondHalf.reduce((s, x) => s + x.paceSec, 0) / secondHalf.length;
    const diff = Math.round(avgSecond - avgFirst);

    if (diff <= -3) {
      insights.push({
        level: 'positive',
        title: '이상적인 네거티브 스플릿 달성',
        detail: `후반부 평균 페이스가 전반보다 ${Math.abs(diff)}초/km 빨라졌습니다. 체력 안배가 매우 훌륭합니다.`,
        metricTag: '#페이스전략',
      });
    } else if (diff >= 12) {
      insights.push({
        level: 'caution',
        title: '후반 페이스 저하 감지',
        detail: `후반 페이스가 전반 대비 +${diff}초/km 느려졌습니다. 초반 1~2km를 5~8초 여유롭게 출발해 보세요.`,
        metricTag: '#초반오버페이스',
      });
    } else {
      insights.push({
        level: 'positive',
        title: '안정적인 이븐(Even) 페이스 유지',
        detail: `전·후반 페이스 편차가 ${Math.abs(diff)}초/km 이내로 매우 일관된 주행입니다.`,
        metricTag: '#이븐페이스',
      });
    }
  }

  if (primary.avgCadence) {
    if (primary.avgCadence >= 174 && primary.avgCadence <= 188) {
      insights.push({
        level: 'positive',
        title: `효율적인 케이던스 (${primary.avgCadence} spm)`,
        detail: '무릎 충격이 적고 지면 접촉 시간이 짧은 이상적인 러닝 리듬 구간입니다.',
        metricTag: '#케이던스',
      });
    } else if (primary.avgCadence < 168 && primary.sportType === 'running') {
      insights.push({
        level: 'tip',
        title: `케이던스 보강 추천 (${primary.avgCadence} spm)`,
        detail: '보폭을 살짝 줄이고 172~178 spm 목표로 발 회전수를 높이면 후반 피로를 크게 줄일 수 있습니다.',
        metricTag: '#케이던스',
      });
    }
  }

  const totalHrSec = primary.hrZonesSec.reduce((a, b) => a + b, 0);
  if (totalHrSec > 0) {
    const z5Ratio = Math.round((primary.hrZonesSec[4] / totalHrSec) * 100);
    if (z5Ratio >= 35) {
      insights.push({
        level: 'caution',
        title: `고강도 Z5 심박 비중 높음 (${z5Ratio}%)`,
        detail: '최대 심박 구간 체류가 길었습니다. 주중 1~2회 Z2 저강도 조깅(대화 가능 속도)을 섞으면 기록이 더 빠르게 늡니다.',
        metricTag: '#심박Z5',
      });
    }
  }

  if (peer && primary.avgPaceSec > 0 && peer.avgPaceSec > 0) {
    const paceGap = primary.avgPaceSec - peer.avgPaceSec;
    const hrGap = (primary.avgHr ?? 0) - (peer.avgHr ?? 0);
    if (paceGap > 0) {
      insights.push({
        level: 'tip',
        title: `비교 러너 대비 km당 +${paceGap}초 차이`,
        detail:
          primary.avgCadence && peer.avgCadence && peer.avgCadence - primary.avgCadence >= 5
            ? `상대 러너의 케이던스가 ${peer.avgCadence - primary.avgCadence} spm 더 높습니다. 3~4km 구간에서 팔 스윙을 빠르게 유지해 보세요.`
            : hrGap > 6
              ? `평균 심박이 ${hrGap} bpm 더 높게 형성되었습니다. 유산소 베이스(Z2~Z3) 훈련으로 심박 효율을 높이면 격차를 좁힐 수 있습니다.`
              : `중반부 페이스 유지력만 km당 5초 끌어올리면 다음 주 대회에서 충분히 따라잡을 수 있습니다!`,
        metricTag: '#1대1비교',
      });
    }
  }

  return insights;
}
