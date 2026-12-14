'use client';

import {
  APP_VERSION,
  compareSemver,
  GITHUB_RELEASES_API,
  GITHUB_RELEASES_PAGE,
} from '../app-config';
import type { AppUpdateInfo, SportType, WatchBrand } from '../types';
import { WATCH_META } from '../format';

export interface HealthConnectWorkoutDto {
  id: string;
  sportType: SportType;
  title: string;
  startedAt: string;
  durationSec: number;
  distanceKm: number;
  avgHr?: number;
  maxHr?: number;
  calories?: number;
  steps?: number;
  sourceApp?: string;
}

export interface HealthConnectSyncResponse {
  status: 'synced' | 'permission_required' | 'unavailable' | 'empty' | 'error';
  message: string;
  daysScanned?: number;
  workouts: HealthConnectWorkoutDto[];
}

interface NativePluginBridge {
  getInstalledVersion?: () => Promise<{ versionName: string; versionCode: number }>;
  downloadAndInstallApk?: (opts: { url: string; fileName: string }) => Promise<{ started: boolean; message?: string }>;
  checkWatchApps?: () => Promise<{
    healthConnectInstalled: boolean;
    garminInstalled: boolean;
    samsungHealthInstalled: boolean;
    galaxyWearableInstalled: boolean;
    stravaInstalled: boolean;
  }>;
  openCompanionApp?: (opts: { packageName: string }) => Promise<{ opened: boolean }>;
  openHealthConnectSettings?: () => Promise<{ opened: boolean }>;
  readHealthConnectWorkouts?: (opts: { days: number }) => Promise<HealthConnectSyncResponse>;
}

function getCapacitorNativePlugin(): NativePluginBridge | null {
  if (typeof window === 'undefined') return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cap = (window as any).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap?.Plugins?.ConnectGrcNative ?? null;
}

export function isAndroidNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cap = (window as any).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export async function getInstalledAppVersion(): Promise<string> {
  const native = getCapacitorNativePlugin();
  if (native?.getInstalledVersion) {
    try {
      const info = await native.getInstalledVersion();
      if (info?.versionName) return info.versionName;
    } catch {
      // fall back to bundled version
    }
  }
  return APP_VERSION;
}

/** Check latest GitHub Release tag and locate the attached .apk asset */
export async function checkForAppUpdate(): Promise<AppUpdateInfo> {
  const currentVersion = await getInstalledAppVersion();

  try {
    const res = await fetch(GITHUB_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });

    if (!res.ok) {
      return {
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        releaseName: `v${currentVersion}`,
        releaseNotes: '현재 최신 버전을 사용 중입니다.',
        releasePageUrl: GITHUB_RELEASES_PAGE,
      };
    }

    const data = await res.json();
    const tagName = String(data.tag_name || `v${currentVersion}`);
    const latestVersion = tagName.replace(/^v/i, '');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const apkAsset = Array.isArray(data.assets)
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        data.assets.find((a: any) => String(a.name || '').toLowerCase().endsWith('.apk'))
      : undefined;

    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;

    return {
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseName: String(data.name || tagName),
      releaseNotes: String(data.body || '최신 ConnectGRC 안드로이드 업데이트입니다.'),
      publishedAt: data.published_at,
      apkDownloadUrl: apkAsset?.browser_download_url,
      apkFileName: apkAsset?.name || `ConnectGRC-v${latestVersion}.apk`,
      apkSizeBytes: apkAsset?.size,
      releasePageUrl: data.html_url || GITHUB_RELEASES_PAGE,
    };
  } catch {
    return {
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseName: `v${currentVersion}`,
      releaseNotes: '네트워크 연결을 확인한 뒤 다시 시도해 주세요.',
      releasePageUrl: GITHUB_RELEASES_PAGE,
    };
  }
}

export async function installApkUpdate(info: AppUpdateInfo): Promise<{ ok: boolean; message: string }> {
  const url = info.apkDownloadUrl;
  if (!url) {
    return { ok: false, message: '업데이트 설치 파일이 아직 준비되지 않았습니다.' };
  }
  const fileName = info.apkFileName || `ConnectGRC-v${info.latestVersion}.apk`;

  const native = getCapacitorNativePlugin();
  if (native?.downloadAndInstallApk) {
    try {
      const res = await native.downloadAndInstallApk({ url, fileName });
      return {
        ok: Boolean(res?.started),
        message:
          res?.message || 'APK 다운로드를 시작했습니다. 완료되면 안드로이드 설치 화면이 열립니다.',
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'APK 다운로드 시작 실패',
      };
    }
  }

  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  return {
    ok: true,
    message: '브라우저에서 업데이트 APK 다운로드를 시작했습니다.',
  };
}

export interface WatchAppEnvironment {
  isNativeAndroid: boolean;
  healthConnectInstalled: boolean;
  garminInstalled: boolean;
  samsungHealthInstalled: boolean;
  galaxyWearableInstalled: boolean;
  stravaInstalled: boolean;
}

export async function detectWatchCompanionApps(): Promise<WatchAppEnvironment> {
  const native = getCapacitorNativePlugin();
  if (native?.checkWatchApps) {
    try {
      const res = await native.checkWatchApps();
      return { isNativeAndroid: true, ...res };
    } catch {
      // fall through
    }
  }
  return {
    isNativeAndroid: false,
    healthConnectInstalled: false,
    garminInstalled: false,
    samsungHealthInstalled: false,
    galaxyWearableInstalled: false,
    stravaInstalled: false,
  };
}

/** Read REAL workouts from Android Health Connect (last N days, default 30 days). Never fabricates fake records! */
export async function syncRealHealthConnectWorkouts(days = 30): Promise<HealthConnectSyncResponse> {
  const native = getCapacitorNativePlugin();
  if (!native?.readHealthConnectWorkouts) {
    return {
      status: 'unavailable',
      message:
        'Android APK 앱 환경에서 실행 시 단말의 Health Connect(가민 Connect · 삼성헬스 연동 데이터, 최근 30일)를 직접 읽어옵니다. 웹 미리보기에서는 .GPX/.TCX 파일 업로드 또는 수동 등록을 사용해 주세요.',
      daysScanned: days,
      workouts: [],
    };
  }

  try {
    const res = await native.readHealthConnectWorkouts({ days });
    return {
      status: res?.status || 'empty',
      message: res?.message || 'Health Connect 동기화 완료',
      daysScanned: res?.daysScanned ?? days,
      workouts: Array.isArray(res?.workouts) ? res.workouts : [],
    };
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? `Health Connect 읽기 오류: ${err.message}`
          : 'Health Connect 데이터를 읽는 중 오류가 발생했습니다.',
      daysScanned: days,
      workouts: [],
    };
  }
}

export async function launchWatchCompanionApp(brand: WatchBrand): Promise<boolean> {
  const pkg = WATCH_META[brand]?.androidPackage;
  const native = getCapacitorNativePlugin();
  if (native?.openCompanionApp && pkg) {
    try {
      const res = await native.openCompanionApp({ packageName: pkg });
      return Boolean(res?.opened);
    } catch {
      return false;
    }
  }
  return false;
}

export async function openHealthConnectHub(): Promise<boolean> {
  const native = getCapacitorNativePlugin();
  if (native?.openHealthConnectSettings) {
    try {
      const res = await native.openHealthConnectSettings();
      return Boolean(res?.opened);
    } catch {
      return false;
    }
  }
  return false;
}
