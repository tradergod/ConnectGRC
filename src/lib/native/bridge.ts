'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';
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
  avgCadence?: number;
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
  getInstalledVersion(): Promise<{ versionName: string; versionCode: number }>;
  downloadAndInstallApk(opts: {
    url: string;
    fileName: string;
  }): Promise<{ started: boolean; message?: string }>;
  checkWatchApps(): Promise<{
    healthConnectInstalled: boolean;
    garminInstalled: boolean;
    samsungHealthInstalled: boolean;
    galaxyWearableInstalled: boolean;
    stravaInstalled: boolean;
  }>;
  openCompanionApp(opts: { packageName: string }): Promise<{ opened: boolean; message?: string }>;
  openHealthConnectSettings(): Promise<{ opened: boolean; message?: string }>;
  readHealthConnectWorkouts(opts: { days: number }): Promise<HealthConnectSyncResponse>;
}

// Official Capacitor v7+ plugin registration — guarantees native Java proxy binding inside APK!
const ConnectGrcNative = registerPlugin<NativePluginBridge>('ConnectGrcNative');

export function isAndroidNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function getInstalledAppVersion(): Promise<string> {
  if (isAndroidNativeApp()) {
    try {
      const info = await ConnectGrcNative.getInstalledVersion();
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

export async function installApkUpdate(
  info: AppUpdateInfo,
): Promise<{ ok: boolean; message: string }> {
  const url = info.apkDownloadUrl;
  if (!url) {
    return { ok: false, message: '업데이트 설치 파일이 아직 준비되지 않았습니다.' };
  }
  const fileName = info.apkFileName || `ConnectGRC-v${info.latestVersion}.apk`;

  if (isAndroidNativeApp()) {
    try {
      const res = await ConnectGrcNative.downloadAndInstallApk({ url, fileName });
      return {
        ok: Boolean(res?.started),
        message:
          res?.message ||
          'APK 다운로드를 시작했습니다. 완료되면 안드로이드 설치 화면이 열립니다.',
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
  if (isAndroidNativeApp()) {
    try {
      const res = await ConnectGrcNative.checkWatchApps();
      return { isNativeAndroid: true, ...res };
    } catch {
      return {
        isNativeAndroid: true,
        healthConnectInstalled: false,
        garminInstalled: false,
        samsungHealthInstalled: false,
        galaxyWearableInstalled: false,
        stravaInstalled: false,
      };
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

/** Read REAL workouts from Android Health Connect (last N days, default 30 days) */
export async function syncRealHealthConnectWorkouts(
  days = 30,
): Promise<HealthConnectSyncResponse> {
  if (!isAndroidNativeApp()) {
    return {
      status: 'unavailable',
      message:
        '현재 웹 브라우저 환경입니다. Android APK 앱에서 실행하면 단말의 Health Connect(가민 Connect · 삼성헬스 연동 기록, 최근 30일)를 직접 읽어옵니다. 웹에서는 .GPX/.TCX 파일 업로드 또는 수동 등록을 사용해 주세요.',
      daysScanned: days,
      workouts: [],
    };
  }

  try {
    const res = await ConnectGrcNative.readHealthConnectWorkouts({ days });
    return {
      status: res?.status || 'empty',
      message: res?.message || 'Health Connect 동기화가 완료되었습니다.',
      daysScanned: res?.daysScanned ?? days,
      workouts: Array.isArray(res?.workouts) ? res.workouts : [],
    };
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? `Health Connect 동기화 오류: ${err.message}`
          : 'Health Connect 데이터를 읽는 중 오류가 발생했습니다.',
      daysScanned: days,
      workouts: [],
    };
  }
}

export async function launchWatchCompanionApp(
  brand: WatchBrand,
): Promise<{ opened: boolean; message: string }> {
  const meta = WATCH_META[brand];
  if (!isAndroidNativeApp()) {
    return {
      opened: false,
      message: `Android 앱에서 설치된 ${meta.companionApp} 앱을 바로 열 수 있습니다.`,
    };
  }
  if (!meta.androidPackage) {
    return { opened: false, message: '등록된 외부 워치 동반 앱이 없습니다.' };
  }
  try {
    const res = await ConnectGrcNative.openCompanionApp({ packageName: meta.androidPackage });
    return {
      opened: Boolean(res?.opened),
      message:
        res?.message ||
        (res?.opened
          ? `${meta.companionApp} 앱을 열었습니다.`
          : `${meta.companionApp} 앱이 휴대폰에 설치되어 있지 않습니다.`),
    };
  } catch (err) {
    return {
      opened: false,
      message: err instanceof Error ? err.message : `${meta.companionApp} 실행 실패`,
    };
  }
}

export async function openHealthConnectHub(): Promise<{ opened: boolean; message: string }> {
  if (!isAndroidNativeApp()) {
    return {
      opened: false,
      message: 'Android 단말의 [설정 → 보안 및 개인정보 보호 → 개인정보 보호 → 헬스 커넥트]에서 연동을 확인할 수 있습니다.',
    };
  }
  try {
    const res = await ConnectGrcNative.openHealthConnectSettings();
    return {
      opened: Boolean(res?.opened),
      message:
        res?.message ||
        (res?.opened
          ? 'Android Health Connect 설정 화면을 열었습니다.'
          : 'Health Connect 화면을 열 수 없습니다. 안드로이드 설정에서 "헬스 커넥트"를 검색해 주세요.'),
    };
  } catch (err) {
    return {
      opened: false,
      message: err instanceof Error ? err.message : 'Health Connect 설정 열기 실패',
    };
  }
}
