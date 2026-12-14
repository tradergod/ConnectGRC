import { beforeEach, describe, expect, it } from 'vitest';
import {
  addCommentRecord,
  addWorkoutRecord,
  claimOfficerRoleByCode,
  createFeedPost,
  createWeeklyRace,
  getRegisteredRealAccounts,
  loadDatabase,
  loginDemoAccount,
  loginRunnerAccount,
  logoutAccount,
  raceAction,
  registerRunnerAccount,
  requestGradeVerification,
  resetLocalPassword,
  toggleFeedReaction,
  updateMemberGradeAndRole,
} from '../client-api';
import { compareSemver } from '../app-config';
import { sortLeaderboard } from '../race/geo';

function installMemoryStorage() {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
  // @ts-expect-error minimal browser window mock for Vitest node environment
  globalThis.window = { localStorage: mockLocalStorage };
}

describe('ConnectGRC v1.0.2 Full Functional Checklist E2E Verification', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  it('CHK-01 & CHK-02: Real signup strips fake data, starts at 짚신, and login works cleanly with trim/case', () => {
    const signup = registerRunnerAccount({
      email: ' Runner1@GRC.kr ',
      password: ' mypass123 ',
      name: '홍길동',
      nickname: '구미러너',
      clubName: 'GRC (구미 러닝 크루)',
      watchBrand: 'garmin',
      watchModel: 'Forerunner 265',
    });

    expect(signup.error).toBeUndefined();
    expect(signup.user?.shoeGrade).toBe('straw_sandal');
    expect(signup.user?.staffRole).toBe('member');

    // Verify ZERO fake data
    const db = loadDatabase();
    expect(db.users).toHaveLength(1);
    expect(db.races).toHaveLength(0);
    expect(db.workouts).toHaveLength(0);
    expect(db.feedPosts).toHaveLength(0);

    // Logout & re-login with uppercase email + trailing spaces on password
    logoutAccount();
    const wrongPw = loginRunnerAccount('runner1@grc.kr', 'wrongpw');
    expect(wrongPw.user).toBeUndefined();
    expect(wrongPw.error).toContain('비밀번호가 일치하지 않습니다');

    const okByEmail = loginRunnerAccount('RUNNER1@grc.kr ', ' mypass123');
    expect(okByEmail.user?.id).toBe(signup.user?.id);

    // Login by nickname and by name
    logoutAccount();
    expect(loginRunnerAccount('구미러너', 'mypass123').user?.id).toBe(signup.user?.id);
    logoutAccount();
    expect(loginRunnerAccount('홍길동', 'mypass123').user?.id).toBe(signup.user?.id);
  });

  it('CHK-03: Demo mode NEVER deletes or overwrites real signed-up accounts', () => {
    const signup = registerRunnerAccount({
      email: 'fold8@grc.kr',
      password: 'secret42',
      name: '김폴드',
      nickname: '폴드8',
      clubName: 'GRC (구미 러닝 크루)',
      watchBrand: 'garmin',
    });
    expect(signup.user).toBeDefined();

    // Logout -> enter Demo mode -> logout -> re-login real account
    logoutAccount();
    const demo = loginDemoAccount('u_minjun');
    expect(demo.user?.id).toBe('u_minjun');
    expect(loadDatabase().users.length).toBeGreaterThan(1);

    logoutAccount();
    expect(getRegisteredRealAccounts().map((a) => a.email)).toEqual(['fold8@grc.kr']);
    const relogin = loginRunnerAccount('fold8@grc.kr', 'secret42');
    expect(relogin.error).toBeUndefined();
    expect(relogin.user?.name).toBe('김폴드');
    // Real DB remains completely clean of fake seed data
    expect(loadDatabase().users).toHaveLength(1);
  });

  it('CHK-04: Local password reset updates password and allows login', () => {
    registerRunnerAccount({
      email: 'reset@grc.kr',
      password: 'oldpw',
      name: '테스터',
      nickname: '테스터',
      clubName: 'GRC (구미 러닝 크루)',
      watchBrand: 'samsung',
    });
    logoutAccount();
    const reset = resetLocalPassword('reset@grc.kr', 'newpw99');
    expect(reset.ok).toBe(true);
    expect(loginRunnerAccount('reset@grc.kr', 'oldpw').user).toBeUndefined();
    expect(loginRunnerAccount('reset@grc.kr', 'newpw99').user?.name).toBe('테스터');
  });

  it('CHK-05: Grade verification & officer promotion (짚신 -> 운동화 -> 조깅화 -> 레이싱화)', () => {
    const member = registerRunnerAccount({
      email: 'newbie@grc.kr',
      password: 'pw1234',
      name: '신입러너',
      nickname: '신입',
      clubName: 'GRC (구미 러닝 크루)',
      watchBrand: 'garmin',
    }).user!;

    requestGradeVerification(member.id, '5K 첫 완주');
    // Regular member cannot self-promote
    const denied = updateMemberGradeAndRole({
      actorId: member.id,
      targetUserId: member.id,
      shoeGrade: 'sneakers',
    });
    expect(denied.error).toBeDefined();

    // Officer code elevates to president
    const elevated = claimOfficerRoleByCode(member.id, 'GRC-PRESIDENT');
    expect(elevated.user?.staffRole).toBe('president');

    // Now president can promote 짚신 -> 운동화 -> 조깅화 -> 레이싱화
    const promoted = updateMemberGradeAndRole({
      actorId: member.id,
      targetUserId: member.id,
      shoeGrade: 'racing_shoe',
    });
    expect(promoted.user?.shoeGrade).toBe('racing_shoe');
    expect(promoted.user?.verificationRequested).toBe(false);
  });

  it('CHK-06: Chip-less 5K race creation, checkin, gun start, finish & leaderboard ranking', () => {
    const u1 = registerRunnerAccount({
      email: 'r1@grc.kr',
      password: 'pw1234',
      name: '러너A',
      nickname: 'A',
      clubName: 'GRC (구미 러닝 크루)',
      watchBrand: 'garmin',
    }).user!;
    const u2 = registerRunnerAccount({
      email: 'r2@grc.kr',
      password: 'pw1234',
      name: '러너B',
      nickname: 'B',
      clubName: 'GRC (구미 러닝 크루)',
      watchBrand: 'samsung',
    }).user!;

    const race = createWeeklyRace({
      title: 'GRC 제1회 실전 5K',
      locationName: '구미 낙동강',
      createdBy: u1.id,
    });

    raceAction(race.id, { action: 'checkin', userId: u1.id, category: '5K' });
    raceAction(race.id, { action: 'checkin', userId: u2.id, category: '5K' });
    raceAction(race.id, { action: 'gun_start' });

    const fin1 = raceAction(race.id, {
      action: 'finish_entry',
      userId: u1.id,
      category: '5K',
      measuredDistanceKm: 5.02,
      netElapsedMs: 22 * 60 * 1000,
      avgHr: 165,
      avgCadence: 178,
      routePoints: [],
      splits: [],
    });
    const fin2 = raceAction(race.id, {
      action: 'finish_entry',
      userId: u2.id,
      category: '5K',
      measuredDistanceKm: 4.1, // Under 4.80km threshold -> needs_review
      netElapsedMs: 19 * 60 * 1000,
      routePoints: [],
      splits: [],
    });

    expect(fin1.entry?.status).toBe('finished');
    expect(fin1.entry?.isPb).toBe(true);
    expect(fin2.entry?.status).toBe('needs_review');

    const sorted = sortLeaderboard(loadDatabase().raceEntries, 'net');
    expect(sorted[0].userId).toBe(u1.id);
    expect(sorted[1].status).toBe('needs_review');
  });

  it('CHK-07 & CHK-08: 4-sport workouts, Health Connect dedupe, feed post, reactions & coaching comments', () => {
    const u = registerRunnerAccount({
      email: 'sync@grc.kr',
      password: 'pw1234',
      name: '워치러너',
      nickname: '워치',
      clubName: 'GRC (구미 러닝 크루)',
      watchBrand: 'garmin',
    }).user!;

    // Simulate Health Connect syncing the same session ID twice -> must NOT duplicate!
    addWorkoutRecord({
      id: 'hc_session_001',
      userId: u.id,
      sportType: 'running',
      title: 'Garmin Connect 달리기',
      source: 'health_connect',
      durationSec: 1500,
      distanceKm: 5.05,
      avgHr: 158,
      avgCadence: 176,
    });
    addWorkoutRecord({
      id: 'hc_session_001',
      userId: u.id,
      sportType: 'running',
      title: 'Garmin Connect 달리기',
      source: 'health_connect',
      durationSec: 1500,
      distanceKm: 5.05,
    });
    addWorkoutRecord({
      userId: u.id,
      sportType: 'weight',
      title: '하체 보강 웨이트',
      source: 'manual',
      durationSec: 2400,
      distanceKm: 0,
      weightNotes: { muscleGroups: ['하체', '코어'], totalSets: 12, summary: '스쿼트 4세트' },
    });

    expect(loadDatabase().workouts).toHaveLength(2);

    const post = createFeedPost({
      userId: u.id,
      workoutId: 'hc_session_001',
      caption: '오늘도 5K 완료!',
    });
    toggleFeedReaction(post.id, u.id, 'fire');
    expect(loadDatabase().feedPosts[0].reactions.fire).toContain(u.id);

    addCommentRecord({
      postId: post.id,
      workoutId: 'hc_session_001',
      authorId: u.id,
      commentType: 'advice',
      metricTag: '#케이던스',
      body: '176spm 안정적입니다!',
    });
    expect(loadDatabase().comments).toHaveLength(1);
    expect(compareSemver('v1.0.2', '1.0.1')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.2', '1.0.2')).toBe(0);
  });
});
