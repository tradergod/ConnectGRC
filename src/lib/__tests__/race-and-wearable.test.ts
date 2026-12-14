import { describe, expect, it } from 'vitest';
import {
  computeSplitsFromRoute,
  evaluateRaceFinish,
  generateCoachingInsights,
  generateGumiNakdongRoute,
  haversineKm,
  isValidGpsStep,
  sortLeaderboard,
} from '../race/geo';
import { buildSampleGarminGpx, parseGpxContent, parseTcxContent } from '../wearable/parsers';
import { compareSemver } from '../app-config';
import { SHOE_GRADE_ORDER, STAFF_ROLE_META } from '../format';
import { stripSeedData } from '../client-api';
import { createSeedDatabase } from '../db/seed';
import type { RaceEntry, RoutePoint, Workout } from '../types';

describe('Chip-less Race Engine & GPS Math', () => {
  it('calculates haversine distance accurately', () => {
    const a = { lat: 36.1228, lng: 128.3618 };
    const b = { lat: 36.1318, lng: 128.3618 }; // ~1.0 km north
    const km = haversineKm(a, b);
    expect(km).toBeGreaterThan(0.98);
    expect(km).toBeLessThan(1.02);
  });

  it('filters GPS spikes and poor accuracy points', () => {
    const prev: RoutePoint = { lat: 36.1228, lng: 128.3618, ts: 1000000 };
    const validNext: RoutePoint = { lat: 36.12285, lng: 128.3618, ts: 1002000, accuracy: 8 };
    const teleportSpike: RoutePoint = { lat: 36.15, lng: 128.4, ts: 1002000, accuracy: 5 };
    const lowAccuracy: RoutePoint = { lat: 36.12285, lng: 128.3618, ts: 1002000, accuracy: 50 };

    expect(isValidGpsStep(prev, validNext)).toBe(true);
    expect(isValidGpsStep(prev, teleportSpike)).toBe(false);
    expect(isValidGpsStep(prev, lowAccuracy)).toBe(false);
  });

  it('evaluates official 5K PB finish vs short-distance needs_review vs vehicle speed', () => {
    const officialPb = evaluateRaceFinish({
      category: '5K',
      measuredDistanceKm: 5.02,
      elapsedMs: 21 * 60 * 1000,
      previousBestMs: 22 * 60 * 1000,
    });
    expect(officialPb.status).toBe('finished');
    expect(officialPb.isPb).toBe(true);

    const tooShort = evaluateRaceFinish({
      category: '5K',
      measuredDistanceKm: 4.35,
      elapsedMs: 20 * 60 * 1000,
    });
    expect(tooShort.status).toBe('needs_review');
    expect(tooShort.isPb).toBe(false);
    expect(tooShort.reviewReason).toContain('미달');

    const tooFast = evaluateRaceFinish({
      category: '5K',
      measuredDistanceKm: 5.0,
      elapsedMs: 8 * 60 * 1000, // 37.5 km/h
    });
    expect(tooFast.status).toBe('needs_review');
  });

  it('sorts leaderboard: finished (by time) -> running (by distance) -> needs_review', () => {
    const entries: RaceEntry[] = [
      {
        id: 'e_review',
        raceId: 'r1',
        userId: 'u4',
        category: '5K',
        status: 'needs_review',
        measuredDistanceKm: 4.1,
        currentPaceSec: 270,
        isPb: false,
        updatedAt: '',
      },
      {
        id: 'e_run',
        raceId: 'r1',
        userId: 'u3',
        category: '5K',
        status: 'running',
        measuredDistanceKm: 3.8,
        currentPaceSec: 310,
        isPb: false,
        updatedAt: '',
      },
      {
        id: 'e_fin_2',
        raceId: 'r1',
        userId: 'u2',
        category: '5K',
        status: 'finished',
        netElapsedMs: 1400000,
        gunElapsedMs: 1402000,
        measuredDistanceKm: 5.01,
        currentPaceSec: 280,
        isPb: false,
        updatedAt: '',
      },
      {
        id: 'e_fin_1',
        raceId: 'r1',
        userId: 'u1',
        category: '5K',
        status: 'finished',
        netElapsedMs: 1250000,
        gunElapsedMs: 1405000,
        measuredDistanceKm: 5.02,
        currentPaceSec: 250,
        isPb: true,
        updatedAt: '',
      },
    ];

    const byNet = sortLeaderboard(entries, 'net');
    expect(byNet.map((e) => e.id)).toEqual(['e_fin_1', 'e_fin_2', 'e_run', 'e_review']);

    const byGun = sortLeaderboard(entries, 'gun');
    expect(byGun.map((e) => e.id)).toEqual(['e_fin_2', 'e_fin_1', 'e_run', 'e_review']);
  });

  it('generates 1km splits from a Gumi Nakdong route', () => {
    const route = generateGumiNakdongRoute({
      targetKm: 5.1,
      avgPaceSec: 280,
      baseHr: 162,
      baseCadence: 176,
      startTs: Date.now() - 1800000,
    });
    const splits = computeSplitsFromRoute(route);
    expect(splits.length).toBeGreaterThanOrEqual(4);
    expect(splits[0].km).toBe(1);
    expect(splits[0].avgHr).toBeGreaterThan(130);
  });
});

describe('Wearable Parsers (Garmin GPX & TCX) & Coaching Insights', () => {
  it('parses Garmin GPX with HR, doubled cadence (spm), HR zones, and splits', () => {
    const xml = buildSampleGarminGpx('GRC 테스트 GPX');
    const parsed = parseGpxContent(xml, 190);

    expect(parsed.source).toBe('gpx_import');
    expect(parsed.detectedDevice).toContain('Garmin');
    expect(parsed.distanceKm).toBeGreaterThan(4.5);
    expect(parsed.avgHr).toBeGreaterThan(145);
    expect(parsed.avgCadence).toBeGreaterThanOrEqual(170);
    expect(parsed.hrZonesSec.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(parsed.splits.length).toBeGreaterThanOrEqual(4);
  });

  it('parses TCX XML Trackpoints with HeartRateBpm and RunCadence', () => {
    const sampleTcx = `
      <TrainingCenterDatabase>
        <Activities>
          <Activity Sport="Running">
            <Lap>
              <Track>
                <Trackpoint>
                  <Time>2026-12-12T07:00:00Z</Time>
                  <Position><LatitudeDegrees>36.1228</LatitudeDegrees><LongitudeDegrees>128.3618</LongitudeDegrees></Position>
                  <AltitudeMeters>42.0</AltitudeMeters>
                  <HeartRateBpm><Value>152</Value></HeartRateBpm>
                  <Extensions><TPX><RunCadence>88</RunCadence></TPX></Extensions>
                </Trackpoint>
                <Trackpoint>
                  <Time>2026-12-12T07:05:00Z</Time>
                  <Position><LatitudeDegrees>36.1318</LatitudeDegrees><LongitudeDegrees>128.3618</LongitudeDegrees></Position>
                  <AltitudeMeters>46.5</AltitudeMeters>
                  <HeartRateBpm><Value>166</Value></HeartRateBpm>
                  <Extensions><TPX><RunCadence>90</RunCadence></TPX></Extensions>
                </Trackpoint>
              </Track>
            </Lap>
          </Activity>
        </Activities>
      </TrainingCenterDatabase>
    `;
    const parsed = parseTcxContent(sampleTcx, 190);
    expect(parsed.source).toBe('tcx_import');
    expect(parsed.distanceKm).toBeGreaterThan(0.9);
    expect(parsed.avgHr).toBe(159);
    expect(parsed.avgCadence).toBe(178);
    expect(parsed.elevationGainM).toBe(4.5);
  });

  it('generates actionable coaching insights when comparing runners', () => {
    const primary: Workout = {
      id: 'w1',
      userId: 'u1',
      sportType: 'running',
      title: '5K Run',
      source: 'app_gps',
      startedAt: new Date().toISOString(),
      durationSec: 1550,
      distanceKm: 5.0,
      avgPaceSec: 310,
      avgHr: 172,
      maxHr: 189,
      avgCadence: 164,
      elevationGainM: 12,
      calories: 330,
      hrZonesSec: [20, 80, 300, 500, 650],
      splits: [
        { km: 1, paceSec: 290, avgHr: 158 },
        { km: 2, paceSec: 298, avgHr: 168 },
        { km: 3, paceSec: 315, avgHr: 175 },
        { km: 4, paceSec: 325, avgHr: 180 },
      ],
      routePoints: [],
    };
    const peer: Workout = {
      ...primary,
      id: 'w2',
      avgPaceSec: 270,
      avgHr: 162,
      avgCadence: 178,
    };

    const insights = generateCoachingInsights(primary, peer);
    const tags = insights.map((i) => i.metricTag);
    expect(tags).toContain('#초반오버페이스');
    expect(tags).toContain('#케이던스');
    expect(tags).toContain('#심박Z5');
    expect(tags).toContain('#1대1비교');
  });
});

describe('App Updater SemVer & GRC Grade/Role Policy', () => {
  it('compares release tags accurately for APK update checks', () => {
    expect(compareSemver('v1.0.1', '1.0.0')).toBeGreaterThan(0);
    expect(compareSemver('v1.1.0', 'v1.0.9')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('v0.9.5', '1.0.0')).toBeLessThan(0);
  });

  it('enforces 4-stage shoe grade order and separate officer permissions', () => {
    expect(SHOE_GRADE_ORDER).toEqual([
      'straw_sandal',
      'sneakers',
      'jogging_shoe',
      'racing_shoe',
    ]);
    expect(STAFF_ROLE_META.president.canApproveGrades).toBe(true);
    expect(STAFF_ROLE_META.president.canAssignManagers).toBe(true);
    expect(STAFF_ROLE_META.manager.canApproveGrades).toBe(true);
    expect(STAFF_ROLE_META.manager.canAssignManagers).toBe(false);
    expect(STAFF_ROLE_META.member.canApproveGrades).toBe(false);
  });

  it('strips all fake seed data while preserving real signed-up user data', () => {
    const seeded = createSeedDatabase();
    seeded.users.push({
      id: 'u_real_123',
      email: 'real@grc.kr',
      password: 'pw',
      name: '실제러너',
      nickname: '구미실전',
      clubName: 'GRC (구미 러닝 크루)',
      avatarInitials: '러너',
      avatarColor: '#FF4D2E',
      watchBrand: 'garmin',
      shoeGrade: 'straw_sandal',
      staffRole: 'member',
      restingHr: 55,
      maxHr: 190,
      weeklyGoalKm: 20,
      createdAt: new Date().toISOString(),
    });
    const cleaned = stripSeedData(seeded);
    expect(cleaned.users.map((u) => u.id)).toEqual(['u_real_123']);
    expect(cleaned.races).toHaveLength(0);
    expect(cleaned.raceEntries).toHaveLength(0);
    expect(cleaned.workouts).toHaveLength(0);
    expect(cleaned.feedPosts).toHaveLength(0);
    expect(cleaned.comments).toHaveLength(0);
  });
});
