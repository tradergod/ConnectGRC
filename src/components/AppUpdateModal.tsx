'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { checkForAppUpdate, installApkUpdate, isAndroidNativeApp } from '@/lib/native/bridge';
import type { AppUpdateInfo } from '@/lib/types';
import { APP_VERSION, GITHUB_OWNER, GITHUB_REPO } from '@/lib/app-config';

export function AppUpdateModal({ onClose }: { onClose: () => void }) {
  const [checking, setChecking] = useState(true);
  const [info, setInfo] = useState<AppUpdateInfo | null>(null);
  const [installMsg, setInstallMsg] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  async function runCheck() {
    setChecking(true);
    setInstallMsg(null);
    const res = await checkForAppUpdate();
    setInfo(res);
    setChecking(false);
  }

  useEffect(() => {
    runCheck();
  }, []);

  async function handleInstallUpdate() {
    if (!info) return;
    setInstalling(true);
    try {
      const res = await installApkUpdate(info);
      setInstallMsg(res.message);
    } finally {
      setInstalling(false);
    }
  }

  const sizeMb = info?.apkSizeBytes
    ? `${(info.apkSizeBytes / (1024 * 1024)).toFixed(1)} MB`
    : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
      <div className="w-full max-w-[430px] rounded-3xl bg-white p-5 text-slate-900 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-[#CCFF00]">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black">ConnectGRC 앱 업데이트</h2>
              <p className="text-[10px] text-slate-500">
                GitHub Releases · {GITHUB_OWNER}/{GITHUB_REPO}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-1.5 text-slate-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Version Comparison Box */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 text-center">
          <div>
            <div className="text-[10px] font-bold text-slate-400">현재 설치 버전</div>
            <div className="mt-0.5 text-base font-black text-slate-900">
              v{info?.currentVersion || APP_VERSION}
            </div>
          </div>
          <div className="border-l border-slate-200">
            <div className="text-[10px] font-bold text-slate-400">서버 최신 APK</div>
            <div className="mt-0.5 text-base font-black text-[#FF4D2E]">
              {checking ? '확인중...' : `v${info?.latestVersion || APP_VERSION}`}
            </div>
          </div>
        </div>

        {/* Status Card */}
        {!checking && info && (
          <div className="mt-3 space-y-3">
            {info.hasUpdate ? (
              <div className="rounded-2xl border border-orange-200 bg-orange-50 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#FF4D2E]">
                  <Sparkles className="h-4 w-4" />
                  <span>새 APK 버전이 출시되었습니다! ({info.releaseName})</span>
                </div>
                <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-700">
                  {info.releaseNotes}
                </p>
                {sizeMb && (
                  <div className="mt-2 text-[10px] font-bold text-slate-500">
                    파일명: {info.apkFileName} ({sizeMb})
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-black text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>현재 최신 버전을 사용 중입니다.</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-emerald-900/80">
                  {info.releaseNotes}
                </p>
              </div>
            )}

            {installMsg && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900">
                📥 {installMsg}
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2">
              {(info.hasUpdate || info.apkDownloadUrl) && (
                <button
                  type="button"
                  onClick={handleInstallUpdate}
                  disabled={installing}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF4D2E] py-3 text-xs font-black text-white shadow-md hover:bg-orange-600 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  <span>
                    {installing
                      ? 'APK 다운로드 중...'
                      : info.hasUpdate
                        ? isAndroidNativeApp()
                          ? `v${info.latestVersion} APK 바로 업데이트 설치`
                          : `v${info.latestVersion} APK 다운로드`
                        : `현재 릴리즈 APK (v${info.latestVersion}) 다시 다운로드`}
                  </span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={runCheck}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  업데이트 다시 확인
                </button>
                <a
                  href={info.releasePageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  GitHub Releases
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
