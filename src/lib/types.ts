export type SportType = 'running' | 'trail' | 'walking' | 'weight';
export type WatchBrand =
  | 'garmin'
  | 'samsung'
  | 'apple'
  | 'coros_polar'
  | 'xiaomi_amazfit'
  | 'none';

/** Runner shoe grade progression: 짚신 -> 운동화 -> 조깅화 -> 레이싱화 */
export type ShoeGrade = 'straw_sandal' | 'sneakers' | 'jogging_shoe' | 'racing_shoe';

/** Separate leadership/staff rank: 회장, 매니저, 일반회원 */
export type StaffRole = 'president' | 'manager' | 'member';

export type RaceCategory = '5K' | '10K';
export type RaceStartMode = 'gun_sync' | 'individual' | 'hybrid';
export type RaceStatus = 'open' | 'countdown' | 'running' | 'finished';
export type RaceEntryStatus = 'checked_in' | 'running' | 'finished' | 'needs_review';
export type WorkoutSource =
  | 'watch_sync'
  | 'health_connect'
  | 'ble_watch'
  | 'app_gps'
  | 'gpx_import'
  | 'tcx_import'
  | 'fit_import'
  | 'manual';
export type ReactionType = 'fire' | 'clap' | 'muscle' | 'heart';
export type CommentType = 'cheer' | 'advice';

export interface User {
  id: string;
  email: string;
  password: string; // Stored locally for demo/standalone auth; replaced by Supabase Auth in cloud mode
  name: string;
  nickname: string;
  clubName: string; // e.g., "GRC (구미 러닝 크루)"
  avatarInitials: string;
  avatarColor: string;
  watchBrand: WatchBrand;
  watchModel?: string;
  watchConnected?: boolean;
  lastWatchSyncAt?: string;
  shoeGrade: ShoeGrade;
  staffRole: StaffRole;
  verificationRequested?: boolean;
  verificationNote?: string;
  verifiedAt?: string;
  restingHr: number;
  maxHr: number;
  weeklyGoalKm: number;
  pb5kMs?: number;
  pb10kMs?: number;
  createdAt: string;
}

export interface RoutePoint {
  lat: number;
  lng: number;
  ele?: number;
  hr?: number;
  cad?: number;
  ts: number; // Unix ms
  accuracy?: number;
}

export interface WorkoutSplit {
  km: number;
  paceSec: number;
  avgHr?: number;
  avgCadence?: number;
  eleDiffM?: number;
}

export interface WeightNotes {
  muscleGroups: string[];
  totalSets: number;
  summary: string;
}

export interface Workout {
  id: string;
  userId: string;
  sportType: SportType;
  title: string;
  source: WorkoutSource;
  deviceLabel?: string;
  startedAt: string; // ISO string
  durationSec: number;
  distanceKm: number;
  avgPaceSec: number; // sec per km (0 for weight)
  avgHr?: number;
  maxHr?: number;
  avgCadence?: number; // spm
  elevationGainM: number;
  calories: number;
  steps?: number;
  hrZonesSec: [number, number, number, number, number]; // Z1..Z5 seconds
  splits: WorkoutSplit[];
  routePoints: RoutePoint[];
  weightNotes?: WeightNotes;
  raceId?: string;
  raceCategory?: RaceCategory;
}

export interface Race {
  id: string;
  title: string;
  weekNumber: number;
  raceDate: string; // YYYY-MM-DD
  locationName: string;
  startMode: RaceStartMode;
  status: RaceStatus;
  gunStartedAt?: string; // ISO string
  createdBy: string;
}

export interface RaceEntry {
  id: string;
  raceId: string;
  userId: string;
  category: RaceCategory;
  status: RaceEntryStatus;
  startedAt?: string;
  finishedAt?: string;
  gunElapsedMs?: number;
  netElapsedMs?: number;
  measuredDistanceKm: number;
  currentPaceSec: number;
  currentHr?: number;
  currentCadence?: number;
  isPb: boolean;
  previousBestMs?: number;
  reviewReason?: string;
  workoutId?: string;
  updatedAt: string;
}

export interface FeedPost {
  id: string;
  userId: string;
  workoutId?: string;
  caption: string;
  photoUrl?: string;
  showRouteOverlay: boolean;
  reactions: Record<ReactionType, string[]>; // userId[]
  createdAt: string;
}

export interface Comment {
  id: string;
  postId?: string;
  workoutId?: string;
  authorId: string;
  commentType: CommentType;
  metricTag?: string;
  body: string;
  createdAt: string;
}

export interface DatabaseState {
  users: User[];
  races: Race[];
  raceEntries: RaceEntry[];
  workouts: Workout[];
  feedPosts: FeedPost[];
  comments: Comment[];
}

export interface CoachingInsight {
  level: 'positive' | 'tip' | 'caution';
  title: string;
  detail: string;
  metricTag: string;
}

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  releaseNotes: string;
  publishedAt?: string;
  apkDownloadUrl?: string;
  apkFileName?: string;
  apkSizeBytes?: number;
  releasePageUrl: string;
}
