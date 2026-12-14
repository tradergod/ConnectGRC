'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  Dumbbell,
  GitCompareArrows,
  Heart,
  ImagePlus,
  MessageCircle,
  Send,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useConnectGrc } from '@/components/ConnectGrcProvider';
import { ShoeGradeBadge, StaffRoleBadge } from '@/components/GradeBadges';
import { RouteMapSvg } from '@/components/RouteMapSvg';
import {
  formatMsToRaceTime,
  formatPace,
  formatRelativeTime,
  formatSecToDuration,
  SPORT_META,
  WATCH_META,
} from '@/lib/format';
import { sortLeaderboard } from '@/lib/race/geo';
import { addCommentRecord, createFeedPost, toggleFeedReaction } from '@/lib/client-api';
import { compressImageFile } from '@/lib/image-utils';
import type { ReactionType } from '@/lib/types';

const REACTION_ITEMS: { key: ReactionType; emoji: string; label: string }[] = [
  { key: 'fire', emoji: '🔥', label: '불꽃' },
  { key: 'clap', emoji: '👏', label: '박수' },
  { key: 'muscle', emoji: '💪', label: '파이팅' },
  { key: 'heart', emoji: '❤️', label: '응원' },
];

export default function FeedPage() {
  const { db, currentUser, refresh } = useConnectGrc();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);

  const activeRace = db?.races[0];
  const topThree5k = useMemo(() => {
    if (!db || !activeRace) return [];
    const entries = db.raceEntries.filter(
      (e) => e.raceId === activeRace.id && e.category === '5K' && e.status === 'finished',
    );
    return sortLeaderboard(entries, 'net').slice(0, 3);
  }, [db, activeRace]);

  const myWorkouts = useMemo(
    () => (db?.workouts ?? []).filter((w) => w.userId === currentUser?.id),
    [db, currentUser?.id],
  );

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoDataUrl(compressed);
    } catch {
      // ignore invalid image
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!caption.trim() || !currentUser) return;
    createFeedPost({
      userId: currentUser.id,
      workoutId: selectedWorkoutId || myWorkouts[0]?.id,
      caption: caption.trim(),
      photoUrl: photoDataUrl,
      showRouteOverlay: true,
    });
    setCaption('');
    setPhotoDataUrl(undefined);
    setShowCreateModal(false);
    await refresh();
  }

  async function handleToggleReaction(postId: string, emoji: ReactionType) {
    if (!currentUser) return;
    toggleFeedReaction(postId, currentUser.id, emoji);
    await refresh();
  }

  async function handleAddComment(postId: string, workoutId?: string) {
    const text = (commentInputs[postId] || '').trim();
    if (!text || !currentUser) return;
    setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
    addCommentRecord({
      postId,
      workoutId,
      authorId: currentUser.id,
      commentType: 'cheer',
      body: text,
    });
    await refresh();
  }

  if (!db) {
    return (
      <div className="space-y-4 p-4">
        <div className="h-24 animate-pulse rounded-3xl bg-slate-200" />
        <div className="h-72 animate-pulse rounded-3xl bg-slate-200" />
      </div>
    );
  }

  return (
    <div className="space-y-4 px-4 py-4 md:px-0">
      {/* Top Podium (only when finished 5K records exist) */}
      {topThree5k.length > 0 && (
        <section className="rounded-3xl border border-orange-200/70 bg-gradient-to-r from-orange-50 via-white to-amber-50 p-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-[#FF4D2E]" />
              <span className="text-xs font-black text-slate-900">이번 주 5K TOP 3 포디움</span>
            </div>
            <Link href="/" className="text-[11px] font-extrabold text-[#FF4D2E]">
              전체 순위 →
            </Link>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {topThree5k.map((entry, idx) => {
              const u = db.users.find((x) => x.id === entry.userId);
              if (!u) return null;
              const medals = ['🥇', '🥈', '🥉'];
              return (
                <div
                  key={entry.id}
                  className="flex flex-col items-center rounded-2xl border border-slate-100 bg-white p-2 text-center shadow-xs"
                >
                  <span className="text-sm">{medals[idx]}</span>
                  <div
                    className="mt-1 flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-black text-white"
                    style={{ backgroundColor: u.avatarColor }}
                  >
                    {u.avatarInitials}
                  </div>
                  <span className="mt-1 text-[11px] font-extrabold text-slate-900">{u.name}</span>
                  <span className="tabular-nums text-[10px] font-bold text-[#FF4D2E]">
                    {formatMsToRaceTime(entry.netElapsedMs, false)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Quick Share Bar */}
      <button
        type="button"
        onClick={() => setShowCreateModal(true)}
        className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-[#FF4D2E]/50 active:scale-[0.99]"
      >
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-black text-white"
            style={{ backgroundColor: currentUser?.avatarColor || '#FF4D2E' }}
          >
            {currentUser?.avatarInitials || 'GR'}
          </div>
          <span className="text-xs font-semibold text-slate-500">
            오늘 달린 사진과 소감을 크루원에게 공유해 보세요!
          </span>
        </div>
        <span className="flex items-center gap-1 rounded-xl bg-[#FF4D2E] px-3 py-1.5 text-[11px] font-black text-white">
          <Camera className="h-3.5 w-3.5" />
          공유
        </span>
      </button>

      {/* Feed Grid (1 col on folded phone, 2 cols on unfolded Fold8!) */}
      {db.feedPosts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
          <Camera className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-sm font-black text-slate-800">아직 공유된 운동 피드가 없습니다</h2>
          <p className="mt-1 text-xs text-slate-500">
            오늘 운동한 사진과 기록을 첫 피드로 올려 크루원들과 소통해 보세요!
          </p>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="mt-4 rounded-xl bg-[#FF4D2E] px-5 py-2.5 text-xs font-black text-white"
          >
            첫 운동 인증 올리기
          </button>
        </div>
      ) : (
        <div className="space-y-4 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0">
          {db.feedPosts.map((post) => {
            const author = db.users.find((u) => u.id === post.userId);
            const workout = db.workouts.find((w) => w.id === post.workoutId);
            const postComments = db.comments.filter((c) => c.postId === post.id);
            if (!author) return null;

            const sportMeta = workout ? SPORT_META[workout.sportType] : null;
            const watchMeta = WATCH_META[author.watchBrand];

            return (
              <article
                key={post.id}
                className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm"
              >
                <div className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-black text-white shadow-xs"
                      style={{ backgroundColor: author.avatarColor }}
                    >
                      {author.avatarInitials}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-sm font-extrabold text-slate-900">{author.name}</span>
                        <StaffRoleBadge role={author.staffRole} compact />
                        <ShoeGradeBadge grade={author.shoeGrade} compact />
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                        <span>{formatRelativeTime(post.createdAt)}</span>
                        <span>·</span>
                        <span className="font-semibold text-slate-500">
                          {workout?.deviceLabel || watchMeta.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  {sportMeta && (
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${sportMeta.bgLight} ${sportMeta.textLight}`}
                    >
                      {sportMeta.emoji} {sportMeta.shortLabel}
                    </span>
                  )}
                </div>

                <div className="px-4">
                  {post.photoUrl ? (
                    <div className="relative overflow-hidden rounded-2xl bg-slate-900">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.photoUrl}
                        alt={post.caption}
                        className="max-h-72 w-full object-cover"
                      />
                      {workout && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3.5 text-white">
                          <div className="text-[11px] font-bold text-[#CCFF00]">
                            ConnectGRC · {workout.title}
                          </div>
                          <div className="mt-1 flex items-center gap-3 tabular-nums text-xs font-black">
                            {workout.sportType !== 'weight' && (
                              <>
                                <span>{workout.distanceKm.toFixed(2)} km</span>
                                <span>{formatSecToDuration(workout.durationSec)}</span>
                                <span>{formatPace(workout.avgPaceSec)}/km</span>
                              </>
                            )}
                            {workout.avgHr && <span>❤️ {workout.avgHr}</span>}
                            {workout.avgCadence && <span>⚡ {workout.avgCadence}</span>}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : workout && workout.routePoints.length >= 2 ? (
                    <div className="relative">
                      <RouteMapSvg
                        points={workout.routePoints}
                        height={165}
                        accentColor={sportMeta?.color || '#FF4D2E'}
                      />
                      <div className="pointer-events-none absolute right-2.5 top-2.5 rounded-xl bg-black/65 px-2.5 py-1.5 text-right text-white backdrop-blur">
                        <div className="tabular-nums text-sm font-black text-[#CCFF00]">
                          {workout.distanceKm.toFixed(2)} km
                        </div>
                        <div className="tabular-nums text-[10px] font-bold text-slate-200">
                          {formatSecToDuration(workout.durationSec)} ·{' '}
                          {formatPace(workout.avgPaceSec)}/km
                        </div>
                      </div>
                    </div>
                  ) : workout && workout.sportType === 'weight' ? (
                    <div className="rounded-2xl bg-gradient-to-br from-violet-950 via-slate-900 to-indigo-950 p-4 text-white">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black text-violet-300">
                          <Dumbbell className="h-4 w-4" />
                          웨이트 트레이닝 기록
                        </span>
                        <span className="tabular-nums text-sm font-black text-[#CCFF00]">
                          {Math.round(workout.durationSec / 60)}분 ·{' '}
                          {workout.weightNotes?.totalSets ?? 12}세트
                        </span>
                      </div>
                      {workout.weightNotes && (
                        <>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {workout.weightNotes.muscleGroups.map((g) => (
                              <span
                                key={g}
                                className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold"
                              >
                                #{g}
                              </span>
                            ))}
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-slate-300">
                            {workout.weightNotes.summary}
                          </p>
                        </>
                      )}
                    </div>
                  ) : null}

                  {workout && (
                    <div className="mt-2.5 flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2.5 tabular-nums font-bold text-slate-700">
                        {workout.sportType !== 'weight' && (
                          <span>{workout.distanceKm.toFixed(2)} km</span>
                        )}
                        {workout.avgHr && (
                          <span className="inline-flex items-center gap-0.5 text-rose-600">
                            <Heart className="h-3 w-3" /> {workout.avgHr} bpm
                          </span>
                        )}
                        {workout.avgCadence && (
                          <span className="inline-flex items-center gap-0.5 text-cyan-700">
                            <Zap className="h-3 w-3" /> {workout.avgCadence} spm
                          </span>
                        )}
                        <span className="text-slate-500">{workout.calories} kcal</span>
                      </div>

                      {workout.sportType !== 'weight' && (
                        <Link
                          href={`/compare?w1=${workout.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-extrabold text-[#FF4D2E] shadow-xs"
                        >
                          <GitCompareArrows className="h-3 w-3" />
                          비교/조언
                        </Link>
                      )}
                    </div>
                  )}

                  <p className="mt-2.5 text-[13px] leading-relaxed text-slate-800">{post.caption}</p>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <div className="flex items-center gap-1.5">
                      {REACTION_ITEMS.map((item) => {
                        const list = post.reactions[item.key] ?? [];
                        const reacted = currentUser ? list.includes(currentUser.id) : false;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleToggleReaction(post.id, item.key)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition active:scale-95 ${
                              reacted
                                ? 'border-[#FF4D2E]/40 bg-orange-50 text-[#FF4D2E]'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <span>{item.emoji}</span>
                            {list.length > 0 && (
                              <span className="tabular-nums text-[11px]">{list.length}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                      <MessageCircle className="h-3.5 w-3.5" />
                      {postComments.length}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 space-y-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                  {postComments.map((c) => {
                    const commenter = db.users.find((u) => u.id === c.authorId);
                    return (
                      <div key={c.id} className="text-xs leading-relaxed">
                        <span className="font-extrabold text-slate-900">{commenter?.name}</span>{' '}
                        {c.metricTag && (
                          <span className="mr-1 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-black text-[#FF4D2E]">
                            {c.metricTag}
                          </span>
                        )}
                        <span className="text-slate-700">{c.body}</span>
                      </div>
                    );
                  })}

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={commentInputs[post.id] || ''}
                      onChange={(e) =>
                        setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddComment(post.id, post.workoutId);
                        }
                      }}
                      placeholder="응원 댓글을 남겨보세요..."
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-[#FF4D2E] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddComment(post.id, post.workoutId)}
                      className="rounded-xl bg-slate-900 p-2 text-white hover:bg-slate-800"
                      aria-label="댓글 등록"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
          <div className="w-full max-w-[430px] rounded-3xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900">📸 오늘의 운동 공유</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePost} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600">연결할 내 운동 기록</label>
                <select
                  value={selectedWorkoutId}
                  onChange={(e) => setSelectedWorkoutId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold focus:border-[#FF4D2E] focus:outline-none"
                >
                  <option value="">운동 기록 선택 (또는 소감만 공유)</option>
                  {myWorkouts.map((w) => (
                    <option key={w.id} value={w.id}>
                      {SPORT_META[w.sportType].emoji} {w.title} ({w.distanceKm}km)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">인증 사진 (선택)</label>
                <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-4 text-xs font-bold text-slate-500 hover:border-[#FF4D2E]/50">
                  <ImagePlus className="h-5 w-5 text-[#FF4D2E]" />
                  <span>{photoDataUrl ? '다른 사진으로 변경' : '갤러리/카메라에서 사진 선택'}</span>
                  <input type="file" accept="image/*" onChange={handlePhotoPick} className="hidden" />
                </label>
                {photoDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoDataUrl}
                    alt="미리보기"
                    className="mt-2 max-h-40 w-full rounded-2xl object-cover"
                  />
                )}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">오늘 운동 소감</label>
                <textarea
                  rows={3}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="오늘 달리기 어땠나요? 크루원들과 기록과 기분을 나눠보세요!"
                  className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-xs focus:border-[#FF4D2E] focus:outline-none"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={!caption.trim()}
                className="w-full rounded-2xl bg-[#FF4D2E] py-3 text-sm font-black text-white hover:bg-orange-600 disabled:opacity-50"
              >
                크루 피드에 공유하기
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
