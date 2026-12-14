'use client';

import React, { useState } from 'react';
import { CheckCircle2, LogIn, ShieldCheck, UserPlus, Users, Watch } from 'lucide-react';
import { APP_VERSION, PRESET_CLUBS } from '@/lib/app-config';
import { SHOE_GRADE_META, SHOE_GRADE_ORDER, WATCH_META } from '@/lib/format';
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

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function handleSelectWatch(brand: WatchBrand) {
    setWatchBrand(brand);
    setWatchModel(WATCH_META[brand].defaultModel);
  }

  function handleSignupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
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
    const res = login(loginEmail, loginPassword);
    if (res.error) setErrorMsg(res.error);
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0B1020] via-[#121A32] to-[#0B1020] px-4 py-6 text-white md:flex md:items-center md:justify-center md:px-8">
      {/* Adaptive container: single column on folded phone, 2-pane landscape card on unfolded Fold8/tablet */}
      <div className="mx-auto w-full max-w-[430px] space-y-5 md:grid md:max-w-4xl md:grid-cols-12 md:items-center md:gap-8 md:space-y-0">
        {/* Left Brand & Grade Info Pane */}
        <div className="text-center md:col-span-5 md:text-left">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF4D2E] to-orange-500 text-lg font-black tracking-tighter text-white shadow-lg ring-4 ring-[#FF4D2E]/25 md:mx-0">
            GRC
          </div>
          <h1 className="mt-3 text-2xl font-black tracking-tight md:text-3xl">ConnectGRC</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300 md:text-sm">
            구미 러닝 크루 무칩 5K/10K 대회 · 스마트워치 연동 · 소셜 러닝 플랫폼
          </p>
          <span className="mt-2.5 inline-block rounded-full bg-[#CCFF00]/15 px-3 py-0.5 text-[10px] font-black text-[#CCFF00]">
            Android APK v{APP_VERSION}
          </span>

          {/* Extra info visible on unfolded Fold8 / Tablet */}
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
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                  required
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="비밀번호 (4자 이상)"
                  minLength={4}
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
            <form onSubmit={handleLoginSubmit} className="mt-4 space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500">이메일 또는 닉네임</label>
                <input
                  type="text"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="가입한 이메일 입력"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">비밀번호</label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="비밀번호 입력"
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

              {/* Opt-in Demo Preview ONLY (completely separated from real accounts) */}
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="mb-2 flex items-center gap-1 text-[11px] font-bold text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                  <span>가입 전 샘플 화면만 미리 둘러보기 (체험 모드)</span>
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
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
