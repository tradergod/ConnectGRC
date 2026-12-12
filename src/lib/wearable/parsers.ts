import type { RoutePoint, SportType, Workout, WorkoutSource } from '../types';
import {
  calculateElevationGain,
  calculateRouteDistanceKm,
  computeHrZones,
  computeSplitsFromRoute,
} from '../race/geo';

export interface ParsedWearableResult {
  source: WorkoutSource;
  title: string;
  sportType: SportType;
  startedAt: string;
  durationSec: number;
  distanceKm: number;
  avgPaceSec: number;
  avgHr?: number;
  maxHr?: number;
  avgCadence?: number;
  elevationGainM: number;
  calories: number;
  hrZonesSec: [number, number, number, number, number];
  splits: Workout['splits'];
  routePoints: RoutePoint[];
  detectedDevice?: string;
}

function matchTagValue(xmlBlock: string, tagPatterns: string[]): string | undefined {
  for (const tag of tagPatterns) {
    const regex = new RegExp(`<${tag}[^>]*>([^<]+)</${tag}>`, 'i');
    const m = xmlBlock.match(regex);
    if (m && m[1]) return m[1].trim();
  }
  return undefined;
}

/** Parse Garmin / Strava / Samsung Health GPX XML string */
export function parseGpxContent(xml: string, maxHr = 190): ParsedWearableResult {
  const nameMatch = xml.match(/<name>([^<]+)<\/name>/i);
  const creatorMatch = xml.match(/creator="([^"]+)"/i);
  const trkptRegex = /<trkpt\s+[^>]*lat="([^"]+)"[^>]*lon="([^"]+)"[^>]*>([\s\S]*?)<\/trkpt>/gi;

  const points: RoutePoint[] = [];
  let match: RegExpExecArray | null;
  let fallbackTs = Date.now() - 30 * 60 * 1000;

  while ((match = trkptRegex.exec(xml)) !== null) {
    const lat = Number.parseFloat(match[1]);
    const lng = Number.parseFloat(match[2]);
    const inner = match[3];
    if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

    const eleStr = matchTagValue(inner, ['ele']);
    const timeStr = matchTagValue(inner, ['time']);
    const hrStr = matchTagValue(inner, ['gpxtpx:hr', 'ns3:hr', 'hr', 'heartrate']);
    const cadStr = matchTagValue(inner, ['gpxtpx:cad', 'ns3:cad', 'cad', 'cadence']);

    const ts = timeStr ? new Date(timeStr).getTime() : fallbackTs;
    fallbackTs += 5000;

    // Garmin GPX sometimes stores single-foot cadence (e.g., 88 -> 176 spm)
    let cad = cadStr ? Math.round(Number.parseFloat(cadStr)) : undefined;
    if (cad !== undefined && cad > 45 && cad < 115) {
      cad = cad * 2;
    }

    points.push({
      lat,
      lng,
      ele: eleStr ? Number.parseFloat(eleStr) : undefined,
      hr: hrStr ? Math.round(Number.parseFloat(hrStr)) : undefined,
      cad,
      ts: Number.isNaN(ts) ? fallbackTs : ts,
    });
  }

  return buildParsedSummary('gpx_import', points, {
    title: nameMatch?.[1]?.trim() || '워치 GPX 러닝 기록',
    detectedDevice: creatorMatch?.[1],
    maxHr,
  });
}

/** Parse Garmin / Polar / Samsung TCX XML string */
export function parseTcxContent(xml: string, maxHr = 190): ParsedWearableResult {
  const sportAttr = xml.match(/<Activity\s+Sport="([^"]+)"/i)?.[1]?.toLowerCase() ?? 'running';
  const tpRegex = /<Trackpoint>([\s\S]*?)<\/Trackpoint>/gi;
  const points: RoutePoint[] = [];
  let match: RegExpExecArray | null;
  let fallbackTs = Date.now() - 30 * 60 * 1000;

  while ((match = tpRegex.exec(xml)) !== null) {
    const inner = match[1];
    const latStr = matchTagValue(inner, ['LatitudeDegrees']);
    const lngStr = matchTagValue(inner, ['LongitudeDegrees']);
    if (!latStr || !lngStr) continue;

    const eleStr = matchTagValue(inner, ['AltitudeMeters']);
    const timeStr = matchTagValue(inner, ['Time']);
    const hrBlock = inner.match(/<HeartRateBpm>[\s\S]*?<Value>(\d+)<\/Value>[\s\S]*?<\/HeartRateBpm>/i);
    const cadStr = matchTagValue(inner, ['ns3:RunCadence', 'RunCadence', 'Cadence']);

    const ts = timeStr ? new Date(timeStr).getTime() : fallbackTs;
    fallbackTs += 5000;

    let cad = cadStr ? Math.round(Number.parseFloat(cadStr)) : undefined;
    if (cad !== undefined && cad > 45 && cad < 115) {
      cad = cad * 2;
    }

    points.push({
      lat: Number.parseFloat(latStr),
      lng: Number.parseFloat(lngStr),
      ele: eleStr ? Number.parseFloat(eleStr) : undefined,
      hr: hrBlock ? Number.parseInt(hrBlock[1], 10) : undefined,
      cad,
      ts: Number.isNaN(ts) ? fallbackTs : ts,
    });
  }

  const sportType: SportType = sportAttr.includes('trail')
    ? 'trail'
    : sportAttr.includes('walk')
      ? 'walking'
      : 'running';

  return buildParsedSummary('tcx_import', points, {
    title: '워치 TCX 운동 기록',
    sportType,
    detectedDevice: 'TCX Wearable Export',
    maxHr,
  });
}

function buildParsedSummary(
  source: WorkoutSource,
  points: RoutePoint[],
  opts: { title: string; detectedDevice?: string; sportType?: SportType; maxHr: number },
): ParsedWearableResult {
  if (points.length < 2) {
    throw new Error('유효한 GPS 트랙 포인트가 2개 이상 필요합니다.');
  }

  const distanceKm = calculateRouteDistanceKm(points);
  const durationSec = Math.max(
    1,
    Math.round((points[points.length - 1].ts - points[0].ts) / 1000),
  );
  const avgPaceSec = distanceKm > 0.05 ? Math.round(durationSec / distanceKm) : 0;

  const hrs = points.map((p) => p.hr).filter((v): v is number => v !== undefined && v > 40);
  const cads = points.map((p) => p.cad).filter((v): v is number => v !== undefined && v > 60);

  const avgHr = hrs.length > 0 ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : undefined;
  const maxHrMeasured = hrs.length > 0 ? Math.max(...hrs) : undefined;
  const avgCadence =
    cads.length > 0 ? Math.round(cads.reduce((a, b) => a + b, 0) / cads.length) : undefined;

  const elevationGainM = calculateElevationGain(points);
  const hrZonesSec = computeHrZones(points, opts.maxHr);
  const splits = computeSplitsFromRoute(points);
  const calories = Math.round(distanceKm * 66 + (avgHr ? (avgHr - 100) * 0.45 : 0));

  const inferredSport: SportType =
    opts.sportType ?? (elevationGainM >= 120 ? 'trail' : avgPaceSec > 540 ? 'walking' : 'running');

  return {
    source,
    title: opts.title,
    sportType: inferredSport,
    startedAt: new Date(points[0].ts).toISOString(),
    durationSec,
    distanceKm,
    avgPaceSec,
    avgHr,
    maxHr: maxHrMeasured,
    avgCadence,
    elevationGainM,
    calories: Math.max(40, calories),
    hrZonesSec,
    splits,
    routePoints: points,
    detectedDevice: opts.detectedDevice,
  };
}

/** Generate a realistic sample Garmin GPX XML string for one-click testing */
export function buildSampleGarminGpx(title = 'GRC 구미 낙동강 5K 가민 워치 테스트'): string {
  const startMs = Date.now() - 28 * 60 * 1000;
  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<gpx version="1.1" creator="Garmin Forerunner 265" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">`,
    `  <trk>`,
    `    <name>${title}</name>`,
    `    <trkseg>`,
  ];

  // ~5.02km in ~23:45 (4:44/km)
  const steps = 142;
  const startLat = 36.1228;
  const startLng = 128.3618;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const outBack = t <= 0.5 ? t * 2 : (1 - t) * 2;
    const lat = (startLat + outBack * 0.0195 + Math.sin(t * Math.PI * 2) * 0.0007).toFixed(6);
    const lng = (startLng + outBack * 0.014 + Math.sin(t * Math.PI) * 0.0014 * (t <= 0.5 ? 1 : -1)).toFixed(6);
    const ele = (43 + Math.sin(t * Math.PI * 4) * 3.5).toFixed(1);
    const hr = Math.round(148 + t * 26 + Math.sin(t * Math.PI * 5) * 3);
    const halfCad = Math.round(88 + (t > 0.7 ? 2 : 0) + Math.sin(t * Math.PI * 3)); // 176~180 spm
    const iso = new Date(startMs + i * 10000).toISOString();
    lines.push(
      `      <trkpt lat="${lat}" lon="${lng}"><ele>${ele}</ele><time>${iso}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr><gpxtpx:cad>${halfCad}</gpxtpx:cad></gpxtpx:TrackPointExtension></extensions></trkpt>`,
    );
  }

  lines.push(`    </trkseg>`, `  </trk>`, `</gpx>`);
  return lines.join('\n');
}
