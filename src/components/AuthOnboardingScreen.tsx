'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, LogIn, ShieldCheck, UserPlus, Users, Watch } from 'lucide-react';
import { APP_VERSION, PRESET_CLUBS } from '@/lib/app-config';
import { SHOE_GRADE_META, SHOE_GRADE_ORDER, WATCH_META } from '@/lib/format';
import { getRegisteredRealAccounts, resetLocalPassword } from '@/lib/client-api';
import { useConnectGrc } from './ConnectGrcProvider';
import type { WatchBrand } from '@/lib/types';

const WATCH_OPTIONS: WatchBrand[] = [
  'garmin',
  'samsung',
  'apple',
  'coros_polar',
  'xiaomi_amazfit',
  'none',
];

export function AuthOnboardingScreen() {
  const { login, loginDemo, signup } = useConnectGrc();
  const [registeredAccounts, setRegisteredAccounts] = useState<
    Array<{ id: string; name: string; nickname: string; email: string; clubName: string }>
  >([]);
  const [tab, setTab] = useState<'signup' | 'login'>('signup');

  // Signup form
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [clubPreset, setClubPreset] = useState<string>(PRESET_CLUBS[0]);
  const [customClub, setCustomClub] = useState('');
  const [watchBrand, setWatchBrand] = useState<WatchBrand>('garmin');
  const [watchModel, setWatchModel] = useState(WATCH_META.garmin.defaultModel);

  // Login & Password reset
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetNewPw, setResetNewPw] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    const accounts = getRegisteredRealAccounts();
    setRegisteredAccounts(accounts);
    if (accounts.length > 0) {
      setTab('login');
      setLoginEmail(accounts[0].email);
    }
  }, []);

  function handleSelectWatch(brand: WatchBrand) {
    setWatchBrand(brand);
    setWatchModel(WATCH_META[brand].defaultModel);
  }

  function handleSignupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const clubName = clubPreset === '__custom__' ? customClub.trim() : clubPreset;
    if (!clubName) {
      setErrorMsg('소속 동호회 이름을 입력해 주세요.');
      return;
    }
    const res = signup({
      email,
      password,
      name,
      nickname: nickname || name,
      clubName,
      watchBrand,
      watchModel,
    });
    if (res.error) setErrorMsg(res.error);
  }

  function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const res = login(loginEmail, loginPassword);
    if (res.error) setErrorMsg(res.error);
  }

  function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const res = resetLocalPassword(loginEmail, resetNewPw);
    if (!res.ok) {
      setErrorMsg(res.error || '비밀번호 변경 실패');
    } else {
      setInfoMsg('비밀번호가 변경되었습니다! 새 비밀번호로 바로 로그인해 주세요.');
      setLoginPassword(resetNewPw.trim());
      setResetNewPw('');
      setShowResetPw(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0B1020] via-[#121A32] to-[#0B1020] px-4 py-6 text-white md:flex md:items-center md:justify-center md:px-8">
      <div className="mx-auto w-full max-w-[430px] space-y-5 md:grid md:max-w-4xl md:grid-cols-12 md:items-center md:gap-8 md:space-y-0">
        {/* Left Brand & Grade Info Pane */}
        <div className="text-center md:col-span-5 md:text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon-512.png"
            alt="GRC"
            className="mx-auto h-16 w-16 rounded-2xl object-cover shadow-lg ring-4 ring-[#FF4D2E]/25 md:mx-0"
          />
          <h1 className="mt-3 text-2xl font-black tracking-tight md:text-3xl">ConnectGRC</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300 md:text-sm">
            구미 러닝 크루 무칩 5K/10K 대회 · 스마트워치 연동 · 소셜 러닝 플랫폼
          </p>
          <span className="mt-2.5 inline-block rounded-full bg-[#CCFF00]/15 px-3 py-0.5 text-[10px] font-black text-[#CCFF00]">
            Android APK v{APP_VERSION}
          </span>

          <div className="mt-6 hidden space-y-3 rounded-3xl border border-slate-800 bg-slate-900/70 p-4 md:block">
            <div className="text-xs font-black text-[#CCFF00]">러너 신발 등급 & 운영 계급</div>
            <div className="grid grid-cols-2 gap-2">
              {SHOE_GRADE_ORDER.map((g) => (
                <div key={g} className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                  <div className="text-sm font-black">
                    {SHOE_GRADE_META[g].emoji} {SHOE_GRADE_META[g].label}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">{SHOE_GRADE_META[g].desc}</div>
                </div>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              정식 가입 시 가상 데이터 없이 <strong className="text-white">본인의 실제 워치·대회 데이터</strong>만 깔끔하게 기록됩니다.
            </p>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="rounded-3xl bg-white p-5 text-slate-900 shadow-2xl md:col-span-7 md:p-6">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => {
                setTab('signup');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 transition ${
                tab === 'signup' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              정식 가입 (온보딩)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 transition ${
                tab === 'login' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              기존 회원 로그인
            </button>
          </div>

          {errorMsg && (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
              ⚠️ {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
              ✅ {infoMsg}
            </div>
          )}

          {tab === 'signup' ? (
            <form onSubmit={handleSignupSubmit} className="mt-4 space-y-4">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-[11px] text-amber-950">
                <div className="font-extrabold">🩴 신규 가입 안내 (실제 데이터 전용 모드)</div>
                <p className="mt-1 leading-relaxed text-amber-900">
                  최초 가입 시 <strong>🩴 짚신</strong> 등급으로 시작하며, 가상 샘플 없이{' '}
                  <strong>실제 연동한 워치·대회 기록</strong>만 표시됩니다.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-black text-slate-800">1. 러너 기본 정보</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="이름 (실명)"
                    autoComplete="name"
                    className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                    required
                  />
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="크루 닉네임"
                    className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                  />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="이메일 (로그인 ID)"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                  required
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="비밀번호 (4자 이상)"
                  minLength={4}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                  <Users className="h-3.5 w-3.5 text-[#FF4D2E]" />
                  <span>2. 소속 동호회 선택</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_CLUBS.map((club) => (
                    <button
                      key={club}
                      type="button"
                      onClick={() => setClubPreset(club)}
                      className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                        clubPreset === club
                          ? 'border-[#FF4D2E] bg-orange-50 text-[#FF4D2E]'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {club}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setClubPreset('__custom__')}
                    className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      clubPreset === '__custom__'
                        ? 'border-[#FF4D2E] bg-orange-50 text-[#FF4D2E]'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    + 직접 입력
                  </button>
                </div>
                {clubPreset === '__custom__' && (
                  <input
                    type="text"
                    value={customClub}
                    onChange={(e) => setCustomClub(e.target.value)}
                    placeholder="동호회 이름을 입력하세요"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#FF4D2E] focus:outline-none"
                    required
                  />
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                  <Watch className="h-3.5 w-3.5 text-sky-600" />
                  <span>3. 연동할 스마트워치 선택</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {WATCH_OPTIONS.map((brand) => {
                    const meta = WATCH_META[brand];
                    const active = watchBrand === brand;
                    return (
                      <button
                        key={brand}
                        type="button"
                        onClick={() => handleSelectWatch(brand)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="text-[11px] font-extrabold">{meta.label}</div>
                        <div className={`text-[10px] ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                          {meta.companionApp}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {watchBrand !== 'none' && (
                  <input
                    type="text"
                    value={watchModel}
                    onChange={(e) => setWatchModel(e.target.value)}
                    placeholder="워치 모델명 (예: Forerunner 265, Galaxy Watch 7)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                  />
                )}
              </div>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#FF4D2E] py-3.5 text-sm font-black text-white shadow-lg hover:bg-orange-600"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>정식 가입하고 🩴 짚신으로 시작하기</span>
              </button>
            </form>
          ) : (
            <div className="mt-4 space-y-3">
              {/* Show real accounts already saved on this phone */}
              {registeredAccounts.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-1.5 text-[10px] font-extrabold text-slate-500">
                    이 기기에 가입된 계정 (탭하여 이메일 자동 입력)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {registeredAccounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setLoginEmail(acc.email);
                          setErrorMsg(null);
                        }}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                          loginEmail.trim().toLowerCase() === acc.email
                            ? 'border-[#FF4D2E] bg-orange-50 text-[#FF4D2E]'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {acc.name} ({acc.email})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">
                    이메일 (또는 이름/닉네임)
                  </label>
                  <input
                    type="text"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="가입한 이메일 입력"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-500">비밀번호</label>
                    <button
                      type="button"
                      onClick={() => setShowResetPw((v) => !v)}
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-400 hover:text-[#FF4D2E]"
                    >
                      <KeyRound className="h-3 w-3" />
                      비밀번호 재설정
                    </button>
                  </div>
                  <input
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="비밀번호 입력"
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-2xl bg-slate-900 py-3.5 text-sm font-black text-[#CCFF00] shadow-md hover:bg-slate-800"
                >
                  로그인
                </button>
              </form>

              {showResetPw && (
                <form
                  onSubmit={handleResetPassword}
                  className="rounded-2xl border border-amber-200 bg-amber-50 p-3 space-y-2"
                >
                  <div className="text-[11px] font-extrabold text-amber-900">
                    이 기기 계정 비밀번호 재설정 ({loginEmail || '위 이메일 입력'})
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={resetNewPw}
                      onChange={(e) => setResetNewPw(e.target.value)}
                      placeholder="새 비밀번호 (4자 이상)"
                      minLength={4}
                      autoCapitalize="none"
                      autoCorrect="off"
                      className="flex-1 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
                      required
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-amber-900 px-3 py-2 text-xs font-black text-white"
                    >
                      변경
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="mb-2 flex items-center gap-1 text-[11px] font-bold text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                  <span>가입 전 샘플 화면만 미리 둘러보기 (내 계정은 유지됨)</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => loginDemo('u_minjun')}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    👑 회장 체험 모드
                  </button>
                  <button
                    type="button"
                    onClick={() => loginDemo('u_seoyeon')}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    🏃 일반회원 체험 모드
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
