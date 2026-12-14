'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Award,
  DownloadCloud,
  Flame,
  GitCompareArrows,
  LogOut,
  ShieldCheck,
  Timer,
  Trophy,
  Watch,
  X,
} from 'lucide-react';
import { useConnectGrc } from './ConnectGrcProvider';
import { AuthOnboardingScreen } from './AuthOnboardingScreen';
import { AppUpdateModal } from './AppUpdateModal';
import { ShoeGradeBadge, StaffRoleBadge } from './GradeBadges';
import {
  SHOE_GRADE_META,
  SHOE_GRADE_ORDER,
  STAFF_ROLE_META,
  WATCH_META,
} from '@/lib/format';
import {
  claimOfficerRoleByCode,
  requestGradeVerification,
  updateMemberGradeAndRole,
} from '@/lib/client-api';
import { APP_VERSION } from '@/lib/app-config';
import type { ShoeGrade, StaffRole } from '@/lib/types';

const NAV_ITEMS = [
  { href: '/', label: '현황판', desc: '실시간 순위 & 크루 기록', icon: Trophy },
  { href: '/feed', label: '크루피드', desc: '사진 인증 & 응원', icon: Flame },
  { href: '/race', label: '대회측정', desc: '5K/10K 무칩 Start/End', icon: Timer, primary: true },
  { href: '/compare', label: '지표비교', desc: '심박·케이던스 분석', icon: GitCompareArrows },
  { href: '/workouts', label: '워치·등록', desc: '가민·삼성 연동 & 입력', icon: Watch },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    db,
    demoMode,
    loading,
    isAuthenticated,
    currentUser,
    setCurrentUserId,
    logout,
    refresh,
    isDarkRaceMode,
  } = useConnectGrc();

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [verifyNote, setVerifyNote] = useState('');
  const [officerCode, setOfficerCode] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1020] text-white">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF4D2E] text-sm font-black">
            GRC
          </div>
          <p className="mt-2 text-xs text-slate-400">ConnectGRC 로딩중...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <AuthOnboardingScreen />;
  }

  const isRaceDark = pathname.startsWith('/race') && isDarkRaceMode;
  const staffMeta = STAFF_ROLE_META[currentUser.staffRole];
  const pendingVerifications = (db?.users ?? []).filter((u) => u.verificationRequested);

  async function handleRequestVerification(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return;
    requestGradeVerification(currentUser.id, verifyNote);
    setVerifyNote('');
    setGradeFeedback('크루 인증 신청이 접수되었습니다. 매니저 또는 회장이 확인 후 승급해 드립니다!');
    await refresh();
  }

  async function handleApproveMember(targetUserId: string, shoeGrade: ShoeGrade) {
    if (!currentUser) return;
    const res = updateMemberGradeAndRole({
      actorId: currentUser.id,
      targetUserId,
      shoeGrade,
    });
    if (res.error) setGradeFeedback(res.error);
    else {
      setGradeFeedback(
        `${res.user?.name}님의 신발 등급이 ${SHOE_GRADE_META[shoeGrade].label}(으)로 승인되었습니다!`,
      );
      await refresh();
    }
  }

  async function handleClaimOfficer(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser || !officerCode.trim()) return;
    const res = claimOfficerRoleByCode(currentUser.id, officerCode);
    if (res.error) setGradeFeedback(res.error);
    else {
      setOfficerCode('');
      setGradeFeedback(
        `${res.user?.name}님이 ${STAFF_ROLE_META[res.user!.staffRole].label} 계급으로 등록되었습니다!`,
      );
      await refresh();
    }
  }

  async function handleAssignRole(targetUserId: string, staffRole: StaffRole) {
    if (!currentUser) return;
    const res = updateMemberGradeAndRole({
      actorId: currentUser.id,
      targetUserId,
      staffRole,
    });
    if (res.error) setGradeFeedback(res.error);
    else {
      setGradeFeedback(
        `${res.user?.name}님의 계급이 ${STAFF_ROLE_META[staffRole].label}(으)로 변경되었습니다!`,
      );
      await refresh();
    }
  }

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isRaceDark ? 'bg-[#070B16] text-white' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* Adaptive Foldable Layout: Phone (<768px) = Bottom Bar | Fold8 Unfolded & Tablet (>=768px) = Left Vertical Sidebar + Right Content */}
      <div className="md:flex md:min-h-screen">
        {/* LEFT VERTICAL NAVIGATION SIDEBAR (Fold8 Unfolded / Tablet / Desktop) */}
        <aside
          className={`hidden md:sticky md:top-0 md:flex md:h-screen md:w-[236px] lg:w-[256px] md:shrink-0 md:flex-col md:justify-between md:border-r md:p-4 transition-colors ${
            isRaceDark
              ? 'border-slate-800 bg-[#0B1020] text-white'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          <div className="space-y-4">
            {/* Brand */}
            <Link href="/" className="flex items-center gap-2.5 px-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-192.png"
                alt="GRC"
                className="h-10 w-10 shrink-0 rounded-2xl object-cover shadow-md"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-base font-black tracking-tight">ConnectGRC</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-black ${
                      isRaceDark ? 'bg-[#CCFF00]/15 text-[#CCFF00]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    v{APP_VERSION}
                  </span>
                </div>
                <p
                  className={`truncate text-[11px] ${
                    isRaceDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {currentUser.clubName}
                </p>
              </div>
            </Link>

            {/* User Profile Card */}
            <button
              type="button"
              onClick={() => {
                setGradeFeedback(null);
                setShowProfileModal(true);
              }}
              className={`relative flex w-full items-center gap-2.5 rounded-2xl border p-3 text-left transition ${
                isRaceDark
                  ? 'border-slate-800 bg-slate-900/80 hover:bg-slate-800/80'
                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
              }`}
            >
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-black text-white shadow-sm"
                style={{ backgroundColor: currentUser.avatarColor }}
              >
                {currentUser.avatarInitials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="truncate text-sm font-black">{currentUser.name}</span>
                  <StaffRoleBadge role={currentUser.staffRole} compact />
                </div>
                <div className="mt-1 flex items-center gap-1">
                  <ShoeGradeBadge grade={currentUser.shoeGrade} compact />
                </div>
              </div>
              {staffMeta.canApproveGrades && pendingVerifications.length > 0 && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FF4D2E] text-[10px] font-black text-white">
                  {pendingVerifications.length}
                </span>
              )}
            </button>

            {/* Vertical Nav Items */}
            <nav className="space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 transition ${
                      active
                        ? item.primary
                          ? 'bg-[#CCFF00] text-[#0B1020] shadow-md'
                          : isRaceDark
                            ? 'bg-slate-800 text-[#CCFF00]'
                            : 'bg-slate-900 text-white shadow-sm'
                        : isRaceDark
                          ? 'text-slate-300 hover:bg-slate-800/70'
                          : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        active
                          ? item.primary
                            ? 'bg-[#0B1020]/10 text-[#0B1020]'
                            : isRaceDark
                              ? 'bg-[#CCFF00]/15 text-[#CCFF00]'
                              : 'bg-white/15 text-white'
                          : item.primary
                            ? 'bg-[#FF4D2E] text-white'
                            : isRaceDark
                              ? 'bg-slate-900 text-slate-400'
                              : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black">{item.label}</div>
                      <div
                        className={`truncate text-[10px] ${
                          active
                            ? item.primary
                              ? 'text-[#0B1020]/70'
                              : 'opacity-75'
                            : 'opacity-65'
                        }`}
                      >
                        {item.desc}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Sidebar Bottom Actions */}
          <div className="space-y-2 border-t border-slate-200/20 pt-3">
            {demoMode && (
              <div className="rounded-xl bg-amber-500/15 px-3 py-1.5 text-center text-[10px] font-black text-amber-500">
                체험 모드 (샘플 데이터)
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowUpdateModal(true)}
              className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                isRaceDark
                  ? 'border-slate-700 bg-slate-900 text-[#CCFF00] hover:bg-slate-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <DownloadCloud className="h-4 w-4 text-[#FF4D2E]" />
              <span>앱 업데이트 확인</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                isRaceDark
                  ? 'text-slate-400 hover:bg-slate-800 hover:text-rose-300'
                  : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600'
              }`}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>로그아웃</span>
            </button>
          </div>
        </aside>

        {/* RIGHT MAIN CONTENT AREA (Full mobile column on <md, Expanded fluid pane on >=md Fold8/Tablet) */}
        <div
          className={`flex min-h-screen flex-1 flex-col min-w-0 ${
            isRaceDark ? 'bg-[#0B1020] text-white' : 'bg-[#F8FAFC] text-slate-900'
          }`}
        >
          {/* Mobile Top App Bar (hidden on unfolded Fold8/Tablet where Left Sidebar handles navigation) */}
          <header
            className={`sticky top-0 z-30 flex items-center justify-between border-b px-3.5 py-2.5 backdrop-blur-md md:hidden ${
              isRaceDark
                ? 'border-slate-800/80 bg-[#0B1020]/90 text-white'
                : 'border-slate-200/80 bg-white/90 text-slate-900'
            }`}
          >
            <Link href="/" className="flex min-w-0 items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-192.png"
                alt="GRC"
                className="h-8 w-8 shrink-0 rounded-xl object-cover shadow-sm"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-sm font-extrabold tracking-tight">ConnectGRC</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-black ${
                      isRaceDark ? 'bg-[#CCFF00]/15 text-[#CCFF00]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    v{APP_VERSION}
                  </span>
                </div>
                <p
                  className={`truncate text-[10px] leading-none ${
                    isRaceDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {currentUser.clubName}
                </p>
              </div>
            </Link>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowUpdateModal(true)}
                className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                  isRaceDark
                    ? 'border-slate-700 bg-slate-800 text-[#CCFF00]'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <DownloadCloud className="h-3.5 w-3.5 text-[#FF4D2E]" />
                <span>업데이트</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGradeFeedback(null);
                  setShowProfileModal(true);
                }}
                className="relative flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-1.5"
              >
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-sm"
                  style={{ backgroundColor: currentUser.avatarColor }}
                >
                  {currentUser.avatarInitials}
                </div>
                <div className="text-left leading-tight">
                  <div className="max-w-[54px] truncate text-[11px] font-extrabold">
                    {currentUser.name}
                  </div>
                  <div className="text-[9px] font-bold opacity-80">
                    {currentUser.staffRole !== 'member'
                      ? `${staffMeta.emoji}${staffMeta.label}`
                      : `${SHOE_GRADE_META[currentUser.shoeGrade].emoji}${SHOE_GRADE_META[currentUser.shoeGrade].label}`}
                  </div>
                </div>
                {staffMeta.canApproveGrades && pendingVerifications.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF4D2E] text-[9px] font-black text-white">
                    {pendingVerifications.length}
                  </span>
                )}
              </button>
            </div>
          </header>

          {/* Main Content Container */}
          <main className="mx-auto w-full max-w-[500px] flex-1 pb-24 md:max-w-5xl md:px-4 md:pb-8 md:pt-2">
            {demoMode && (
              <div className="mx-4 mt-3 flex items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-[11px] font-bold text-amber-900 md:mx-0">
                <span>🧪 현재 샘플 체험 모드입니다. 실제 사용은 로그아웃 후 정식 가입해 주세요.</span>
                <button
                  type="button"
                  onClick={logout}
                  className="shrink-0 rounded-lg bg-amber-900 px-2.5 py-1 text-[10px] font-black text-white"
                >
                  정식 가입하기
                </button>
              </div>
            )}
            {children}
          </main>

          {/* Mobile Bottom Navigation (Hidden when Fold8 is unfolded >= 768px) */}
          <nav
            className={`fixed bottom-0 left-0 right-0 z-40 border-t px-2 pb-2 pt-1.5 backdrop-blur-lg md:hidden ${
              isRaceDark
                ? 'border-slate-800 bg-[#0B1020]/95 text-slate-400'
                : 'border-slate-200 bg-white/95 text-slate-500'
            }`}
          >
            <div className="mx-auto grid max-w-[500px] grid-cols-5 items-end">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

                if (item.primary) {
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="-mt-4 flex flex-col items-center justify-center"
                    >
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg transition-transform active:scale-95 ${
                          active
                            ? 'bg-[#CCFF00] text-[#0B1020] ring-4 ring-[#CCFF00]/25'
                            : 'bg-gradient-to-br from-[#FF4D2E] to-orange-600 text-white ring-4 ring-orange-500/20'
                        }`}
                      >
                        <Icon className="h-6 w-6 stroke-[2.4]" />
                      </div>
                      <span
                        className={`mt-1 text-[10px] font-extrabold ${
                          active
                            ? isRaceDark
                              ? 'text-[#CCFF00]'
                              : 'text-[#FF4D2E]'
                            : isRaceDark
                              ? 'text-slate-300'
                              : 'text-slate-700'
                        }`}
                      >
                        {item.label}
                      </span>
                    </Link>
                  );
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex flex-col items-center justify-center py-1 transition ${
                      active
                        ? isRaceDark
                          ? 'text-[#CCFF00]'
                          : 'text-[#FF4D2E]'
                        : 'hover:text-slate-800'
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                    <span className="mt-0.5 text-[10px] font-bold">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      </div>

      {/* Profile, Grade Verification & Officer Management Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
          <div className="max-h-[88vh] w-full max-w-[460px] overflow-y-auto rounded-3xl bg-white p-5 text-slate-900 shadow-2xl">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-2xl text-sm font-black text-white shadow-sm"
                  style={{ backgroundColor: currentUser.avatarColor }}
                >
                  {currentUser.avatarInitials}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-base font-black">{currentUser.name}</span>
                    <StaffRoleBadge role={currentUser.staffRole} />
                    <ShoeGradeBadge grade={currentUser.shoeGrade} />
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {currentUser.clubName} ·{' '}
                    {currentUser.watchModel || WATCH_META[currentUser.watchBrand].label}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {gradeFeedback && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                ✅ {gradeFeedback}
              </div>
            )}

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs font-black text-slate-800">
                <span className="flex items-center gap-1">
                  <Award className="h-4 w-4 text-[#FF4D2E]" />
                  러너 신발 등급 단계
                </span>
                <span className="text-[10px] text-slate-500">인증 후 승급</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center">
                {SHOE_GRADE_ORDER.map((g) => {
                  const meta = SHOE_GRADE_META[g];
                  const isCurrent = currentUser.shoeGrade === g;
                  const achieved = SHOE_GRADE_META[currentUser.shoeGrade].level >= meta.level;
                  return (
                    <div
                      key={g}
                      className={`rounded-xl border p-2 ${
                        isCurrent
                          ? 'border-[#FF4D2E] bg-orange-50 ring-2 ring-[#FF4D2E]/20'
                          : achieved
                            ? 'border-emerald-200 bg-white'
                            : 'border-slate-200 bg-slate-100/70 opacity-60'
                      }`}
                    >
                      <div className="text-base">{meta.emoji}</div>
                      <div className="mt-0.5 text-[10px] font-black text-slate-900">
                        {meta.label}
                      </div>
                    </div>
                  );
                })}
              </div>

              {currentUser.shoeGrade !== 'racing_shoe' && (
                <form
                  onSubmit={handleRequestVerification}
                  className="mt-3 border-t border-slate-200 pt-2.5"
                >
                  {currentUser.verificationRequested ? (
                    <div className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900">
                      ⏳ 등급 인증 대기중 — 매니저/회장이 확인 후 승급 처리합니다.
                    </div>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={verifyNote}
                        onChange={(e) => setVerifyNote(e.target.value)}
                        placeholder="인증 사유 (예: 토요 5K 완주 완료!)"
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-black text-white"
                      >
                        인증신청
                      </button>
                    </div>
                  )}
                </form>
              )}

              {currentUser.staffRole === 'member' && (
                <form
                  onSubmit={handleClaimOfficer}
                  className="mt-2.5 border-t border-slate-200 pt-2.5"
                >
                  <div className="mb-1 text-[10px] font-bold text-slate-400">
                    운영진(회장·매니저) 전용 인증 코드 입력
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={officerCode}
                      onChange={(e) => setOfficerCode(e.target.value)}
                      placeholder="GRC-MANAGER 또는 GRC-PRESIDENT"
                      autoCapitalize="characters"
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-indigo-900 px-3 py-1.5 text-[11px] font-black text-white"
                    >
                      계급등록
                    </button>
                  </div>
                </form>
              )}
            </div>

            {staffMeta.canApproveGrades && (
              <div className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black text-indigo-950">
                    <ShieldCheck className="h-4 w-4 text-indigo-600" />
                    <span>
                      {staffMeta.emoji} {staffMeta.label} 전용 · 회원 등급 인증 관리
                    </span>
                  </div>
                  {pendingVerifications.length > 0 && (
                    <span className="rounded-full bg-[#FF4D2E] px-2 py-0.5 text-[10px] font-black text-white">
                      대기 {pendingVerifications.length}건
                    </span>
                  )}
                </div>

                <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                  {(db?.users ?? []).map((member) => (
                    <div
                      key={member.id}
                      className={`rounded-xl border bg-white p-2.5 ${
                        member.verificationRequested
                          ? 'border-amber-300 ring-1 ring-amber-200'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-extrabold">{member.name}</span>
                        <StaffRoleBadge role={member.staffRole} compact />
                        <ShoeGradeBadge grade={member.shoeGrade} compact />
                      </div>
                      {member.verificationRequested && (
                        <p className="mt-0.5 text-[10px] font-bold text-amber-700">
                          📩 인증요청: {member.verificationNote}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <select
                          value={member.shoeGrade}
                          onChange={(e) =>
                            handleApproveMember(member.id, e.target.value as ShoeGrade)
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold"
                        >
                          {SHOE_GRADE_ORDER.map((g) => (
                            <option key={g} value={g}>
                              {SHOE_GRADE_META[g].emoji} {SHOE_GRADE_META[g].label}
                            </option>
                          ))}
                        </select>

                        {staffMeta.canAssignManagers && member.id !== currentUser.id && (
                          <select
                            value={member.staffRole}
                            onChange={(e) =>
                              handleAssignRole(member.id, e.target.value as StaffRole)
                            }
                            className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-900"
                          >
                            <option value="member">일반회원</option>
                            <option value="manager">🛡️ 매니저 임명</option>
                            <option value="president">👑 회장 위임</option>
                          </select>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Demo-only account switcher (NEVER shown on real accounts!) */}
            {demoMode && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="mb-1.5 text-[11px] font-bold text-slate-400">
                  체험용 계정 전환
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(db?.users ?? []).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setCurrentUserId(u.id);
                        setGradeFeedback(null);
                      }}
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                        u.id === currentUser.id
                          ? 'border-[#FF4D2E] bg-orange-50 text-[#FF4D2E]'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {u.name} (
                      {u.staffRole !== 'member'
                        ? STAFF_ROLE_META[u.staffRole].label
                        : SHOE_GRADE_META[u.shoeGrade].label}
                      )
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setShowProfileModal(false);
                  setShowUpdateModal(true);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-extrabold text-slate-800"
              >
                <DownloadCloud className="h-4 w-4 text-[#FF4D2E]" />
                업데이트 확인
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowProfileModal(false);
                  logout();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-extrabold text-rose-700"
              >
                <LogOut className="h-4 w-4" />
                로그아웃
              </button>
            </div>
          </div>
        </div>
      )}

      {showUpdateModal && <AppUpdateModal onClose={() => setShowUpdateModal(false)} />}
    </div>
  );
}
