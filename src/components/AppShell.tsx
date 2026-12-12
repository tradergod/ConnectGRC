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
import { requestGradeVerification, updateMemberGradeAndRole } from '@/lib/client-api';
import { APP_VERSION } from '@/lib/app-config';
import type { ShoeGrade, StaffRole } from '@/lib/types';

const NAV_ITEMS = [
  { href: '/', label: '현황판', icon: Trophy },
  { href: '/feed', label: '크루피드', icon: Flame },
  { href: '/race', label: '대회측정', icon: Timer, primary: true },
  { href: '/compare', label: '지표비교', icon: GitCompareArrows },
  { href: '/workouts', label: '워치·등록', icon: Watch },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    db,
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

  // First launch onboarding / login gate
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
      setGradeFeedback(`${res.user?.name}님의 신발 등급이 ${SHOE_GRADE_META[shoeGrade].label}(으)로 승인되었습니다!`);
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
      setGradeFeedback(`${res.user?.name}님의 계급이 ${STAFF_ROLE_META[staffRole].label}(으)로 변경되었습니다!`);
      await refresh();
    }
  }

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isRaceDark ? 'bg-[#070B16] text-white' : 'bg-slate-100 text-slate-900'
      }`}
    >
      <div
        className={`mx-auto flex min-h-screen max-w-[460px] flex-col shadow-2xl transition-colors duration-300 ${
          isRaceDark ? 'bg-[#0B1020] text-white' : 'bg-[#F8FAFC] text-slate-900'
        }`}
      >
        {/* Top App Bar */}
        <header
          className={`sticky top-0 z-30 flex items-center justify-between border-b px-3.5 py-2.5 backdrop-blur-md transition-colors ${
            isRaceDark
              ? 'border-slate-800/80 bg-[#0B1020]/90 text-white'
              : 'border-slate-200/80 bg-white/90 text-slate-900'
          }`}
        >
          <Link href="/" className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF4D2E] to-orange-500 text-xs font-black tracking-tighter text-white shadow-sm">
              GRC
            </div>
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

          <div className="flex items-center gap-1.5 shrink-0">
            {/* App Update Button */}
            <button
              type="button"
              onClick={() => setShowUpdateModal(true)}
              className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                isRaceDark
                  ? 'border-slate-700 bg-slate-800 text-[#CCFF00] hover:bg-slate-700'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
              title="앱 업데이트 확인"
            >
              <DownloadCloud className="h-3.5 w-3.5 text-[#FF4D2E]" />
              <span>업데이트</span>
            </button>

            {/* User Profile + Grade Pill */}
            <button
              type="button"
              onClick={() => {
                setGradeFeedback(null);
                setShowProfileModal(true);
              }}
              className="relative flex items-center gap-1.5 rounded-full border border-transparent py-0.5 pl-0.5 pr-1.5 transition hover:bg-black/5"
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

        {/* Main Content */}
        <main className="flex-1 pb-24">{children}</main>

        {/* Bottom Navigation */}
        <nav
          className={`fixed bottom-0 left-1/2 z-40 w-full max-w-[460px] -translate-x-1/2 border-t px-2 pb-2 pt-1.5 backdrop-blur-lg transition-colors ${
            isRaceDark
              ? 'border-slate-800 bg-[#0B1020]/95 text-slate-400'
              : 'border-slate-200 bg-white/95 text-slate-500'
          }`}
        >
          <div className="grid grid-cols-5 items-end">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

              if (item.primary) {
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex flex-col items-center justify-center -mt-4"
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

      {/* Profile, Grade Verification & Officer Management Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
          <div className="max-h-[88vh] w-full max-w-[430px] overflow-y-auto rounded-3xl bg-white p-5 text-slate-900 shadow-2xl">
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
                    {currentUser.clubName} · {currentUser.watchModel || WATCH_META[currentUser.watchBrand].label}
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

            {/* Shoe Grade Progression Bar */}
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
                      <div className="mt-0.5 text-[10px] font-black text-slate-900">{meta.label}</div>
                    </div>
                  );
                })}
              </div>

              {/* Verification Request Form for Non-Max Runners */}
              {currentUser.shoeGrade !== 'racing_shoe' && (
                <form onSubmit={handleRequestVerification} className="mt-3 border-t border-slate-200 pt-2.5">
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
            </div>

            {/* Officer Management Panel (매니저 & 회장 전용) */}
            {staffMeta.canApproveGrades && (
              <div className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black text-indigo-950">
                    <ShieldCheck className="h-4 w-4 text-indigo-600" />
                    <span>{staffMeta.emoji} {staffMeta.label} 전용 · 회원 등급 인증 관리</span>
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
                        member.verificationRequested ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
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
                        </div>
                      </div>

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

            {/* Quick Account Switcher + App Update + Logout */}
            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
              <div className="text-[11px] font-bold text-slate-400">빠른 계정 전환 (테스트용)</div>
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

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileModal(false);
                    setShowUpdateModal(true);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-extrabold text-slate-800"
                >
                  <DownloadCloud className="h-4 w-4 text-[#FF4D2E]" />
                  앱 업데이트 (v{APP_VERSION})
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
                  로그아웃 / 신규가입
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* App Update Check Modal */}
      {showUpdateModal && <AppUpdateModal onClose={() => setShowUpdateModal(false)} />}
    </div>
  );
}
