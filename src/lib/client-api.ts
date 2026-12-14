import {
  calculateElevationGain,
  computeHrZones,
  computeSplitsFromRoute,
  evaluateRaceFinish,
  generateGumiNakdongRoute,
} from './race/geo';
import { createSeedDatabase } from './db/seed';
import { WATCH_META } from './format';
import type {
  Comment,
  CommentType,
  DatabaseState,
  FeedPost,
  Race,
  RaceCategory,
  RaceEntry,
  RaceStartMode,
  ReactionType,
  RoutePoint,
  ShoeGrade,
  SportType,
  StaffRole,
  User,
  WatchBrand,
  WeightNotes,
  Workout,
  WorkoutSource,
  WorkoutSplit,
} from './types';

// Real users DB and Demo DB are STRICTLY ISOLATED so demo mode can NEVER wipe real signed-up users!
const REAL_STORAGE_KEY = 'connect_grc_db_v2';
const DEMO_STORAGE_KEY = 'connect_grc_demo_db_v2';
const SESSION_KEY = 'connect_grc_session_user_id';
const DEMO_MODE_KEY = 'connect_grc_demo_mode';

const SEED_USER_IDS = new Set([
  'u_minjun',
  'u_hyunwoo',
  'u_jihoon',
  'u_seoyeon',
  'u_yuna',
  'u_soobin',
]);
const SEED_RACE_IDS = new Set(['race_grc_42']);
const SEED_WORKOUT_IDS = new Set([
  'w_race_minjun_5k',
  'w_race_jihoon_5k',
  'w_race_seoyeon_5k',
  'w_race_yuna_5k',
  'w_race_hyunwoo_10k',
  'w_trail_jihoon',
  'w_walk_soobin',
  'w_weight_seoyeon',
]);
const SEED_POST_IDS = new Set(['post_1', 'post_2', 'post_3', 'post_4']);
const SEED_COMMENT_IDS = new Set(['c_1', 'c_2', 'c_3']);

export function createEmptyDatabase(): DatabaseState {
  return {
    users: [],
    races: [],
    raceEntries: [],
    workouts: [],
    feedPosts: [],
    comments: [],
  };
}

/** Strip all fake demo/seed records, preserving only real user-created data */
export function stripSeedData(db: DatabaseState): DatabaseState {
  const realUsers = db.users.filter((u) => !SEED_USER_IDS.has(u.id));
  const realUserIds = new Set(realUsers.map((u) => u.id));
  const realRaces = db.races.filter((r) => !SEED_RACE_IDS.has(r.id));
  const realWorkouts = db.workouts.filter(
    (w) => !SEED_WORKOUT_IDS.has(w.id) && realUserIds.has(w.userId),
  );
  const realRaceEntries = db.raceEntries.filter(
    (e) => !SEED_RACE_IDS.has(e.raceId) && realUserIds.has(e.userId),
  );
  const realFeedPosts = db.feedPosts.filter(
    (p) => !SEED_POST_IDS.has(p.id) && realUserIds.has(p.userId),
  );
  const realComments = db.comments.filter(
    (c) => !SEED_COMMENT_IDS.has(c.id) && realUserIds.has(c.authorId),
  );

  return {
    users: realUsers,
    races: realRaces,
    raceEntries: realRaceEntries,
    workouts: realWorkouts,
    feedPosts: realFeedPosts,
    comments: realComments,
  };
}

export function isDemoMode(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(DEMO_MODE_KEY) === '1';
}

export function getStorageMode(): 'supabase' | 'apk_local' {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return 'supabase';
  }
  return 'apk_local';
}

function activeStorageKey(): string {
  return isDemoMode() ? DEMO_STORAGE_KEY : REAL_STORAGE_KEY;
}

export function loadRealDatabase(): DatabaseState {
  if (typeof window === 'undefined') return createEmptyDatabase();
  try {
    const raw = window.localStorage.getItem(REAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.users)) {
        const hasSeed =
          parsed.users.some((u) => SEED_USER_IDS.has(u.id)) ||
          parsed.races.some((r) => SEED_RACE_IDS.has(r.id));
        if (hasSeed) {
          const cleaned = stripSeedData(parsed);
          saveRealDatabase(cleaned);
          return cleaned;
        }
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  const empty = createEmptyDatabase();
  saveRealDatabase(empty);
  return empty;
}

export function saveRealDatabase(db: DatabaseState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REAL_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors
  }
}

export function loadDatabase(): DatabaseState {
  if (typeof window === 'undefined') {
    return createEmptyDatabase();
  }
  if (!isDemoMode()) {
    return loadRealDatabase();
  }
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  const seeded = createSeedDatabase();
  saveDatabase(seeded);
  return seeded;
}

export function saveDatabase(db: DatabaseState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(activeStorageKey(), JSON.stringify(db));
  } catch {
    // ignore storage quota errors
  }
}

export function mutateDatabase<T>(updater: (db: DatabaseState) => T): { db: DatabaseState; result: T } {
  const db = loadDatabase();
  const result = updater(db);
  saveDatabase(db);
  return { db, result };
}

export function getSessionUserId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(SESSION_KEY);
}

export function setSessionUserId(userId: string | null): void {
  if (typeof window === 'undefined') return;
  if (userId) window.localStorage.setItem(SESSION_KEY, userId);
  else window.localStorage.removeItem(SESSION_KEY);
}

/** List real accounts registered on this device (for login convenience, never exposing passwords) */
export function getRegisteredRealAccounts(): Array<{
  id: string;
  name: string;
  nickname: string;
  email: string;
  clubName: string;
}> {
  return loadRealDatabase().users.map((u) => ({
    id: u.id,
    name: u.name,
    nickname: u.nickname,
    email: u.email,
    clubName: u.clubName,
  }));
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Sign up a real runner — saved exclusively to REAL_STORAGE_KEY (zero fake data!).
 * Always starts at 짚신 (straw_sandal) & member role.
 */
export function registerRunnerAccount(params: {
  email: string;
  password: string;
  name: string;
  nickname: string;
  clubName: string;
  watchBrand: WatchBrand;
  watchModel?: string;
  restingHr?: number;
  maxHr?: number;
}): { user?: User; error?: string } {
  const email = params.email.trim().toLowerCase();
  const password = params.password.trim();
  const name = params.name.trim();
  const nickname = params.nickname.trim() || name;
  const clubName = params.clubName.trim() || 'GRC (구미 러닝 크루)';

  if (!email || !password || !name) {
    return { error: '이메일, 비밀번호, 이름을 모두 입력해 주세요.' };
  }
  if (password.length < 4) {
    return { error: '비밀번호는 4자 이상 입력해 주세요.' };
  }

  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(DEMO_MODE_KEY);
  }
  const db = loadRealDatabase();

  if (db.users.some((u) => u.email.trim().toLowerCase() === email)) {
    return { error: '이미 가입된 이메일입니다. 기존 회원 로그인 탭에서 로그인해 주세요.' };
  }

  const palette = ['#FF4D2E', '#10B981', '#0EA5E9', '#8B5CF6', '#F59E0B', '#EC4899'];
  const newUser: User = {
    id: uid('u'),
    email,
    password,
    name,
    nickname,
    clubName,
    avatarInitials: name.slice(-2),
    avatarColor: palette[db.users.length % palette.length],
    watchBrand: params.watchBrand,
    watchModel: params.watchModel?.trim() || WATCH_META[params.watchBrand].defaultModel,
    watchConnected: false,
    shoeGrade: 'straw_sandal',
    staffRole: 'member',
    verificationRequested: false,
    restingHr: params.restingHr || 56,
    maxHr: params.maxHr || 190,
    weeklyGoalKm: 20,
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);
  saveRealDatabase(db);
  setSessionUserId(newUser.id);
  return { user: newUser };
}

/** Login against REAL accounts (always checks REAL_STORAGE_KEY first, trims spaces, supports email/nickname/name) */
export function loginRunnerAccount(
  identifier: string,
  rawPassword: string,
): { user?: User; error?: string } {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPw = rawPassword.trim();

  if (!cleanId || !cleanPw) {
    return { error: '이메일(또는 이름/닉네임)과 비밀번호를 모두 입력해 주세요.' };
  }

  const realDb = loadRealDatabase();
  const matchedUser = realDb.users.find(
    (u) =>
      u.email.trim().toLowerCase() === cleanId ||
      u.nickname.trim().toLowerCase() === cleanId ||
      u.name.trim().toLowerCase() === cleanId,
  );

  if (!matchedUser) {
    return {
      error:
        realDb.users.length === 0
          ? '이 기기에 아직 가입된 계정이 없습니다. 먼저 [정식 가입]을 진행해 주세요.'
          : '가입된 계정을 찾을 수 없습니다. 입력하신 이메일 또는 이름을 확인해 주세요.',
    };
  }

  if (matchedUser.password.trim() !== cleanPw) {
    return {
      error: '비밀번호가 일치하지 않습니다. 대소문자나 앞뒤 공백을 확인해 주세요.',
    };
  }

  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(DEMO_MODE_KEY);
  }
  setSessionUserId(matchedUser.id);
  return { user: matchedUser };
}

/** Reset password for a locally registered standalone account */
export function resetLocalPassword(
  email: string,
  newPassword: string,
): { ok: boolean; error?: string } {
  const cleanEmail = email.trim().toLowerCase();
  const cleanPw = newPassword.trim();
  if (!cleanEmail || cleanPw.length < 4) {
    return { ok: false, error: '이메일과 4자 이상의 새 비밀번호를 입력해 주세요.' };
  }
  const db = loadRealDatabase();
  const user = db.users.find((u) => u.email.trim().toLowerCase() === cleanEmail);
  if (!user) {
    return { ok: false, error: '해당 이메일로 가입된 계정을 찾을 수 없습니다.' };
  }
  user.password = cleanPw;
  saveRealDatabase(db);
  return { ok: true };
}

/** Explicit opt-in demo login (strictly isolated in DEMO_STORAGE_KEY — NEVER deletes real accounts!) */
export function loginDemoAccount(demoUserId: string): { user?: User; error?: string } {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(DEMO_MODE_KEY, '1');
  }
  const seeded = createSeedDatabase();
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(seeded));
  }
  const found = seeded.users.find((u) => u.id === demoUserId) ?? seeded.users[0];
  if (!found) return { error: '체험 계정을 찾을 수 없습니다.' };
  setSessionUserId(found.id);
  return { user: found };
}

export function logoutAccount(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(DEMO_MODE_KEY);
  }
  setSessionUserId(null);
}

export function requestGradeVerification(userId: string, note: string): User | undefined {
  return mutateDatabase((db) => {
    const user = db.users.find((u) => u.id === userId);
    if (!user) return undefined;
    user.verificationRequested = true;
    user.verificationNote = note.trim() || '크루 등급 인증을 신청합니다.';
    return user;
  }).result;
}

/** Officer elevation code for real club President/Managers (GRC-PRESIDENT / GRC-MANAGER) */
export function claimOfficerRoleByCode(
  userId: string,
  code: string,
): { user?: User; error?: string } {
  const clean = code.trim().toUpperCase();
  let nextRole: StaffRole | null = null;
  if (clean === 'GRC-PRESIDENT' || clean === 'GRC-회장') nextRole = 'president';
  else if (clean === 'GRC-MANAGER' || clean === 'GRC-매니저') nextRole = 'manager';

  if (!nextRole) {
    return { error: '운영진 인증 코드가 올바르지 않습니다. (예: GRC-MANAGER 또는 GRC-PRESIDENT)' };
  }

  const { result } = mutateDatabase((db) => {
    const user = db.users.find((u) => u.id === userId);
    if (!user) return undefined;
    user.staffRole = nextRole!;
    return user;
  });
  return result ? { user: result } : { error: '계정을 찾을 수 없습니다.' };
}

export function updateMemberGradeAndRole(params: {
  actorId: string;
  targetUserId: string;
  shoeGrade?: ShoeGrade;
  staffRole?: StaffRole;
}): { user?: User; error?: string } {
  const db = loadDatabase();
  const actor = db.users.find((u) => u.id === params.actorId);
  const target = db.users.find((u) => u.id === params.targetUserId);
  if (!actor || !target) return { error: '회원을 찾을 수 없습니다.' };

  if (actor.staffRole !== 'president' && actor.staffRole !== 'manager') {
    return { error: '매니저 또는 회장 계급만 회원 등급 인증/변경이 가능합니다.' };
  }
  if (params.staffRole && actor.staffRole !== 'president') {
    return { error: '매니저/회장 계급 임명은 회장만 변경할 수 있습니다.' };
  }

  if (params.shoeGrade) {
    target.shoeGrade = params.shoeGrade;
    target.verificationRequested = false;
    target.verifiedAt = new Date().toISOString();
  }
  if (params.staffRole) {
    target.staffRole = params.staffRole;
  }
  saveDatabase(db);
  return { user: target };
}

export function updateUserWatchProfile(params: {
  userId: string;
  watchBrand: WatchBrand;
  watchModel?: string;
  watchConnected?: boolean;
}): User | undefined {
  return mutateDatabase((db) => {
    const u = db.users.find((x) => x.id === params.userId);
    if (!u) return undefined;
    u.watchBrand = params.watchBrand;
    u.watchModel = params.watchModel || WATCH_META[params.watchBrand].defaultModel;
    u.watchConnected = params.watchConnected ?? u.watchConnected;
    if (params.watchConnected) {
      u.lastWatchSyncAt = new Date().toISOString();
    }
    return u;
  }).result;
}

export function createWeeklyRace(params: {
  title: string;
  locationName: string;
  startMode?: RaceStartMode;
  createdBy: string;
}): Race {
  return mutateDatabase((db) => {
    const maxWeek = db.races.reduce((m, r) => Math.max(m, r.weekNumber), 0);
    const race: Race = {
      id: `race_${Date.now()}`,
      title: params.title.trim(),
      weekNumber: maxWeek + 1,
      raceDate: new Date().toISOString().slice(0, 10),
      locationName: params.locationName.trim() || '구미 낙동강 체육공원 출발선',
      startMode: params.startMode || 'hybrid',
      status: 'open',
      createdBy: params.createdBy,
    };
    db.races.unshift(race);
    return race;
  }).result;
}

export function raceAction(
  raceId: string,
  payload:
    | { action: 'gun_start' }
    | { action: 'checkin'; userId: string; category: RaceCategory }
    | { action: 'start_individual'; userId: string; category: RaceCategory }
    | {
        action: 'progress';
        userId: string;
        distanceKm: number;
        paceSec: number;
        hr?: number;
        cadence?: number;
      }
    | {
        action: 'finish_entry';
        userId: string;
        category: RaceCategory;
        measuredDistanceKm: number;
        netElapsedMs: number;
        avgHr?: number;
        maxHr?: number;
        avgCadence?: number;
        routePoints: RoutePoint[];
        splits: WorkoutSplit[];
      },
): { entry?: RaceEntry; workout?: Workout; race?: Race } {
  return mutateDatabase((db) => {
    let race = db.races.find((r) => r.id === raceId);
    const nowIso = new Date().toISOString();

    if (!race) {
      race = {
        id: raceId || `race_${Date.now()}`,
        title: `GRC 주간 5K / 10K 대회 (${nowIso.slice(0, 10)})`,
        weekNumber: 1,
        raceDate: nowIso.slice(0, 10),
        locationName: '구미 낙동강 체육공원 출발선',
        startMode: 'hybrid',
        status: 'open',
        createdBy: 'userId' in payload ? payload.userId : 'system',
      };
      db.races.unshift(race);
    }

    if (payload.action === 'gun_start') {
      race.status = 'running';
      race.gunStartedAt = nowIso;
      for (const e of db.raceEntries) {
        if (e.raceId === race.id && e.status === 'checked_in') {
          e.status = 'running';
          e.startedAt = nowIso;
          e.updatedAt = nowIso;
        }
      }
      return { race };
    }

    if (payload.action === 'checkin') {
      const user = db.users.find((u) => u.id === payload.userId);
      const prevBest = payload.category === '5K' ? user?.pb5kMs : user?.pb10kMs;
      let entry = db.raceEntries.find((e) => e.raceId === race.id && e.userId === payload.userId);
      if (entry) {
        entry.category = payload.category;
        entry.status = 'checked_in';
        entry.measuredDistanceKm = 0;
        entry.reviewReason = undefined;
        entry.updatedAt = nowIso;
      } else {
        entry = {
          id: `re_${Date.now()}`,
          raceId: race.id,
          userId: payload.userId,
          category: payload.category,
          status: 'checked_in',
          measuredDistanceKm: 0,
          currentPaceSec: 0,
          isPb: false,
          previousBestMs: prevBest,
          updatedAt: nowIso,
        };
        db.raceEntries.push(entry);
      }
      return { entry, race };
    }

    if (payload.action === 'start_individual') {
      if (race.status === 'open') {
        race.status = 'running';
        if (!race.gunStartedAt) race.gunStartedAt = nowIso;
      }
      const user = db.users.find((u) => u.id === payload.userId);
      const prevBest = payload.category === '5K' ? user?.pb5kMs : user?.pb10kMs;
      let entry = db.raceEntries.find((e) => e.raceId === race.id && e.userId === payload.userId);
      if (!entry) {
        entry = {
          id: `re_${Date.now()}`,
          raceId: race.id,
          userId: payload.userId,
          category: payload.category,
          status: 'running',
          startedAt: nowIso,
          measuredDistanceKm: 0,
          currentPaceSec: 0,
          isPb: false,
          previousBestMs: prevBest,
          updatedAt: nowIso,
        };
        db.raceEntries.push(entry);
      } else {
        entry.category = payload.category;
        entry.status = 'running';
        entry.startedAt = nowIso;
        entry.finishedAt = undefined;
        entry.measuredDistanceKm = 0;
        entry.reviewReason = undefined;
        entry.updatedAt = nowIso;
      }
      return { entry, race };
    }

    if (payload.action === 'progress') {
      const entry = db.raceEntries.find((e) => e.raceId === race.id && e.userId === payload.userId);
      if (entry && entry.status === 'running') {
        entry.measuredDistanceKm = payload.distanceKm;
        entry.currentPaceSec = payload.paceSec;
        if (payload.hr) entry.currentHr = payload.hr;
        if (payload.cadence) entry.currentCadence = payload.cadence;
        entry.updatedAt = nowIso;
      }
      return { entry };
    }

    const user = db.users.find((u) => u.id === payload.userId);
    const prevBest = payload.category === '5K' ? user?.pb5kMs : user?.pb10kMs;
    const evaluation = evaluateRaceFinish({
      category: payload.category,
      measuredDistanceKm: payload.measuredDistanceKm,
      elapsedMs: payload.netElapsedMs,
      previousBestMs: prevBest,
    });
    const gunElapsedMs = race.gunStartedAt
      ? Math.max(payload.netElapsedMs, Date.now() - new Date(race.gunStartedAt).getTime())
      : payload.netElapsedMs;

    const splits =
      payload.splits.length > 0 ? payload.splits : computeSplitsFromRoute(payload.routePoints);
    const durationSec = Math.max(1, Math.round(payload.netElapsedMs / 1000));
    const avgPaceSec =
      payload.measuredDistanceKm > 0.05 ? Math.round(durationSec / payload.measuredDistanceKm) : 0;

    const hrZonesSec: [number, number, number, number, number] =
      payload.routePoints.length >= 2 && payload.routePoints.some((p) => p.hr)
        ? computeHrZones(payload.routePoints, user?.maxHr ?? 190)
        : [0, 0, 0, 0, 0];

    const workout: Workout = {
      id: `w_race_${Date.now()}`,
      userId: payload.userId,
      sportType: 'running',
      title: `${race.title} (${payload.category})`,
      source: user?.watchConnected ? 'watch_sync' : 'app_gps',
      deviceLabel: user?.watchModel || 'Android GPS',
      startedAt: new Date(Date.now() - payload.netElapsedMs).toISOString(),
      durationSec,
      distanceKm: Number(payload.measuredDistanceKm.toFixed(2)),
      avgPaceSec,
      avgHr: payload.avgHr,
      maxHr: payload.maxHr,
      avgCadence: payload.avgCadence,
      elevationGainM:
        payload.routePoints.length > 1 ? calculateElevationGain(payload.routePoints) : 0,
      calories: Math.round(payload.measuredDistanceKm * 68),
      steps: Math.round(payload.measuredDistanceKm * 1080),
      hrZonesSec,
      splits,
      routePoints: payload.routePoints,
      raceId: race.id,
      raceCategory: payload.category,
    };
    db.workouts.unshift(workout);

    if (evaluation.status === 'finished' && evaluation.isPb && user) {
      if (payload.category === '5K') user.pb5kMs = payload.netElapsedMs;
      else user.pb10kMs = payload.netElapsedMs;
    }

    let entry = db.raceEntries.find((e) => e.raceId === race.id && e.userId === payload.userId);
    if (!entry) {
      entry = {
        id: `re_${Date.now()}`,
        raceId: race.id,
        userId: payload.userId,
        category: payload.category,
        status: evaluation.status,
        startedAt: workout.startedAt,
        finishedAt: nowIso,
        gunElapsedMs,
        netElapsedMs: payload.netElapsedMs,
        measuredDistanceKm: workout.distanceKm,
        currentPaceSec: avgPaceSec,
        currentHr: payload.avgHr,
        currentCadence: payload.avgCadence,
        isPb: evaluation.isPb,
        previousBestMs: prevBest,
        reviewReason: evaluation.reviewReason,
        workoutId: workout.id,
        updatedAt: nowIso,
      };
      db.raceEntries.push(entry);
    } else {
      entry.category = payload.category;
      entry.status = evaluation.status;
      entry.finishedAt = nowIso;
      entry.gunElapsedMs = gunElapsedMs;
      entry.netElapsedMs = payload.netElapsedMs;
      entry.measuredDistanceKm = workout.distanceKm;
      entry.currentPaceSec = avgPaceSec;
      entry.currentHr = payload.avgHr;
      entry.currentCadence = payload.avgCadence;
      entry.isPb = evaluation.isPb;
      entry.reviewReason = evaluation.reviewReason;
      entry.workoutId = workout.id;
      entry.updatedAt = nowIso;
    }
    return { entry, workout, race };
  }).result;
}

export function addWorkoutRecord(params: {
  id?: string;
  userId: string;
  sportType: SportType;
  title: string;
  source: WorkoutSource;
  deviceLabel?: string;
  startedAt?: string;
  durationSec: number;
  distanceKm: number;
  avgHr?: number;
  maxHr?: number;
  avgCadence?: number;
  elevationGainM?: number;
  calories?: number;
  steps?: number;
  hrZonesSec?: [number, number, number, number, number];
  splits?: WorkoutSplit[];
  routePoints?: RoutePoint[];
  weightNotes?: WeightNotes;
  shareToFeed?: boolean;
  caption?: string;
  photoUrl?: string;
}): Workout {
  return mutateDatabase((db) => {
    if (params.id) {
      const existing = db.workouts.find((w) => w.id === params.id);
      if (existing) return existing;
    }

    const user = db.users.find((u) => u.id === params.userId);
    const distanceKm = params.sportType === 'weight' ? 0 : Math.max(0, params.distanceKm);
    const avgPaceSec =
      params.sportType === 'weight' || distanceKm <= 0.05
        ? 0
        : Math.round(params.durationSec / distanceKm);

    const routePoints =
      params.routePoints && params.routePoints.length >= 2
        ? params.routePoints
        : params.source === 'manual' && params.sportType !== 'weight' && distanceKm >= 0.5 && isDemoMode()
          ? generateGumiNakdongRoute({
              targetKm: distanceKm,
              avgPaceSec: avgPaceSec || 310,
              baseHr: params.avgHr || 154,
              baseCadence: params.avgCadence || (params.sportType === 'walking' ? 118 : 174),
              startTs: Date.now() - params.durationSec * 1000,
              seedOffset: db.workouts.length + 2,
              isTrail: params.sportType === 'trail',
            })
          : [];

    const splits =
      params.splits && params.splits.length > 0
        ? params.splits
        : routePoints.length >= 2
          ? computeSplitsFromRoute(routePoints)
          : [];

    const hrZonesSec: [number, number, number, number, number] =
      params.hrZonesSec && params.hrZonesSec.length === 5
        ? params.hrZonesSec
        : routePoints.length >= 2 && routePoints.some((p) => p.hr)
          ? computeHrZones(routePoints, user?.maxHr ?? 190)
          : [0, 0, 0, 0, 0];

    const created: Workout = {
      id: params.id || `w_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      userId: params.userId,
      sportType: params.sportType,
      title: params.title.trim() || '오늘의 운동',
      source: params.source,
      deviceLabel: params.deviceLabel || user?.watchModel,
      startedAt: params.startedAt || new Date().toISOString(),
      durationSec: params.durationSec,
      distanceKm: Number(distanceKm.toFixed(2)),
      avgPaceSec,
      avgHr: params.avgHr,
      maxHr: params.maxHr,
      avgCadence: params.avgCadence,
      elevationGainM: params.elevationGainM ?? 0,
      calories:
        params.calories ||
        (params.sportType === 'weight'
          ? Math.round((params.durationSec / 60) * 6.5)
          : Math.round(distanceKm * 66)),
      steps: params.steps,
      hrZonesSec,
      splits,
      routePoints,
      weightNotes: params.sportType === 'weight' ? params.weightNotes : undefined,
    };

    db.workouts.unshift(created);
    if (user && params.source !== 'manual') {
      user.watchConnected = true;
      user.lastWatchSyncAt = new Date().toISOString();
    }

    if (params.shareToFeed) {
      db.feedPosts.unshift({
        id: `post_${Date.now()}`,
        userId: params.userId,
        workoutId: created.id,
        caption: params.caption?.trim() || `${created.title} 완료! 💪`,
        photoUrl: params.photoUrl,
        showRouteOverlay: routePoints.length >= 2,
        reactions: { fire: [], clap: [], muscle: [], heart: [] },
        createdAt: new Date().toISOString(),
      });
    }

    return created;
  }).result;
}

export function createFeedPost(params: {
  userId: string;
  workoutId?: string;
  caption: string;
  photoUrl?: string;
  showRouteOverlay?: boolean;
}): FeedPost {
  return mutateDatabase((db) => {
    const post: FeedPost = {
      id: `post_${Date.now()}`,
      userId: params.userId,
      workoutId: params.workoutId,
      caption: params.caption.trim(),
      photoUrl: params.photoUrl,
      showRouteOverlay: params.showRouteOverlay !== false,
      reactions: { fire: [], clap: [], muscle: [], heart: [] },
      createdAt: new Date().toISOString(),
    };
    db.feedPosts.unshift(post);
    return post;
  }).result;
}

export function toggleFeedReaction(postId: string, userId: string, emoji: ReactionType): void {
  mutateDatabase((db) => {
    const post = db.feedPosts.find((p) => p.id === postId);
    if (!post) return;
    const list = post.reactions[emoji] ?? [];
    post.reactions[emoji] = list.includes(userId)
      ? list.filter((id) => id !== userId)
      : [...list, userId];
  });
}

export function addCommentRecord(params: {
  postId?: string;
  workoutId?: string;
  authorId: string;
  commentType: CommentType;
  metricTag?: string;
  body: string;
}): Comment {
  return mutateDatabase((db) => {
    const comment: Comment = {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      postId: params.postId,
      workoutId: params.workoutId,
      authorId: params.authorId,
      commentType: params.commentType,
      metricTag: params.metricTag,
      body: params.body.trim(),
      createdAt: new Date().toISOString(),
    };
    db.comments.push(comment);
    return comment;
  }).result;
}
