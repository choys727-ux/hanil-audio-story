'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { thumbnailUrl } from '@/lib/thumbnailUrl';
import {
  getAllOfflineEpisodes,
  getOfflineEpisodeById,
  removeOfflineEpisode,
  saveEpisodeOffline,
} from '@/lib/offlineAudio';

type ScriptLine = {
  id: string;
  lineOrder: number;
  origText: string;
  transText: string;
  startSec: number | null;
};

type Creator = {
  id: string;
  avatarEmoji: string;
  nameKo: string;
  nameJa: string;
  regionKo: string;
  regionJa: string;
  seriesKo: string;
  seriesJa: string;
  bioKo: string;
  bioJa: string;
  isVerified: boolean;
};

type Episode = {
  id: string;
  epNum: number;
  origLang: 'KO' | 'JA';
  titleKo: string;
  titleJa: string;
  audioUrl: string;
  imageUrls: string[];
  durationSec: number;
  playCount: number;
  likeCount?: number;
  _count?: { comments: number };
  creator: Creator;
  scripts: ScriptLine[];
};

type CurrentUser = {
  id: string;
  email: string;
  nickname: string;
  preferredLang: 'KO' | 'JA';
  role: 'LISTENER' | 'CREATOR' | 'SUPER_ADMIN';
  creator?: { id: string } | null;
};

type EpisodeComment = {
  id: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    nickname: string;
    role: 'LISTENER' | 'CREATOR' | 'SUPER_ADMIN';
  };
};

const QUEUE_STORAGE_KEY = 'hanil_audio_saved_queue_v1';
const MY_LIKES_STORAGE_KEY = 'hanil_audio_my_liked_ids_v1';
const PRON_DELIMITER = '\n[[PRON]]\n';
const PAGE_STEP = 6;

function parsePackedTrans(rawTrans: string): { translation: string; pronunciation: string } {
  if (!rawTrans) return { translation: '', pronunciation: '' };
  const idx = rawTrans.indexOf(PRON_DELIMITER);
  if (idx === -1) return { translation: rawTrans, pronunciation: '' };
  return {
    translation: rawTrans.slice(0, idx),
    pronunciation: rawTrans.slice(idx + PRON_DELIMITER.length),
  };
}

export default function HomePage() {
  const [lang, setLang] = useState<'KO' | 'JA'>('KO');
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // 검색 · 언어 · 정렬 · 작가별 필터 · 노출 개수 페이징 상태
  const [searchQuery, setSearchQuery] = useState('');
  const [origFilter, setOrigFilter] = useState<'ALL' | 'KO' | 'JA' | 'OFFLINE'>('ALL');
  const [sortBy, setSortBy] = useState<'LATEST' | 'POPULAR' | 'COMMENTS'>('LATEST');
  const [selectedCreatorFilter, setSelectedCreatorFilter] = useState<{
    id: string;
    nameKo: string;
    nameJa: string;
  } | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_STEP);

  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [offlineIds, setOfflineIds] = useState<Set<string>>(new Set());
  const [savingOfflineId, setSavingOfflineId] = useState<string | null>(null);

  // 익명 좋아요 카운트 & 댓글 개수 카운트
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [myLikedIds, setMyLikedIds] = useState<Set<string>>(new Set());

  // 댓글 상태
  const [comments, setComments] = useState<EpisodeComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [translatedComments, setTranslatedComments] = useState<Record<string, string>>({});
  const [translatingCommentId, setTranslatingCommentId] = useState<string | null>(null);

  const [queue, setQueue] = useState<Episode[]>([]);
  const [queueHydrated, setQueueHydrated] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [isRadioMode, setIsRadioMode] = useState(false);
  const [activeEp, setActiveEp] = useState<Episode | null>(null);
  const [resolvedAudioSrc, setResolvedAudioSrc] = useState<string>('');
  const [isPlayingOfflineSource, setIsPlayingOfflineSource] = useState(false);

  const [playbackRate, setPlaybackRate] = useState<0.8 | 1.0 | 1.2>(1.0);
  const [sleepMode, setSleepMode] = useState<'OFF' | '15M' | '30M' | 'END_OF_EP'>('OFF');
  const [sleepRemainSec, setSleepRemainSec] = useState<number | null>(null);
  const [scriptFontSize, setScriptFontSize] = useState<'base' | 'lg' | 'xl'>('base');
  const [showBilingual, setShowBilingual] = useState(true);
  const [showPronunciation, setShowPronunciation] = useState(true);
  const [autoScrollScript, setAutoScrollScript] = useState(true);

  const [photoIdx, setPhotoIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const episodeRequestRef = useRef(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const scriptBoxRef = useRef<HTMLDivElement | null>(null);
  const commentSectionRef = useRef<HTMLDivElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const sharedEpHandledRef = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setQueue(parsed);
      }
      const likedRaw = localStorage.getItem(MY_LIKES_STORAGE_KEY);
      if (likedRaw) {
        const parsedLikes = JSON.parse(likedRaw);
        if (Array.isArray(parsedLikes)) setMyLikedIds(new Set(parsedLikes));
      }
    } catch {
      // ignore
    } finally {
      setQueueHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!queueHydrated) return;
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
    } catch {
      // ignore
    }
  }, [queue, queueHydrated]);

  // 검색/필터/정렬이 바뀌면 노출 개수를 초기값(6개)으로 리셋
  useEffect(() => {
    setVisibleCount(PAGE_STEP);
  }, [searchQuery, origFilter, sortBy, selectedCreatorFilter]);

  const refreshLikeCounts = useCallback(async () => {
    try {
      const res = await fetch('/api/episodes/init/like', { cache: 'no-store' });
      const data = await res.json();
      if (data?.likes && typeof data.likes === 'object') {
        setLikeCounts(data.likes);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshLikeCounts();
  }, [refreshLikeCounts]);

  const handleToggleLike = async (e: React.MouseEvent, ep: Episode) => {
    e.stopPropagation();
    const alreadyLiked = myLikedIds.has(ep.id);
    const nextLiked = new Set(myLikedIds);
    if (alreadyLiked) nextLiked.delete(ep.id);
    else nextLiked.add(ep.id);

    setMyLikedIds(nextLiked);
    try {
      localStorage.setItem(MY_LIKES_STORAGE_KEY, JSON.stringify(Array.from(nextLiked)));
    } catch {
      // ignore
    }

    setLikeCounts((prev) => ({
      ...prev,
      [ep.id]: Math.max(0, (prev[ep.id] ?? ep.likeCount ?? 0) + (alreadyLiked ? -1 : 1)),
    }));

    try {
      const res = await fetch(`/api/episodes/${ep.id}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: alreadyLiked ? 'UNLIKE' : 'LIKE' }),
      });
      const data = await res.json();
      if (res.ok && typeof data.likeCount === 'number') {
        setLikeCounts((prev) => ({ ...prev, [ep.id]: data.likeCount }));
      }
    } catch {
      // ignore
    }
  };

  const fetchComments = useCallback(async (episodeId: string) => {
    setCommentsLoading(true);
    setTranslatedComments({});
    try {
      const res = await fetch(`/api/episodes/${episodeId}/comments`, { cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data.comments)) {
        setComments(data.comments);
        setCommentCounts((prev) => ({ ...prev, [episodeId]: data.comments.length }));
      } else {
        setComments([]);
      }
    } catch {
      setComments([]);
    } finally {
      setCommentsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeEp?.id) {
      fetchComments(activeEp.id);
    } else {
      setComments([]);
    }
  }, [activeEp?.id, fetchComments]);

  const handleCreateComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEp || !commentInput.trim()) return;

    setSubmittingComment(true);
    try {
      const res = await fetch(`/api/episodes/${activeEp.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: commentInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.comment) {
        setComments((prev) => [data.comment, ...prev]);
        setCommentCounts((prev) => ({
          ...prev,
          [activeEp.id]: (prev[activeEp.id] ?? activeEp._count?.comments ?? 0) + 1,
        }));
        setCommentInput('');
        setToastMsg('💬 소중한 감상 댓글이 등록되었습니다.');
      } else {
        alert(data.error || '댓글 등록에 실패했습니다.');
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!activeEp) return;
    if (!confirm('이 댓글을 삭제하시겠습니까?')) return;

    const res = await fetch(
      `/api/episodes/${activeEp.id}/comments?commentId=${encodeURIComponent(commentId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setCommentCounts((prev) => ({
        ...prev,
        [activeEp.id]: Math.max(0, (prev[activeEp.id] ?? activeEp._count?.comments ?? 1) - 1),
      }));
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || '댓글 삭제에 실패했습니다.');
    }
  };

  const handleTranslateComment = async (comment: EpisodeComment) => {
    if (translatedComments[comment.id]) {
      setTranslatedComments((prev) => {
        const next = { ...prev };
        delete next[comment.id];
        return next;
      });
      return;
    }

    setTranslatingCommentId(comment.id);
    try {
      const hasHangul = /[가-힣]/.test(comment.content);
      const sourceLang = hasHangul ? 'KO' : 'JA';
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: comment.content, sourceLang }),
      });
      const data = await res.json();
      if (res.ok && data.translatedText) {
        setTranslatedComments((prev) => ({
          ...prev,
          [comment.id]: data.translatedText,
        }));
      }
    } finally {
      setTranslatingCommentId(null);
    }
  };

  const refreshOfflineList = useCallback(async () => {
    try {
      const saved = await getAllOfflineEpisodes();
      setOfflineIds(new Set(saved.map((item) => item.id)));
      return saved;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    refreshOfflineList();
  }, [refreshOfflineList]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isWelcome = params.get('welcome') === '1';
    const isRegistered = params.get('registered') === '1';
    const isLoggedOut = params.get('loggedOut') === '1';

    if (isWelcome || isRegistered || isLoggedOut) {
      window.history.replaceState({}, '', '/');
    }

    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        const u: CurrentUser | null = data.user || null;
        setUser(u);
        if (u) {
          if (u.preferredLang === 'JA') setLang('JA');
          if (isRegistered) {
            setToastMsg(`🎉 ${u.nickname}님, 회원가입 및 로그인이 완료되었습니다!`);
          } else if (isWelcome) {
            setToastMsg(`✅ ${u.nickname}님, 환영합니다! 현재 로그인 상태입니다.`);
          }
        } else if (isLoggedOut) {
          setToastMsg('로그아웃되었습니다.');
        }
      })
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 4000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    if (sleepMode !== '15M' && sleepMode !== '30M') {
      setSleepRemainSec(null);
      return;
    }
    const initialSec = sleepMode === '15M' ? 15 * 60 : 30 * 60;
    setSleepRemainSec(initialSec);

    const timer = setInterval(() => {
      setSleepRemainSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (audioRef.current) audioRef.current.pause();
          setIsPlaying(false);
          setSleepMode('OFF');
          setToastMsg('🌙 설정한 취침 시간이 되어 재생을 멈췄습니다.');
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [sleepMode]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, resolvedAudioSrc]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setToastMsg('로그아웃되었습니다.');
  };

  const fetchEpisodes = useCallback(
    async (q: string, filter: 'ALL' | 'KO' | 'JA' | 'OFFLINE') => {
      const requestId = ++episodeRequestRef.current;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      setLoading(true);
      setLoadError(false);
      try {
        if (filter === 'OFFLINE') {
          const saved = await Promise.race([
            getAllOfflineEpisodes(),
            new Promise<never>((_, reject) => {
              controller.signal.addEventListener('abort', () => reject(new Error('Storage timeout')), { once: true });
            }),
          ]);
          if (requestId !== episodeRequestRef.current) return;
          const keyword = q.trim().toLowerCase();
          const filtered = keyword
            ? saved.filter(
                (ep) =>
                  ep.titleKo.toLowerCase().includes(keyword) ||
                  ep.titleJa.toLowerCase().includes(keyword) ||
                  ep.creator.nameKo.toLowerCase().includes(keyword) ||
                  ep.creator.nameJa.toLowerCase().includes(keyword)
              )
            : saved;
          setEpisodes(filtered);
          return;
        }

        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (filter !== 'ALL') params.set('lang', filter);

        const res = await fetch(`/api/episodes?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Episode request failed');
        const data = await res.json();
        if (requestId !== episodeRequestRef.current) return;
        if (!Array.isArray(data.episodes)) throw new Error('Invalid episode response');
        if (Array.isArray(data.episodes)) {
          setEpisodes(data.episodes);
          const cMap: Record<string, number> = {};
          for (const item of data.episodes) {
            if (typeof item?._count?.comments === 'number') {
              cMap[item.id] = item._count.comments;
            }
          }
          setCommentCounts((prev) => ({ ...prev, ...cMap }));
        }
      } catch {
        if (requestId !== episodeRequestRef.current) return;
        setLoadError(true);
        setEpisodes([]);
      } finally {
        clearTimeout(timeout);
        if (requestId === episodeRequestRef.current) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchEpisodes(searchQuery, origFilter);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, origFilter, fetchEpisodes]);

  // 작가별 필터 + 정렬(최신순 / 인기순 / 댓글순) 적용된 목록 계산
  const processedEpisodes = useMemo(() => {
    let list = [...episodes];

    if (selectedCreatorFilter) {
      list = list.filter((ep) => ep.creator.id === selectedCreatorFilter.id);
    }

    if (sortBy === 'POPULAR') {
      list.sort((a, b) => {
        const likeA = likeCounts[a.id] ?? a.likeCount ?? 0;
        const likeB = likeCounts[b.id] ?? b.likeCount ?? 0;
        if (likeB !== likeA) return likeB - likeA;
        return (b.playCount || 0) - (a.playCount || 0);
      });
    } else if (sortBy === 'COMMENTS') {
      list.sort((a, b) => {
        const comA = commentCounts[a.id] ?? a._count?.comments ?? 0;
        const comB = commentCounts[b.id] ?? b._count?.comments ?? 0;
        if (comB !== comA) return comB - comA;
        return (b.playCount || 0) - (a.playCount || 0);
      });
    }

    return list;
  }, [episodes, selectedCreatorFilter, sortBy, likeCounts, commentCounts]);

  const visibleEpisodes = useMemo(
    () => processedEpisodes.slice(0, visibleCount),
    [processedEpisodes, visibleCount]
  );

  const hasMoreEpisodes = visibleCount < processedEpisodes.length;

  const handleToggleOffline = async (e: React.MouseEvent, ep: Episode) => {
    e.stopPropagation();
    if (offlineIds.has(ep.id)) {
      await removeOfflineEpisode(ep.id);
      await refreshOfflineList();
      setToastMsg(`🗑️ "${ep.titleKo}" 기기 저장본을 삭제했습니다.`);
      if (origFilter === 'OFFLINE') {
        fetchEpisodes(searchQuery, 'OFFLINE');
      }
      return;
    }

    setSavingOfflineId(ep.id);
    try {
      await saveEpisodeOffline(ep);
      await refreshOfflineList();
      setToastMsg(`⬇️ "${ep.titleKo}" 오프라인 기기 저장 완료!`);
    } catch {
      alert('오프라인 저장 중 오류가 발생했습니다. 네트워크 연결을 확인해 주세요.');
    } finally {
      setSavingOfflineId(null);
    }
  };

  const handleToggleQueueItem = (e: React.MouseEvent, ep: Episode) => {
    e.stopPropagation();
    setQueue((prev) => {
      const exists = prev.some((item) => item.id === ep.id);
      if (exists) {
        const next = prev.filter((item) => item.id !== ep.id);
        setToastMsg(`연속 큐에서 "${ep.titleKo}" 제외됨 (현재 ${next.length}곡)`);
        return next;
      }
      const next = [...prev, ep];
      setToastMsg(`✅ 연속 큐에 "${ep.titleKo}" 담김 (${next.length}번 순서)`);
      return next;
    });
  };

  const handleShareEpisode = async (e: React.MouseEvent, ep: Episode) => {
    e.stopPropagation();
    const shareUrl = `${window.location.origin}/?ep=${encodeURIComponent(ep.id)}`;
    const shareTitle = lang === 'KO' ? ep.titleKo : ep.titleJa;
    const shareText = `[한·일 오디오 스토리] ${ep.creator.nameKo} - ${shareTitle}`;

    try {
      if (navigator.share) {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        return;
      }
    } catch {
      // fallback
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      setToastMsg('🔗 이야기 링크가 복사되었습니다. 카카오톡이나 메시지에 붙여넣어 공유하세요!');
    } catch {
      prompt('아래 링크를 복사해 공유하세요:', shareUrl);
    }
  };

  const startPlayback = useCallback(
    async (ep: Episode, radioSequence: boolean) => {
      setIsRadioMode(radioSequence);
      setAutoScrollScript(true);

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }

      let nextSrc = ep.audioUrl;
      let offlineUsed = false;
      try {
        const offlineRec = await getOfflineEpisodeById(ep.id);
        if (offlineRec?.audioBlob) {
          const blobUrl = URL.createObjectURL(offlineRec.audioBlob);
          objectUrlRef.current = blobUrl;
          nextSrc = blobUrl;
          offlineUsed = true;
        }
      } catch {
        // fallback
      }

      setActiveEp(ep);
      setResolvedAudioSrc(nextSrc);
      setIsPlayingOfflineSource(offlineUsed);
      setPhotoIdx(0);
      setCurrentTime(0);
      setIsPlaying(true);

      if (scriptBoxRef.current) {
        scriptBoxRef.current.scrollTop = 0;
      }

      setTimeout(async () => {
        if (audioRef.current) {
          audioRef.current.playbackRate = playbackRate;
          try {
            await audioRef.current.play();
          } catch {
            setIsPlaying(false);
          }
        }
      }, 60);

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        fetch(`/api/episodes/${ep.id}/listen`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventType: 'PLAY_START', watchedSec: 0 }),
        })
          .then((res) => res.json())
          .then((data) => {
            if (typeof data.playCount === 'number') {
              setEpisodes((prev) =>
                prev.map((item) =>
                  item.id === ep.id ? { ...item, playCount: data.playCount } : item
                )
              );
            }
          })
          .catch(() => {});
      }
    },
    [playbackRate]
  );

  const handleSeekToLine = async (
    lineIdx: number,
    totalLines: number,
    explicitStartSec: number | null
  ) => {
    if (!activeEp || !audioRef.current) return;
    const targetSec =
      typeof explicitStartSec === 'number' && explicitStartSec >= 0
        ? explicitStartSec
        : totalLines > 0
        ? Math.floor((activeEp.durationSec / totalLines) * lineIdx)
        : 0;

    audioRef.current.currentTime = Math.min(activeEp.durationSec, targetSec);
    setCurrentTime(targetSec);
    if (!isPlaying) {
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    if (sharedEpHandledRef.current || episodes.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get('ep');
    if (sharedId) {
      sharedEpHandledRef.current = true;
      const found = episodes.find((item) => item.id === sharedId);
      if (found) {
        setActiveEp(found);
        setResolvedAudioSrc(found.audioUrl);
        setToastMsg(`🎧 공유된 이야기 "${found.titleKo}"를 불러왔습니다. 재생 버튼을 눌러 들어보세요.`);
      }
    }
  }, [episodes]);

  const handleCardClick = async (ep: Episode) => {
    if (activeEp?.id === ep.id && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        await audioRef.current.play();
        setIsPlaying(true);
      }
      return;
    }
    const inQueue = queue.some((item) => item.id === ep.id);
    await startPlayback(ep, inQueue);
  };

  const handlePlayQueuedRadio = async () => {
    if (queue.length === 0) {
      setToastMsg('먼저 듣고 싶은 이야기의 [+ 연속 큐]를 눌러 담아주세요.');
      return;
    }
    setQueueOpen(true);
    setToastMsg(`📻 연속 큐에 담긴 ${queue.length}개의 이야기를 순서대로 재생합니다.`);
    await startPlayback(queue[0], true);
  };

  const handlePlayOfflineAll = async () => {
    const saved = await getAllOfflineEpisodes();
    if (saved.length === 0) {
      setToastMsg('기기에 저장된 오프라인 이야기가 없습니다. 카드의 [⬇️ 기기 저장]을 먼저 눌러주세요.');
      return;
    }
    setQueue(saved);
    setQueueOpen(true);
    setToastMsg(`💾 기기 보관함의 ${saved.length}개 이야기를 오프라인으로 연속 재생합니다.`);
    await startPlayback(saved[0], true);
  };

  const playAdjacentInQueue = useCallback(
    async (direction: 'NEXT' | 'PREV') => {
      if (queue.length === 0) return;
      if (!activeEp) {
        await startPlayback(queue[0], true);
        return;
      }
      const idx = queue.findIndex((item) => item.id === activeEp.id);
      if (idx === -1) {
        await startPlayback(queue[0], true);
        return;
      }
      const nextIdx =
        direction === 'NEXT'
          ? (idx + 1) % queue.length
          : idx === 0
          ? queue.length - 1
          : idx - 1;
      await startPlayback(queue[nextIdx], true);
    },
    [activeEp, queue, startPlayback]
  );

  const handleAudioEnded = async () => {
    setIsPlaying(false);
    if (sleepMode === 'END_OF_EP') {
      setSleepMode('OFF');
      setToastMsg('🌙 현재 이야기가 끝나 취침 예약 정지가 완료되었습니다.');
      return;
    }
    if (!isRadioMode || !activeEp || queue.length === 0) return;
    const idx = queue.findIndex((item) => item.id === activeEp.id);
    if (idx !== -1 && idx + 1 < queue.length) {
      await startPlayback(queue[idx + 1], true);
    } else if (idx !== -1 && idx + 1 === queue.length) {
      setToastMsg('📻 연속 큐에 담긴 모든 이야기를 다 들었습니다.');
    }
  };

  useEffect(() => {
    if (!activeEp || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    const title = lang === 'KO' ? activeEp.titleKo : activeEp.titleJa;
    const artist = lang === 'KO' ? activeEp.creator.nameKo : activeEp.creator.nameJa;
    const album = lang === 'KO' ? activeEp.creator.seriesKo : activeEp.creator.seriesJa;
    const artworkUrl = activeEp.imageUrls?.[0] || '/icon-512.svg';

    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist,
      album,
      artwork: [{ src: artworkUrl, sizes: '512x512', type: 'image/png' }],
    });

    navigator.mediaSession.setActionHandler('play', async () => {
      if (audioRef.current) {
        await audioRef.current.play();
        setIsPlaying(true);
      }
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      if (audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    });
    navigator.mediaSession.setActionHandler('previoustrack', () => {
      playAdjacentInQueue('PREV');
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      playAdjacentInQueue('NEXT');
    });
  }, [activeEp, lang, playAdjacentInQueue]);

  useEffect(() => {
    if (!isPlaying || !activeEp || activeEp.durationSec <= 0) return;
    const progress = Math.min(1, Math.max(0, currentTime / activeEp.durationSec));

    if (autoScrollScript && scriptBoxRef.current) {
      const box = scriptBoxRef.current;
      const maxScroll = box.scrollHeight - box.clientHeight;
      if (maxScroll > 0) {
        box.scrollTop = maxScroll * progress;
      }
    }

    if (activeEp.imageUrls && activeEp.imageUrls.length > 1) {
      const nextPhoto = Math.min(
        activeEp.imageUrls.length - 1,
        Math.floor(progress * activeEp.imageUrls.length)
      );
      setPhotoIdx(nextPhoto);
    }
  }, [currentTime, isPlaying, activeEp, autoScrollScript]);

  const formatSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formatCommentDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
    } catch {
      return '';
    }
  };

  const scriptTextClass =
    scriptFontSize === 'xl'
      ? 'text-lg sm:text-xl leading-relaxed'
      : scriptFontSize === 'lg'
      ? 'text-base sm:text-lg leading-relaxed'
      : 'text-sm sm:text-base leading-relaxed';

  const activeLineIndex = React.useMemo(() => {
    if (!activeEp || activeEp.scripts.length === 0 || activeEp.durationSec <= 0) return -1;
    const ratio = Math.min(0.999, Math.max(0, currentTime / activeEp.durationSec));
    return Math.floor(ratio * activeEp.scripts.length);
  }, [activeEp, currentTime]);

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 pb-40">
      {/* 상단 헤더 */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">🎧</span>
            <div>
              <h1 className="font-bold text-base sm:text-lg tracking-tight text-stone-900">
                {lang === 'KO' ? '한·일 오디오 스토리' : '日韓オーディオストーリー'}
              </h1>
              <p className="hidden sm:block text-xs text-stone-500">
                {lang === 'KO'
                  ? '목소리와 사진으로 잇는 서울과 도쿄의 밤'
                  : '声と写真でつながるソウルと東京の夜'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {authChecked && (
              <>
                {user ? (
                  <>
                    <Link
                      href="/studio"
                      className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-stone-950 shadow-sm transition"
                    >
                      {lang === 'KO' ? '+ 스튜디오' : '+ スタジオ'}
                    </Link>

                    <Link
                      href="/mypage"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 transition"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span>{user.nickname}</span>
                    </Link>

                    <button
                      onClick={handleLogout}
                      className="hidden sm:inline-block px-2.5 py-1.5 rounded-full text-xs font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition"
                    >
                      {lang === 'KO' ? '로그아웃' : 'ログアウト'}
                    </button>
                  </>
                ) : (
                  <Link
                    href="/login"
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-stone-900 hover:bg-stone-700 text-white transition"
                  >
                    {lang === 'KO' ? '로그인 / 가입' : 'ログイン'}
                  </Link>
                )}
              </>
            )}

            <div className="flex items-center bg-stone-100 p-1 rounded-full border border-stone-200">
              <button
                onClick={() => setLang('KO')}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition ${
                  lang === 'KO'
                    ? 'bg-stone-900 text-white shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                한국어
              </button>
              <button
                onClick={() => setLang('JA')}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition ${
                  lang === 'JA'
                    ? 'bg-stone-900 text-white shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                日本語
              </button>
            </div>
          </div>
        </div>

        {toastMsg && (
          <div className="bg-emerald-600 text-white text-xs font-semibold py-2 px-4 text-center shadow-sm">
            {toastMsg}
          </div>
        )}
      </header>

      {/* 메인 콘텐츠 */}
      <main className="max-w-4xl mx-auto px-4 pt-6 space-y-6">
        {/* 검색창 · 언어/보관함 필터 · 정렬(최신/인기/댓글순) · 작가 필터 바 */}
        <section className="bg-white border border-stone-200 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 text-sm">
              🔍
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'KO'
                  ? '제목, 작가, 도시(성수동·교토), 대본 문장으로 검색...'
                  : 'タイトル、クリエイター、都市、スクリプトで検索...'
              }
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-sm focus:outline-none focus:bg-white focus:border-amber-500 transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400 hover:text-stone-700"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center flex-wrap gap-1.5">
              {(['ALL', 'OFFLINE'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setOrigFilter(tab)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                    origFilter === tab
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {tab === 'ALL'
                    ? lang === 'KO'
                      ? '전체 언어'
                      : 'すべて'
                    : `💾 기기 보관함 (${offlineIds.size})`}
                </button>
              ))}
            </div>

            {/* 국가별 원음 필터와 정렬: 선택한 국가 안에서 정렬 */}
            <div className="flex flex-wrap items-center gap-0.5 bg-stone-100 p-0.5 rounded-2xl border border-stone-200 text-xs">
              {([
                { id: 'KO', labelKo: '🇰🇷 한국', labelJa: '🇰🇷 韓国' },
                { id: 'JA', labelKo: '🇯🇵 일본', labelJa: '🇯🇵 日本' },
              ] as const).map((country) => (
                <button
                  key={country.id}
                  type="button"
                  aria-pressed={origFilter === country.id}
                  onClick={() => setOrigFilter(origFilter === country.id ? 'ALL' : country.id)}
                  className={`px-2.5 py-1 rounded-full font-bold transition ${
                    origFilter === country.id
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {lang === 'KO' ? country.labelKo : country.labelJa}
                </button>
              ))}
              <span aria-hidden="true" className="h-4 w-px bg-stone-300 mx-1" />
              {(
                [
                  { id: 'LATEST', labelKo: '최신순', labelJa: '新着順' },
                  { id: 'POPULAR', labelKo: '❤️ 인기순', labelJa: '❤️ 人気順' },
                  { id: 'COMMENTS', labelKo: '💬 댓글순', labelJa: '💬 コメント順' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortBy(s.id)}
                  aria-pressed={sortBy === s.id}
                  className={`px-2.5 py-1 rounded-full font-bold transition ${
                    sortBy === s.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {lang === 'KO' ? s.labelKo : s.labelJa}
                </button>
              ))}
            </div>
          </div>

          {/* 연속 듣기 버튼 + 활성 작가 필터 표시 */}
          <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-stone-100">
            <div className="flex items-center flex-wrap gap-2 text-xs text-stone-500">
              <span>
                {lang === 'KO'
                  ? `총 ${processedEpisodes.length}개의 이야기`
                  : `全 ${processedEpisodes.length} 件のストーリー`}
              </span>
              {selectedCreatorFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedCreatorFilter(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold transition"
                >
                  <span>
                    🎙️ {lang === 'KO' ? selectedCreatorFilter.nameKo : selectedCreatorFilter.nameJa}
                  </span>
                  <span>✕</span>
                </button>
              )}
            </div>

            <div className="flex items-center flex-wrap gap-1.5">
              <button
                type="button"
                onClick={handlePlayOfflineAll}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition shadow-xs ${
                  offlineIds.size > 0
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-stone-100 text-stone-500 hover:bg-stone-200'
                }`}
              >
                💾 {lang === 'KO' ? `기기 저장 연속 (${offlineIds.size})` : `保存済み連続 (${offlineIds.size})`}
              </button>

              <button
                type="button"
                onClick={handlePlayQueuedRadio}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition shadow-xs ${
                  queue.length > 0
                    ? 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                    : 'bg-stone-100 text-stone-500 hover:bg-stone-200'
                }`}
              >
                📻 {lang === 'KO' ? `라디오 연속 (${queue.length})` : `ラジオ連続 (${queue.length})`}
              </button>
            </div>
          </div>

          {queue.length > 0 && (
            <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                <span className="font-bold text-amber-800">📻 연속 재생 순서:</span>
                {queue.map((item, idx) => (
                  <span
                    key={item.id}
                    onClick={() => startPlayback(item, true)}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full cursor-pointer border transition ${
                      activeEp?.id === item.id
                        ? 'bg-amber-500 text-stone-950 border-amber-500 font-bold'
                        : 'bg-amber-50 text-amber-950 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <span>
                      {idx + 1}. {lang === 'KO' ? item.titleKo : item.titleJa}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleToggleQueueItem(e, item)}
                      className="ml-0.5 text-[10px] opacity-70 hover:opacity-100"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setQueue([]);
                  setIsRadioMode(false);
                }}
                className="text-[11px] text-stone-400 hover:text-red-500 underline shrink-0"
              >
                전체 비우기
              </button>
            </div>
          )}
        </section>

        {/* 에피소드 목록 (카드 높이 균일화 + 6개씩 더 보기) */}
        <section className="space-y-4">
          {loading ? (
            <div className="text-center py-12 text-stone-400 text-sm">
              {lang === 'KO' ? '이야기를 불러오는 중...' : 'ストーリーを読み込み中...'}
            </div>
          ) : loadError ? (
            <div role="alert" className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center space-y-3">
              <p className="text-sm text-stone-700">
                {origFilter === 'OFFLINE'
                  ? (lang === 'KO' ? '기기 보관함을 열지 못했습니다. 다시 시도해 주세요.' : '保存済みのストーリーを開けませんでした。再試行してください。')
                  : (lang === 'KO' ? '이야기 목록에 연결하지 못했습니다. 서버 연결을 확인한 뒤 다시 시도해 주세요.' : 'ストーリー一覧に接続できません。接続を確認して再試行してください。')}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => fetchEpisodes(searchQuery, origFilter)} className="px-4 py-2 rounded-full bg-stone-900 text-white text-xs font-bold">
                  {lang === 'KO' ? '다시 시도' : '再試行'}
                </button>
                {origFilter !== 'OFFLINE' && <button type="button" onClick={() => setOrigFilter('OFFLINE')} className="px-4 py-2 rounded-full bg-white border border-stone-300 text-xs font-bold">
                  {lang === 'KO' ? '기기 보관함 열기' : '保存済みを開く'}
                </button>}
              </div>
            </div>
          ) : processedEpisodes.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-stone-500 text-sm">
              {origFilter === 'OFFLINE'
                ? '기기에 저장된 오프라인 이야기가 없습니다. 카드의 [⬇️ 기기 저장] 버튼을 눌러 저장해 보세요.'
                : lang === 'KO'
                ? '조건에 맞는 이야기가 없습니다.'
                : '条件に一致するストーリーがありません。'}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {visibleEpisodes.map((ep, cardIdx) => {
                  const isSelected = activeEp?.id === ep.id;
                  const coverImg = thumbnailUrl(ep.imageUrls?.[0]);
                  const isSavedOffline = offlineIds.has(ep.id);
                  const queueOrder = queue.findIndex((item) => item.id === ep.id);
                  const isInQueue = queueOrder !== -1;
                  const isLiked = myLikedIds.has(ep.id);
                  const countLike = likeCounts[ep.id] ?? ep.likeCount ?? 0;
                  const countComment = commentCounts[ep.id] ?? ep._count?.comments ?? 0;
                  const firstLinePreview = ep.scripts?.[0]?.origText || '';
                  const showTopRankBadge = sortBy !== 'LATEST' && cardIdx < 3;

                  return (
                    <div
                      key={ep.id}
                      onClick={() => handleCardClick(ep)}
                      className={`cursor-pointer rounded-2xl border transition bg-white hover:shadow-sm grid grid-cols-[64px_minmax(0,1fr)] sm:grid-cols-[80px_minmax(0,1fr)] gap-x-3 gap-y-2 p-3 sm:p-4 ${
                        isSelected
                          ? 'border-amber-500 ring-2 ring-amber-500/20'
                          : 'border-stone-200'
                      }`}
                    >
                      <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-amber-50 overflow-hidden flex items-center justify-center">
                        <span className="text-2xl" aria-hidden="true">{ep.creator.avatarEmoji}</span>
                        {coverImg && (
                          <Image src={coverImg} alt="" width={160} height={160} unoptimized loading="lazy"
                            className="absolute inset-0 w-full h-full object-cover"
                            onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[10px] text-stone-500 mb-1">
                          {showTopRankBadge && <span className="font-bold text-amber-700">TOP {cardIdx + 1}</span>}
                          <span>{ep.origLang === 'KO' ? 'KR 원음' : 'JP 原音'} · EP.{ep.epNum}</span>
                        </div>
                        <h4 className="font-bold text-sm sm:text-base text-stone-900 leading-snug line-clamp-2">
                          <button type="button" className="text-left hover:text-amber-700" onClick={(e) => { e.stopPropagation(); handleCardClick(ep); }}>
                            {lang === 'KO' ? ep.titleKo : ep.titleJa}
                          </button>
                        </h4>
                        <button type="button"
                          onClick={(e) => { e.stopPropagation(); setSelectedCreatorFilter({ id: ep.creator.id, nameKo: ep.creator.nameKo, nameJa: ep.creator.nameJa }); }}
                          className="text-xs text-stone-500 hover:text-amber-700 hover:underline mt-1 truncate max-w-full">
                          {lang === 'KO' ? ep.creator.nameKo : ep.creator.nameJa} · {lang === 'KO' ? ep.creator.seriesKo : ep.creator.seriesJa}
                        </button>
                        {firstLinePreview && <p className="text-xs text-stone-500 mt-1 line-clamp-1">{firstLinePreview}</p>}
                      </div>
                      <div className="col-span-2 pt-2 border-t border-stone-100 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                            <div className="flex items-center gap-2">
                              <span>
                                ⏱ {formatSec(ep.durationSec)} · 🎧 {ep.playCount}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => handleToggleLike(e, ep)}
                                title="좋아요"
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold border transition ${
                                  isLiked
                                    ? 'bg-rose-50 text-rose-600 border-rose-200'
                                    : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-rose-50/60'
                                }`}
                              >
                                <span>{isLiked ? '❤️' : '🤍'}</span>
                                <span>{countLike}</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveEp(ep);
                                  setResolvedAudioSrc(ep.audioUrl);
                                  setTimeout(() => {
                                    commentSectionRef.current?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'start',
                                    });
                                  }, 120);
                                }}
                                title="댓글 보기 및 작성"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-stone-50 hover:bg-indigo-50 text-stone-600 hover:text-indigo-700 border border-stone-200 transition"
                              >
                                <span>💬</span>
                                <span>{countComment}</span>
                              </button>
                            </div>

                            <button type="button" onClick={(e) => { e.stopPropagation(); handleCardClick(ep); }} className="font-semibold text-amber-700 shrink-0 px-3 py-1 rounded-full bg-amber-50 hover:bg-amber-100">
                              {isSelected && isPlaying
                                ? lang === 'KO'
                                  ? '재생 중 ❚❚'
                                  : '再生中 ❚❚'
                                : lang === 'KO'
                                ? '듣기 ▶'
                                : '聴く ▶'}
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={savingOfflineId === ep.id}
                              onClick={(e) => handleToggleOffline(e, ep)}
                              className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold border transition ${
                                isSavedOffline
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                              }`}
                            >
                              {savingOfflineId === ep.id
                                ? '저장 중...'
                                : isSavedOffline
                                ? '✅ 저장됨'
                                : '⬇️ 기기 저장'}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => handleToggleQueueItem(e, ep)}
                              className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold border transition ${
                                isInQueue
                                  ? 'bg-amber-500 text-stone-950 border-amber-500 shadow-xs'
                                  : 'bg-stone-50 hover:bg-amber-50 text-stone-700 hover:text-amber-900 border-stone-200'
                              }`}
                            >
                              {isInQueue ? `✓ 큐 (${queueOrder + 1}번)` : '+ 연속 큐'}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => handleShareEpisode(e, ep)}
                              title="이야기 링크 공유"
                              className="py-1.5 px-2.5 rounded-lg text-[11px] font-bold bg-stone-50 hover:bg-stone-200 text-stone-700 border border-stone-200 transition shrink-0"
                            >
                              🔗 공유
                            </button>
                          </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 6개 단위 더 보기 페이징 버튼 */}
              {hasMoreEpisodes && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
                    className="px-6 py-2.5 rounded-full bg-white hover:bg-stone-100 text-stone-800 text-xs font-bold border border-stone-300 shadow-2xs transition cursor-pointer"
                  >
                    {lang === 'KO'
                      ? `이야기 더 보기 (+${Math.min(
                          PAGE_STEP,
                          processedEpisodes.length - visibleCount
                        )}개 · 현재 ${visibleEpisodes.length}/${processedEpisodes.length})`
                      : `もっと見る (+${Math.min(
                          PAGE_STEP,
                          processedEpisodes.length - visibleCount
                        )}件 · ${visibleEpisodes.length}/${processedEpisodes.length})`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* 선택된 에피소드 사진 슬라이드 + 한·일 이중언어 대본 + 청취자 감상 댓글 */}
        {activeEp && (
          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-6 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-2 border-b border-stone-100 pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-amber-700">
                    {activeEp.origLang === 'KO'
                      ? '🇰🇷/🇯🇵 이중언어 대본'
                      : '🇯🇵/🇰🇷 バイリンガル台本'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => handleToggleLike(e, activeEp)}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border transition ${
                      myLikedIds.has(activeEp.id)
                        ? 'bg-rose-50 text-rose-600 border-rose-200'
                        : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-rose-50'
                    }`}
                  >
                    <span>{myLikedIds.has(activeEp.id) ? '❤️' : '🤍'}</span>
                    <span>{likeCounts[activeEp.id] ?? activeEp.likeCount ?? 0}</span>
                  </button>
                  {isPlayingOfflineSource && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      💾 오프라인 기기 재생 중
                    </span>
                  )}
                  {isRadioMode && queue.length > 0 && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                      📻 연속 재생 모드 ({queue.findIndex((q) => q.id === activeEp.id) + 1}/{queue.length})
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-lg text-stone-900 mt-0.5">
                  {lang === 'KO' ? activeEp.titleKo : activeEp.titleJa}
                </h3>
              </div>

              {activeEp.scripts.length > 0 && (
                <div className="flex items-center flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowBilingual((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border transition ${
                      showBilingual
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-100 text-stone-600 border-stone-200'
                    }`}
                  >
                    {showBilingual ? '🌐 한·일 함께 보기' : '원문만 보기'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPronunciation((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border transition ${
                      showPronunciation
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-stone-100 text-stone-600 border-stone-200'
                    }`}
                  >
                    🗣️ 발음 보기
                  </button>

                  <div className="flex items-center bg-stone-100 rounded-full p-0.5 border border-stone-200 text-[11px]">
                    {(['base', 'lg', 'xl'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setScriptFontSize(sz)}
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          scriptFontSize === sz
                            ? 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-500'
                        }`}
                      >
                        {sz === 'base' ? '가' : sz === 'lg' ? '가+' : '가++'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setAutoScrollScript((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border transition ${
                      autoScrollScript
                        ? 'bg-amber-50 text-amber-900 border-amber-300'
                        : 'bg-stone-100 text-stone-600 border-stone-200 hover:bg-stone-200'
                    }`}
                  >
                    {autoScrollScript ? '📜 자동 스크롤' : '✋ 수동 보기'}
                  </button>
                </div>
              )}
            </div>

            {activeEp.imageUrls && activeEp.imageUrls.length > 0 && (
              <div className="space-y-2.5">
                <div className="relative rounded-xl overflow-hidden bg-stone-900 aspect-video max-h-80 mx-auto">
                  <img
                    src={activeEp.imageUrls[photoIdx] || activeEp.imageUrls[0]}
                    alt={`${activeEp.titleKo} 사진 ${photoIdx + 1}`}
                    className="w-full h-full object-contain"
                  />
                  {activeEp.imageUrls.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoIdx((prev) =>
                            prev === 0 ? activeEp.imageUrls.length - 1 : prev - 1
                          )
                        }
                        className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white text-sm hover:bg-black/80"
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoIdx((prev) => (prev + 1) % activeEp.imageUrls.length)
                        }
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white text-sm hover:bg-black/80"
                      >
                        ›
                      </button>
                      <span className="absolute bottom-2 right-2 px-2.5 py-0.5 rounded-full bg-black/65 text-white text-xs">
                        {photoIdx + 1} / {activeEp.imageUrls.length}
                      </span>
                    </>
                  )}
                </div>

                {activeEp.imageUrls.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {activeEp.imageUrls.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPhotoIdx(idx)}
                        className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition ${
                          photoIdx === idx ? 'border-amber-500' : 'border-transparent opacity-60'
                        }`}
                      >
                        <img src={url} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeEp.scripts.length === 0 ? (
              <p className="text-sm text-stone-400 py-6 text-center">
                {lang === 'KO' ? '등록된 대본이 없습니다.' : 'スクリプトがありません。'}
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-stone-400">
                  💡 원하는 문장을 누르면 해당 구간부터 바로 재생됩니다.
                </p>
                <div
                  ref={scriptBoxRef}
                  onWheel={() => setAutoScrollScript(false)}
                  onTouchStart={() => setAutoScrollScript(false)}
                  onPointerDown={() => setAutoScrollScript(false)}
                  className="max-h-96 overflow-y-auto pr-2 space-y-3"
                >
                  {activeEp.scripts.map((line, idx) => {
                    const { translation, pronunciation } = parsePackedTrans(line.transText);
                    const isCurrentLine = isPlaying && idx === activeLineIndex;

                    return (
                      <div
                        key={line.id}
                        onClick={() =>
                          handleSeekToLine(idx, activeEp.scripts.length, line.startSec)
                        }
                        className={`p-3 rounded-xl cursor-pointer transition space-y-1.5 ${
                          isCurrentLine
                            ? 'bg-amber-50/90 border border-amber-300 shadow-2xs'
                            : 'hover:bg-stone-50 border border-transparent'
                        }`}
                      >
                        <p className={`text-stone-900 font-medium whitespace-pre-line ${scriptTextClass}`}>
                          {line.origText}
                        </p>

                        {showBilingual && translation && (
                          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed whitespace-pre-line pl-2.5 border-l-2 border-amber-400">
                            {translation}
                          </p>
                        )}

                        {showPronunciation && pronunciation && (
                          <p className="text-xs sm:text-sm text-indigo-700 font-medium leading-relaxed whitespace-pre-line pl-2.5 border-l-2 border-indigo-300">
                            🗣️ {pronunciation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 청취자 감상 댓글 영역 */}
            <div ref={commentSectionRef} className="pt-5 border-t border-stone-200 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-stone-900">
                  💬 {lang === 'KO' ? `청취자 감상 댓글 (${comments.length})` : `リスナーコメント (${comments.length})`}
                </h4>
              </div>

              {user ? (
                <form onSubmit={handleCreateComment} className="flex gap-2">
                  <input
                    type="text"
                    maxLength={500}
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder={
                      lang === 'KO'
                        ? `${user.nickname}님의 따뜻한 감상을 남겨주세요 (최대 500자)...`
                        : `${user.nickname}さんの感想を残してください（最大500文字）...`
                    }
                    className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={submittingComment || !commentInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-700 disabled:bg-stone-300 text-white text-xs font-bold shrink-0 transition cursor-pointer"
                  >
                    {submittingComment ? '...' : lang === 'KO' ? '등록' : '投稿'}
                  </button>
                </form>
              ) : (
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs text-stone-600">
                    {lang === 'KO'
                      ? '로그인하시면 이야기에 감상 댓글을 남기실 수 있습니다.'
                      : 'ログインするとストーリーにコメントを残せます。'}
                  </span>
                  <Link
                    href="/login"
                    className="px-3 py-1.5 rounded-full bg-stone-900 text-white text-xs font-bold hover:bg-stone-700 transition"
                  >
                    {lang === 'KO' ? '로그인하기' : 'ログイン'}
                  </Link>
                </div>
              )}

              {commentsLoading ? (
                <p className="text-xs text-stone-400 py-3 text-center">댓글을 불러오는 중...</p>
              ) : comments.length === 0 ? (
                <p className="text-xs text-stone-400 py-4 text-center">
                  {lang === 'KO'
                    ? '아직 등록된 댓글이 없습니다. 첫 번째 감상을 남겨보세요!'
                    : 'まだコメントがありません。最初の感想を残してみましょう！'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {comments.map((c) => {
                    const canDelete =
                      user &&
                      (user.id === c.user.id ||
                        user.role === 'SUPER_ADMIN' ||
                        (user.creator?.id && user.creator.id === activeEp.creator.id));
                    const translated = translatedComments[c.id];

                    return (
                      <div
                        key={c.id}
                        className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-stone-900">
                              {c.user.nickname}
                            </span>
                            {c.user.role === 'CREATOR' && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-semibold">
                                작가
                              </span>
                            )}
                            <span className="text-[11px] text-stone-400">
                              {formatCommentDate(c.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={translatingCommentId === c.id}
                              onClick={() => handleTranslateComment(c)}
                              className="text-[11px] font-semibold text-indigo-700 hover:underline"
                            >
                              {translatingCommentId === c.id
                                ? '번역 중...'
                                : translated
                                ? '원문만 보기'
                                : '🌐 번역 보기'}
                            </button>

                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteComment(c.id)}
                                className="text-[11px] text-stone-400 hover:text-red-600"
                              >
                                삭제
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm text-stone-800 whitespace-pre-line leading-relaxed">
                          {c.content}
                        </p>

                        {translated && (
                          <p className="text-xs text-stone-600 bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 whitespace-pre-line">
                            {translated}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* 하단 고정 라디오 연속 재생 플레이어 */}
      {activeEp && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-stone-900 text-white border-t border-stone-800 shadow-2xl">
          {queueOpen && (
            <div className="max-w-4xl mx-auto px-4 pt-4 pb-2 border-b border-stone-800 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-amber-400">
                  📻 연속 재생 리스트 ({queue.length}곡)
                </span>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs text-stone-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRadioMode}
                      onChange={(e) => setIsRadioMode(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>리스트 순서대로 연속 재생</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setQueueOpen(false)}
                    className="text-xs text-stone-400 hover:text-white"
                  >
                    닫기 ✕
                  </button>
                </div>
              </div>

              {queue.length === 0 ? (
                <p className="text-xs text-stone-400 py-3 text-center">
                  아직 연속 큐에 담은 이야기가 없습니다. 카드 아래 [+ 연속 큐] 또는 상단 [💾 기기 저장 연속]을 눌러주세요.
                </p>
              ) : (
                <div className="max-h-44 overflow-y-auto divide-y divide-stone-800/80">
                  {queue.map((item, idx) => {
                    const current = item.id === activeEp.id;
                    const savedLocal = offlineIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        onClick={() => startPlayback(item, true)}
                        className={`py-2 px-2 flex items-center justify-between gap-2 text-xs cursor-pointer rounded ${
                          current
                            ? 'bg-amber-500/15 text-amber-300 font-bold'
                            : 'text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-stone-500 w-4">{idx + 1}.</span>
                          <span className="truncate">
                            {lang === 'KO' ? item.titleKo : item.titleJa}
                          </span>
                          {savedLocal && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-900/70 text-emerald-300 text-[10px] shrink-0">
                              기기저장
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQueue((prev) => prev.filter((qItem) => qItem.id !== item.id));
                          }}
                          className="text-stone-500 hover:text-red-400 px-1.5"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 메인 플레이어 바 */}
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => playAdjacentInQueue('PREV')}
                disabled={queue.length === 0}
                title="이전 이야기"
                className="w-8 h-8 rounded-full bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-xs flex items-center justify-center shrink-0"
              >
                ⏮
              </button>

              <button
                onClick={() => handleCardClick(activeEp)}
                className="w-10 h-10 rounded-full bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold flex items-center justify-center shrink-0 transition"
              >
                {isPlaying ? '❚❚' : '▶'}
              </button>

              <button
                type="button"
                onClick={() => playAdjacentInQueue('NEXT')}
                disabled={queue.length === 0}
                title="다음 이야기"
                className="w-8 h-8 rounded-full bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-xs flex items-center justify-center shrink-0"
              >
                ⏭
              </button>

              <div className="min-w-0 pl-1">
                <p className="text-sm font-bold truncate">
                  {lang === 'KO' ? activeEp.titleKo : activeEp.titleJa}
                </p>
                <p className="text-xs text-stone-400 truncate">
                  {activeEp.creator.avatarEmoji}{' '}
                  {lang === 'KO' ? activeEp.creator.nameKo : activeEp.creator.nameJa} ·{' '}
                  {formatSec(currentTime)} / {formatSec(activeEp.durationSec)}
                  {isPlayingOfflineSource ? ' · 💾' : ''}
                  {sleepRemainSec !== null ? ` · 🌙 ${formatSec(sleepRemainSec)}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setPlaybackRate((prev) => (prev === 1.0 ? 1.2 : prev === 1.2 ? 0.8 : 1.0))
                }
                title="재생 속도 변경"
                className="px-2.5 py-1.5 rounded-full bg-stone-800 hover:bg-stone-700 text-[11px] font-bold text-stone-200 transition"
              >
                {playbackRate.toFixed(1)}x
              </button>

              <select
                value={sleepMode}
                onChange={(e) =>
                  setSleepMode(e.target.value as 'OFF' | '15M' | '30M' | 'END_OF_EP')
                }
                title="취침 예약 정지"
                className="px-2 py-1.5 rounded-full bg-stone-800 hover:bg-stone-700 text-[11px] font-semibold text-stone-200 border border-stone-700 focus:outline-none cursor-pointer"
              >
                <option value="OFF">🌙 취침 끄기</option>
                <option value="15M">🌙 15분 뒤 정지</option>
                <option value="30M">🌙 30분 뒤 정지</option>
                <option value="END_OF_EP">🌙 이 곡 끝나면</option>
              </select>

              <button
                type="button"
                onClick={() => setQueueOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-full bg-stone-800 hover:bg-stone-700 text-xs font-semibold text-amber-400 transition"
              >
                📻 큐 ({queue.length})
              </button>
            </div>

            <audio
              ref={audioRef}
              src={resolvedAudioSrc || activeEp.audioUrl}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onEnded={handleAudioEnded}
              onPause={() => setIsPlaying(false)}
              onPlay={() => setIsPlaying(true)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
