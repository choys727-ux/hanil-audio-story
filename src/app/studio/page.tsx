'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BGM_PRESETS, BgmEngine, BgmPresetId, startBgmEngine } from '@/lib/bgmSynth';
import { trimSilenceFromAudioUrl } from '@/lib/audioProcessor';

const MAX_DURATION_SEC = 900;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_IMAGES = 5;
const PRON_DELIMITER = '\n[[PRON]]\n';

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
};

type CurrentUser = {
  id: string;
  email: string;
  nickname: string;
  role: 'LISTENER' | 'CREATOR' | 'SUPER_ADMIN';
  creator: Creator | null;
};

type ScriptItem = {
  id: string;
  lineOrder: number;
  origText: string;
  transText: string;
  startSec: number | null;
};

type MyEpisode = {
  id: string;
  epNum: number;
  origLang: 'KO' | 'JA';
  titleKo: string;
  titleJa: string;
  audioUrl: string;
  durationSec: number;
  playCount: number;
  imageUrls: string[];
  creator: Creator;
  scripts?: ScriptItem[];
};

export default function StudioPage() {
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [allCreators, setAllCreators] = useState<Creator[]>([]);
  const [myEpisodes, setMyEpisodes] = useState<MyEpisode[]>([]);

  // 기존 이야기 수정 모드 상태 (null이면 새 이야기 작성)
  const [editingEpisodeId, setEditingEpisodeId] = useState<string | null>(null);

  // 작가 채널 개설/수정 폼 상태
  const [editingChannel, setEditingChannel] = useState(false);
  const [avatarEmoji, setAvatarEmoji] = useState('🎙️');
  const [nameKo, setNameKo] = useState('');
  const [nameJa, setNameJa] = useState('');
  const [regionKo, setRegionKo] = useState('');
  const [regionJa, setRegionJa] = useState('');
  const [seriesKo, setSeriesKo] = useState('');
  const [seriesJa, setSeriesJa] = useState('');
  const [bioKo, setBioKo] = useState('');
  const [savingChannel, setSavingChannel] = useState(false);

  // 이야기 제작 폼 상태
  const [selectedCreatorId, setSelectedCreatorId] = useState('');
  const [origLang, setOrigLang] = useState<'KO' | 'JA'>('KO');
  const [titleKo, setTitleKo] = useState('');
  const [titleJa, setTitleJa] = useState('');
  const [fullScript, setFullScript] = useState('');
  const [translatedScript, setTranslatedScript] = useState('');
  const [jaPronunciationScript, setJaPronunciationScript] = useState('');
  const [translatingScript, setTranslatingScript] = useState(false);
  const [extractingScript, setExtractingScript] = useState(false);
  const [prompterSize, setPrompterSize] = useState<'base' | 'lg' | 'xl'>('lg');

  // 배경음악 & 라디오 음질 보정 상태
  const [selectedBgm, setSelectedBgm] = useState<BgmPresetId>('PIANO');
  const [bgmVolume, setBgmVolume] = useState(0.22);
  const [voiceEnhance, setVoiceEnhance] = useState(true);
  const [previewingBgmId, setPreviewingBgmId] = useState<BgmPresetId | null>(null);
  const previewEngineRef = useRef<BgmEngine | null>(null);
  const recordBgmEngineRef = useRef<BgmEngine | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);

  // 오디오 녹음 & 트리밍 상태
  const [audioMode, setAudioMode] = useState<'RECORD' | 'FILE'>('RECORD');
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [waveBars, setWaveBars] = useState<number[]>(new Array(16).fill(12));
  const [trimmingAudio, setTrimmingAudio] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<NodeJS.Timeout | null>(null);
  const waveAnimRef = useRef<number | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);

  const [audioUrl, setAudioUrl] = useState('');
  const [durationSec, setDurationSec] = useState(0);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  // 사진 첨부 상태
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [translatingTitle, setTranslatingTitle] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const stopPreviewBgm = useCallback(() => {
    if (previewEngineRef.current) {
      previewEngineRef.current.stop();
      previewEngineRef.current = null;
    }
    setPreviewingBgmId(null);
  }, []);

  const stopWaveMeter = useCallback(() => {
    if (waveAnimRef.current) {
      cancelAnimationFrame(waveAnimRef.current);
      waveAnimRef.current = null;
    }
    if (meterCtxRef.current) {
      meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    setWaveBars(new Array(16).fill(12));
  }, []);

  const loadData = useCallback(async () => {
    setAuthLoading(true);
    try {
      const meRes = await fetch('/api/auth/me', { cache: 'no-store' });
      const meData = await meRes.json();
      if (!meData.user) {
        setUser(null);
        setAuthLoading(false);
        return;
      }
      const currentUser: CurrentUser = meData.user;
      setUser(currentUser);

      if (currentUser.creator) {
        setSelectedCreatorId(currentUser.creator.id);
        setAvatarEmoji(currentUser.creator.avatarEmoji);
        setNameKo(currentUser.creator.nameKo);
        setNameJa(currentUser.creator.nameJa);
        setRegionKo(currentUser.creator.regionKo);
        setRegionJa(currentUser.creator.regionJa);
        setSeriesKo(currentUser.creator.seriesKo);
        setSeriesJa(currentUser.creator.seriesJa);
        setBioKo(currentUser.creator.bioKo);
      } else {
        setNameKo(currentUser.nickname);
      }

      const [cRes, epRes] = await Promise.all([
        fetch('/api/creators'),
        fetch('/api/episodes'),
      ]);
      const cData = await cRes.json();
      const epData = await epRes.json();

      if (Array.isArray(cData.creators)) {
        setAllCreators(cData.creators);
        if (!currentUser.creator && cData.creators.length > 0 && currentUser.role === 'SUPER_ADMIN') {
          setSelectedCreatorId(cData.creators[0].id);
        }
      }

      if (Array.isArray(epData.episodes)) {
        const filtered =
          currentUser.role === 'SUPER_ADMIN'
            ? epData.episodes
            : epData.episodes.filter(
                (ep: MyEpisode) => currentUser.creator && ep.creator.id === currentUser.creator.id
              );
        setMyEpisodes(filtered);
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (previewEngineRef.current) previewEngineRef.current.stop();
      if (recordBgmEngineRef.current) recordBgmEngineRef.current.stop();
      if (micCtxRef.current) micCtxRef.current.close().catch(() => {});
      stopWaveMeter();
    };
  }, [loadData, stopWaveMeter]);

  useEffect(() => {
    if (previewEngineRef.current) previewEngineRef.current.setVolume(bgmVolume);
    if (recordBgmEngineRef.current) recordBgmEngineRef.current.setVolume(bgmVolume);
  }, [bgmVolume]);

  const handleToggleBgmPreview = (e: React.MouseEvent, id: BgmPresetId) => {
    e.stopPropagation();
    if (id === 'NONE') {
      stopPreviewBgm();
      return;
    }
    if (previewingBgmId === id) {
      stopPreviewBgm();
      return;
    }
    stopPreviewBgm();
    const engine = startBgmEngine(id, bgmVolume, true);
    if (engine) {
      previewEngineRef.current = engine;
      setPreviewingBgmId(id);
    }
  };

  // 기존 이야기 수정 모드 진입
  const handleStartEditEpisode = (ep: MyEpisode) => {
    setEditingEpisodeId(ep.id);
    setSelectedCreatorId(ep.creator.id);
    setOrigLang(ep.origLang);
    setTitleKo(ep.titleKo);
    setTitleJa(ep.titleJa);
    setAudioUrl(ep.audioUrl);
    setDurationSec(ep.durationSec || 60);
    setImageUrls(ep.imageUrls || []);

    const lines = ep.scripts || [];
    setFullScript(lines.map((s) => s.origText).join('\n'));

    const transArr: string[] = [];
    const pronArr: string[] = [];
    lines.forEach((s) => {
      const raw = s.transText || '';
      const idx = raw.indexOf(PRON_DELIMITER);
      if (idx === -1) {
        transArr.push(raw);
        pronArr.push('');
      } else {
        transArr.push(raw.slice(0, idx));
        pronArr.push(raw.slice(idx + PRON_DELIMITER.length));
      }
    });

    setTranslatedScript(transArr.join('\n'));
    setJaPronunciationScript(pronArr.join('\n'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEditEpisode = () => {
    setEditingEpisodeId(null);
    setTitleKo('');
    setTitleJa('');
    setFullScript('');
    setTranslatedScript('');
    setJaPronunciationScript('');
    setAudioUrl('');
    setDurationSec(0);
    setImageUrls([]);
  };

  // 원고 사진/PDF 텍스트 추출 핸들러
  const handleExtractScriptFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExtractingScript(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/extract-script', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || '원고에서 글자를 추출하지 못했습니다.');
        return;
      }
      if (data.text) {
        setFullScript((prev) => (prev.trim() ? `${prev.trim()}\n\n${data.text}` : data.text));
      }
    } catch {
      alert('원고 추출 중 네트워크 오류가 발생했습니다.');
    } finally {
      setExtractingScript(false);
      e.target.value = '';
    }
  };

  const translateLinesBatch = async (rawScript: string, sourceLanguage: 'KO' | 'JA') => {
    const lines = rawScript
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return [];

    const results: string[] = [];
    for (const line of lines) {
      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: line, sourceLang: sourceLanguage }),
        });
        const data = await res.json();
        results.push(res.ok && data.translatedText ? data.translatedText : '');
      } catch {
        results.push('');
      }
    }
    return results;
  };

  const generatePronunciationsBatch = async (
    origLines: string[],
    translatedLines: string[],
    sourceLanguage: 'KO' | 'JA'
  ) => {
    const targetLines = translatedLines.length > 0 ? translatedLines : origLines;
    if (targetLines.length === 0) return [];
    const endpoint = sourceLanguage === 'KO' ? '/api/pronounce-ja' : '/api/pronounce-ko';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines: targetLines }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.pronunciations)) {
        return data.pronunciations as string[];
      }
    } catch {
      // ignore fallback
    }
    return targetLines.map(() => '');
  };

  const handleTranslateFullScript = async () => {
    if (!fullScript.trim()) {
      alert('먼저 원어 대본을 입력하거나 원고 사진·PDF를 올려주세요.');
      return;
    }
    setTranslatingScript(true);
    try {
      const origLines = fullScript
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      const translatedLines = await translateLinesBatch(fullScript, origLang);
      setTranslatedScript(translatedLines.join('\n'));

      const pronLines = await generatePronunciationsBatch(origLines, translatedLines, origLang);
      setJaPronunciationScript(pronLines.join('\n'));
    } finally {
      setTranslatingScript(false);
    }
  };

  const handleRegenerateJaPronunciation = async () => {
    const origLines = fullScript
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const transLines = translatedScript
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (transLines.length === 0 && origLines.length === 0) return;

    setTranslatingScript(true);
    try {
      const pronLines = await generatePronunciationsBatch(origLines, transLines, origLang);
      setJaPronunciationScript(pronLines.join('\n'));
    } finally {
      setTranslatingScript(false);
    }
  };

  const startWaveMeter = (micStream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      meterCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(micStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateBars = () => {
        analyser.getByteFrequencyData(dataArray);
        const bars: number[] = [];
        for (let i = 0; i < 16; i++) {
          const val = dataArray[i] || 0;
          const heightPct = Math.max(12, Math.min(100, Math.round((val / 255) * 100)));
          bars.push(heightPct);
        }
        setWaveBars(bars);
        waveAnimRef.current = requestAnimationFrame(updateBars);
      };
      updateBars();
    } catch {
      // ignore
    }
  };

  // 라디오 음질 체인(하이패스 노이즈 억제 + 컴프레서 음량 평준화) 연결 헬퍼
  const buildEnhancedMicNode = (ctx: AudioContext, micStream: MediaStream): AudioNode => {
    const source = ctx.createMediaStreamSource(micStream);
    if (!voiceEnhance) return source;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 95; // 저역 웅웅거림·숨소리 억제

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 20;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.25;

    const makeupGain = ctx.createGain();
    makeupGain.gain.value = 1.25;

    source.connect(highpass);
    highpass.connect(compressor);
    compressor.connect(makeupGain);
    return makeupGain;
  };

  const handleStartRecording = async () => {
    stopPreviewBgm();

    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      startWaveMeter(micStream);

      let targetStream: MediaStream = micStream;
      let bgmEngine: BgmEngine | null = null;

      if (selectedBgm !== 'NONE') {
        bgmEngine = startBgmEngine(selectedBgm, bgmVolume, true);
        if (bgmEngine) {
          recordBgmEngineRef.current = bgmEngine;
          const processedMic = buildEnhancedMicNode(bgmEngine.audioCtx, micStream);
          processedMic.connect(bgmEngine.destination);
          targetStream = bgmEngine.destination.stream;
        }
      } else if (voiceEnhance) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const mCtx = new AudioCtx();
        micCtxRef.current = mCtx;
        const dest = mCtx.createMediaStreamDestination();
        const processedMic = buildEnhancedMicNode(mCtx, micStream);
        processedMic.connect(dest);
        targetStream = dest.stream;
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(targetStream, { mimeType })
        : new MediaRecorder(targetStream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        micStream.getTracks().forEach((t) => t.stop());
        stopWaveMeter();
        if (recordBgmEngineRef.current) {
          recordBgmEngineRef.current.stop();
          recordBgmEngineRef.current = null;
        }
        if (micCtxRef.current) {
          micCtxRef.current.close().catch(() => {});
          micCtxRef.current = null;
        }
        if (recordTimerRef.current) clearInterval(recordTimerRef.current);

        const actualMime = recorder.mimeType || 'audio/webm';
        const ext = actualMime.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(audioChunksRef.current, { type: actualMime });

        if (blob.size > MAX_FILE_BYTES) {
          alert('녹음 용량이 20MB를 초과했습니다. 15분 이내로 나누어 녹음해 주세요.');
          return;
        }

        setUploadingAudio(true);
        try {
          const recordedFile = new File([blob], `voice-story-${Date.now()}.${ext}`, {
            type: actualMime,
          });
          const formData = new FormData();
          formData.append('file', recordedFile);
          const res = await fetch('/api/upload', { method: 'POST', body: formData });
          const data = await res.json();
          if (data.url) {
            setAudioUrl(data.url);
            setDurationSec((prev) => (recordSec > 0 ? recordSec : prev || 10));
          } else {
            alert(data.error || '녹음 파일 저장에 실패했습니다.');
          }
        } finally {
          setUploadingAudio(false);
        }
      };

      mediaRecorderRef.current = recorder;
      setRecordSec(0);
      setIsPaused(false);
      setIsRecording(true);
      recorder.start(500);

      recordTimerRef.current = setInterval(() => {
        setRecordSec((prev) => {
          if (prev + 1 >= MAX_DURATION_SEC) {
            recorder.stop();
            setIsRecording(false);
            setIsPaused(false);
            return MAX_DURATION_SEC;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      alert('마이크 접근 권한이 필요합니다. 브라우저 주소창 왼쪽 자물쇠 아이콘에서 마이크를 허용해 주세요.');
    }
  };

  const handleTogglePauseRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || !isRecording) return;

    if (!isPaused && recorder.state === 'recording') {
      recorder.pause();
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (recordBgmEngineRef.current) {
        recordBgmEngineRef.current.audioCtx.suspend().catch(() => {});
      }
      setIsPaused(true);
    } else if (isPaused && recorder.state === 'paused') {
      recorder.resume();
      if (recordBgmEngineRef.current) {
        recordBgmEngineRef.current.audioCtx.resume().catch(() => {});
      }
      recordTimerRef.current = setInterval(() => {
        setRecordSec((prev) => {
          if (prev + 1 >= MAX_DURATION_SEC) {
            recorder.stop();
            setIsRecording(false);
            setIsPaused(false);
            return MAX_DURATION_SEC;
          }
          return prev + 1;
        });
      }, 1000);
      setIsPaused(false);
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsPaused(false);
    }
  };

  // 녹음 완료 후 앞뒤 무음 공백 자르기(트리밍) 실행
  const handleTrimSilence = async () => {
    if (!audioUrl) return;
    setTrimmingAudio(true);
    try {
      const { blob, newDurationSec } = await trimSilenceFromAudioUrl(audioUrl);
      const trimmedFile = new File([blob], `trimmed-${Date.now()}.wav`, { type: 'audio/wav' });
      const formData = new FormData();
      formData.append('file', trimmedFile);
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if (data.url) {
        setAudioUrl(data.url);
        setDurationSec(newDurationSec);
        alert(`앞뒤 무음 구간이 정리되었습니다! (현재 길이: ${formatTimer(newDurationSec)})`);
      } else {
        alert(data.error || '트리밍된 파일 저장에 실패했습니다.');
      }
    } catch {
      alert('오디오 앞뒤 자르기 중 오류가 발생했습니다.');
    } finally {
      setTrimmingAudio(false);
    }
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameKo.trim() || !regionKo.trim() || !seriesKo.trim()) {
      alert('활동명, 도시(지역), 시리즈명을 모두 입력해 주세요.');
      return;
    }

    setSavingChannel(true);
    try {
      const res = await fetch('/api/creators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          avatarEmoji,
          nameKo,
          nameJa: nameJa || nameKo,
          regionKo,
          regionJa: regionJa || regionKo,
          seriesKo,
          seriesJa: seriesJa || seriesKo,
          bioKo,
          bioJa: bioKo,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        alert('크리에이터 채널이 저장되었습니다!');
        setEditingChannel(false);
        await loadData();
      } else {
        alert(data.error || '채널 저장에 실패했습니다.');
      }
    } finally {
      setSavingChannel(false);
    }
  };

  const handleTranslateTitle = async () => {
    const sourceText = origLang === 'KO' ? titleKo : titleJa;
    if (!sourceText.trim()) {
      alert(origLang === 'KO' ? '먼저 한국어 제목을 입력해 주세요.' : '먼저 일본어 제목을 입력해 주세요.');
      return;
    }

    setTranslatingTitle(true);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: sourceText, sourceLang: origLang }),
      });
      const data = await res.json();
      if (res.ok && data.translatedText) {
        if (origLang === 'KO') setTitleJa(data.translatedText);
        else setTitleKo(data.translatedText);
      }
    } finally {
      setTranslatingTitle(false);
    }
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      alert('오디오 파일 용량은 최대 20MB까지만 업로드할 수 있습니다.');
      e.target.value = '';
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const tempAudio = document.createElement('audio');
    tempAudio.src = objectUrl;

    tempAudio.onloadedmetadata = async () => {
      const measuredSec = isFinite(tempAudio.duration) ? Math.round(tempAudio.duration) : 0;
      URL.revokeObjectURL(objectUrl);

      if (measuredSec > MAX_DURATION_SEC) {
        alert(`녹음 길이가 ${Math.floor(measuredSec / 60)}분 ${measuredSec % 60}초입니다. 최대 15분(900초) 이하의 파일만 등록할 수 있습니다.`);
        e.target.value = '';
        return;
      }

      if (measuredSec > 0) setDurationSec(measuredSec);

      setUploadingAudio(true);
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await res.json();
        if (data.url) setAudioUrl(data.url);
        else alert(data.error || '오디오 업로드에 실패했습니다.');
      } finally {
        setUploadingAudio(false);
      }
    };
  };

  const handleImagesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remaining = MAX_IMAGES - imageUrls.length;
    if (remaining <= 0) {
      alert(`사진은 최대 ${MAX_IMAGES}장까지 첨부할 수 있습니다.`);
      return;
    }

    const targetFiles = files.slice(0, remaining);
    setUploadingImages(true);
    try {
      const uploaded: string[] = [];
      for (const file of targetFiles) {
        if (file.size > 10 * 1024 * 1024) {
          alert(`${file.name}: 이미지 1장당 10MB 이하만 업로드할 수 있습니다.`);
          continue;
        }
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await res.json();
        if (data.url) uploaded.push(data.url);
      }
      setImageUrls((prev) => [...prev, ...uploaded]);
    } finally {
      setUploadingImages(false);
      e.target.value = '';
    }
  };

  const removeImage = (idx: number) => {
    setImageUrls((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePublishEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalTitleKo = titleKo.trim() || titleJa.trim();
    const finalTitleJa = titleJa.trim() || titleKo.trim();

    if (!finalTitleKo || !audioUrl.trim()) {
      alert('제목과 음성 녹음(또는 오디오 파일)을 완료해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const lines = fullScript
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

      let transLines = translatedScript
        .split(/\r?\n/)
        .map((line) => line.trim());

      if (lines.length > 0 && transLines.filter(Boolean).length === 0) {
        transLines = await translateLinesBatch(fullScript, origLang);
      }

      let pronLines = jaPronunciationScript
        .split(/\r?\n/)
        .map((line) => line.trim());

      if (lines.length > 0 && pronLines.filter(Boolean).length === 0) {
        pronLines = await generatePronunciationsBatch(lines, transLines, origLang);
      }

      const safeDuration = durationSec > 0 ? durationSec : 60;
      const scriptsPayload = lines.map((origText, idx) => {
        const tText = transLines[idx] || '';
        const pText = pronLines[idx] || '';
        const packedTrans = pText ? `${tText}${PRON_DELIMITER}${pText}` : tText;

        return {
          origText,
          transText: packedTrans,
          startSec: lines.length > 0 ? Math.floor((safeDuration / lines.length) * idx) : 0,
        };
      });

      const endpoint = editingEpisodeId ? `/api/episodes/${editingEpisodeId}` : '/api/episodes';
      const method = editingEpisodeId ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creatorId: selectedCreatorId,
          origLang,
          titleKo: finalTitleKo,
          titleJa: finalTitleJa,
          audioUrl,
          imageUrls,
          durationSec: safeDuration,
          scripts: scriptsPayload,
        }),
      });
      const data = await res.json();
      if (res.ok && data.episode) {
        alert(
          editingEpisodeId
            ? '이야기 수정 내용이 저장되었습니다!'
            : '새 이야기가 한·일 번역 및 발음 표기와 함께 발행되었습니다!'
        );
        router.push('/');
      } else {
        alert(data.error || '이야기 저장에 실패했습니다.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEpisode = async (id: string, title: string) => {
    if (!confirm(`"${title}" 이야기를 정말 삭제하시겠습니까?`)) return;
    const res = await fetch(`/api/episodes/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setMyEpisodes((prev) => prev.filter((ep) => ep.id !== id));
      if (editingEpisodeId === id) handleCancelEditEpisode();
    } else {
      const data = await res.json();
      alert(data.error || '삭제에 실패했습니다.');
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center text-sm text-stone-500">
        스튜디오 정보를 불러오는 중...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <div className="text-3xl">🔐</div>
          <h2 className="text-lg font-bold text-stone-900">크리에이터 로그인이 필요합니다</h2>
          <p className="text-xs text-stone-500 leading-relaxed">
            나만의 작가 채널을 개설하고 오디오 스토리와 사진을 올리려면 먼저 로그인해 주세요.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-stone-950 transition"
            >
              로그인 / 회원가입 하기
            </Link>
            <Link
              href="/"
              className="px-4 py-2.5 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 hover:bg-stone-200 transition"
            >
              메인으로
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const needsChannelSetup = (!user.creator && user.role !== 'SUPER_ADMIN') || editingChannel;
  const prompterTextClass =
    prompterSize === 'xl'
      ? 'text-xl sm:text-2xl leading-relaxed'
      : prompterSize === 'lg'
      ? 'text-base sm:text-lg leading-relaxed'
      : 'text-sm leading-relaxed';

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 pb-20">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-stone-200">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">🎙️</span>
            <div>
              <h1 className="font-bold text-base sm:text-lg text-stone-900">크리에이터 스튜디오</h1>
              <p className="text-[11px] text-stone-500">
                {user.nickname} ({user.email})
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="text-xs font-semibold px-3 py-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 transition"
          >
            ← 메인으로
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        {needsChannelSetup ? (
          <form
            onSubmit={handleSaveChannel}
            className="bg-white border border-amber-300 rounded-2xl p-6 space-y-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-amber-700">크리에이터 프로필</span>
                <h2 className="text-lg font-bold text-stone-900 mt-0.5">내 작가 채널 정보 설정</h2>
              </div>
              {user.creator && (
                <button
                  type="button"
                  onClick={() => setEditingChannel(false)}
                  className="text-xs text-stone-500 underline"
                >
                  취소
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">대표 이모지</label>
                <input
                  type="text"
                  value={avatarEmoji}
                  onChange={(e) => setAvatarEmoji(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-center text-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">활동명 (한국어) *</label>
                <input
                  type="text"
                  required
                  placeholder="예: 춘천 소년"
                  value={nameKo}
                  onChange={(e) => setNameKo(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">활동명 (일본어)</label>
                <input
                  type="text"
                  placeholder="例: 春川少年"
                  value={nameJa}
                  onChange={(e) => setNameJa(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">활동 도시 (한국어) *</label>
                <input
                  type="text"
                  required
                  placeholder="예: 강원도 춘천"
                  value={regionKo}
                  onChange={(e) => setRegionKo(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">시리즈명 (한국어) *</label>
                <input
                  type="text"
                  required
                  placeholder="예: 의암호 새벽 산책"
                  value={seriesKo}
                  onChange={(e) => setSeriesKo(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">채널 한 줄 소개</label>
              <input
                type="text"
                placeholder="청취자에게 전하고 싶은 채널 소개글을 적어주세요."
                value={bioKo}
                onChange={(e) => setBioKo(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingChannel}
              className="w-full py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-sm transition cursor-pointer"
            >
              {savingChannel ? '저장 중...' : '작가 채널 저장하고 이야기 올리기'}
            </button>
          </form>
        ) : (
          <>
            {user.creator && (
              <div className="bg-white border border-stone-200 rounded-2xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-amber-100 flex items-center justify-center text-xl">
                    {user.creator.avatarEmoji}
                  </div>
                  <div>
                    <p className="font-bold text-sm text-stone-900">
                      {user.creator.nameKo} ·{' '}
                      <span className="text-amber-700">{user.creator.seriesKo}</span>
                    </p>
                    <p className="text-xs text-stone-500">{user.creator.regionKo}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingChannel(true)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700"
                >
                  채널 정보 수정
                </button>
              </div>
            )}

            {/* 새 오디오 스토리 제작 / 수정 폼 */}
            <form
              onSubmit={handlePublishEpisode}
              className={`bg-white border rounded-2xl p-6 sm:p-8 space-y-7 shadow-sm ${
                editingEpisodeId ? 'border-indigo-400 ring-2 ring-indigo-500/15' : 'border-stone-200'
              }`}
            >
              <div className="flex items-center justify-between flex-wrap gap-3 border-b border-stone-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-stone-900">
                      {editingEpisodeId ? '✏️ 기존 오디오 스토리 수정하기' : '새 오디오 스토리 만들기'}
                    </h2>
                    {editingEpisodeId && (
                      <button
                        type="button"
                        onClick={handleCancelEditEpisode}
                        className="px-2.5 py-0.5 rounded-full bg-stone-200 hover:bg-stone-300 text-stone-800 text-xs font-bold"
                      >
                        수정 취소 (새 글 쓰기)
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    원고 추출, 한·일 번역 및 발음 표기, 라디오 음질 녹음과 앞뒤 무음 정리까지 한 번에 완성합니다.
                  </p>
                </div>

                {user.role === 'SUPER_ADMIN' && allCreators.length > 0 && (
                  <select
                    value={selectedCreatorId}
                    onChange={(e) => setSelectedCreatorId(e.target.value)}
                    className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs bg-stone-50"
                  >
                    {allCreators.map((c) => (
                      <option key={c.id} value={c.id}>
                        [관리자 발행] {c.avatarEmoji} {c.nameKo}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* STEP 1. 원음 언어 및 제목 */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-stone-900 text-white text-[11px] font-bold">
                    STEP 1
                  </span>
                  <h3 className="text-sm font-bold text-stone-900">언어 및 이야기 제목</h3>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOrigLang('KO')}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                      origLang === 'KO'
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-600 border-stone-200'
                    }`}
                  >
                    🇰🇷 한국어 원음
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrigLang('JA')}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                      origLang === 'JA'
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-600 border-stone-200'
                    }`}
                  >
                    🇯🇵 일본어 원음
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-stone-700">
                        한국어 제목 {origLang === 'KO' ? '*' : '(선택)'}
                      </label>
                      {origLang === 'KO' && (
                        <button
                          type="button"
                          onClick={handleTranslateTitle}
                          disabled={translatingTitle}
                          className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 transition"
                        >
                          {translatingTitle ? '번역 중...' : '🌐 일본어 제목 자동 채우기'}
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required={origLang === 'KO'}
                      placeholder="예: 비 오는 춘천 의암호 산책길에서"
                      value={titleKo}
                      onChange={(e) => setTitleKo(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-stone-700">
                        일본어 제목 (日本語タイトル) {origLang === 'JA' ? '*' : '(선택)'}
                      </label>
                      {origLang === 'JA' && (
                        <button
                          type="button"
                          onClick={handleTranslateTitle}
                          disabled={translatingTitle}
                          className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 transition"
                        >
                          {translatingTitle ? '번역 중...' : '🌐 한국어 제목 자동 채우기'}
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required={origLang === 'JA'}
                      placeholder="例: 雨の春川・衣岩湖の散歩道で"
                      value={titleJa}
                      onChange={(e) => setTitleJa(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* STEP 2. 원고(사진/PDF) 추출 및 한·일 이중언어 대본 + 양방향 발음 표기 */}
              <div className="space-y-3 pt-2 border-t border-stone-100">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-500 text-stone-950 text-[11px] font-bold">
                      STEP 2
                    </span>
                    <h3 className="text-sm font-bold text-stone-900">
                      대본 준비 & 한·일 번역 + 발음 표기
                    </h3>
                  </div>

                  <div className="flex items-center flex-wrap gap-1.5">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-900 hover:bg-stone-700 text-white text-xs font-bold cursor-pointer transition shadow-sm">
                      <span>{extractingScript ? '⏳ 글자 추출 중...' : '📷 원고 사진 / 📄 PDF'}</span>
                      <input
                        type="file"
                        accept="image/*,.pdf,application/pdf"
                        capture="environment"
                        disabled={extractingScript}
                        onChange={handleExtractScriptFile}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={translatingScript}
                      onClick={handleTranslateFullScript}
                      className="px-3 py-1.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold transition"
                    >
                      {translatingScript
                        ? '⏳ 번역 및 발음 생성 중...'
                        : origLang === 'KO'
                        ? '🌐 일본어 번역 + 한글 발음 생성'
                        : '🌐 한국어 번역 + 일본어 발음 생성'}
                    </button>
                  </div>
                </div>

                <textarea
                  rows={6}
                  value={fullScript}
                  onChange={(e) => setFullScript(e.target.value)}
                  placeholder="원고 사진·PDF를 올리거나 직접 원어 대본을 입력하세요."
                  className="w-full rounded-xl border border-stone-300 p-4 text-sm leading-relaxed focus:outline-none focus:border-amber-500"
                />

                {translatedScript.trim() && (
                  <div className="space-y-2 bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <span className="text-xs font-bold text-amber-900">
                        {origLang === 'KO'
                          ? '🇯🇵 자동 번역된 일본어 대본'
                          : '🇰🇷 자동 번역된 한국어 대본'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={translatingScript}
                          onClick={handleRegenerateJaPronunciation}
                          className="text-[11px] font-bold text-indigo-700 hover:underline"
                        >
                          🗣️ 발음 다시 생성
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTranslatedScript('');
                            setJaPronunciationScript('');
                          }}
                          className="text-[11px] text-stone-400 hover:text-stone-700"
                        >
                          지우기
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={4}
                      value={translatedScript}
                      onChange={(e) => setTranslatedScript(e.target.value)}
                      className="w-full rounded-lg border border-amber-200 bg-white p-3 text-sm leading-relaxed focus:outline-none"
                    />
                  </div>
                )}

                {jaPronunciationScript.trim() && (
                  <div className="space-y-1.5 bg-indigo-50/80 border border-indigo-300 rounded-xl p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-indigo-950">
                        {origLang === 'KO'
                          ? '🗣️ 일본어 한국어 발음 표기 (수정 가능)'
                          : '🗣️ 한국어 일본어 발음 표기 (수정 가능)'}
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      value={jaPronunciationScript}
                      onChange={(e) => setJaPronunciationScript(e.target.value)}
                      className="w-full rounded-lg border border-indigo-200 bg-white p-3 text-sm text-indigo-950 leading-relaxed focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* STEP 3. 배경음악 & 라디오 음질 보정 & 녹음 및 앞뒤 무음 자르기 */}
              <div className="space-y-4 pt-2 border-t border-stone-100">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-bold">
                      STEP 3
                    </span>
                    <h3 className="text-sm font-bold text-stone-900">
                      배경음악 선택 및 대본 보며 녹음하기
                    </h3>
                  </div>

                  <div className="flex items-center bg-stone-100 p-0.5 rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => setAudioMode('RECORD')}
                      className={`px-2.5 py-1 rounded-md font-bold transition ${
                        audioMode === 'RECORD'
                          ? 'bg-white text-stone-900 shadow-sm'
                          : 'text-stone-500'
                      }`}
                    >
                      🎙️ 직접 녹음
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopPreviewBgm();
                        setAudioMode('FILE');
                      }}
                      className={`px-2.5 py-1 rounded-md font-bold transition ${
                        audioMode === 'FILE'
                          ? 'bg-white text-stone-900 shadow-sm'
                          : 'text-stone-500'
                      }`}
                    >
                      📁 파일 올리기
                    </button>
                  </div>
                </div>

                {audioMode === 'RECORD' ? (
                  <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/50 p-4 sm:p-5 space-y-5">
                    {/* 라디오 음질 보정 토글 + 배경음악 리스트 */}
                    <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-stone-100">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={voiceEnhance}
                            onChange={(e) => setVoiceEnhance(e.target.checked)}
                            className="accent-amber-500 w-4 h-4"
                          />
                          <span>🎚️ 라디오 음질 자동 보정 (잡음 억제 + 목소리 또렷하게 평준화)</span>
                        </label>
                      </div>

                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-stone-900">
                          🎵 녹음 시 함께 깔릴 배경음악 선택 (미리듣기 후 선택)
                        </span>
                        {selectedBgm !== 'NONE' && (
                          <div className="flex items-center gap-2 text-[11px] text-stone-600">
                            <span>배경음 크기</span>
                            <input
                              type="range"
                              min={0.05}
                              max={0.6}
                              step={0.05}
                              value={bgmVolume}
                              onChange={(e) => setBgmVolume(parseFloat(e.target.value))}
                              className="w-20 accent-amber-500 cursor-pointer"
                            />
                            <span className="font-bold w-8 text-right">
                              {Math.round(bgmVolume * 100)}%
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="grid gap-2">
                        {BGM_PRESETS.map((bgm) => {
                          const isChecked = selectedBgm === bgm.id;
                          const isPreviewing = previewingBgmId === bgm.id;

                          return (
                            <div
                              key={bgm.id}
                              onClick={() => {
                                setSelectedBgm(bgm.id);
                                if (bgm.id === 'NONE') stopPreviewBgm();
                              }}
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                                isChecked
                                  ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-400'
                                  : 'bg-stone-50/70 border-stone-200 hover:bg-stone-100'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                    isChecked
                                      ? 'border-amber-600 bg-amber-500'
                                      : 'border-stone-400 bg-white'
                                  }`}
                                >
                                  {isChecked && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                                </span>
                                <span className="text-base">{bgm.emoji}</span>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-stone-900 truncate">
                                    {bgm.title}
                                  </p>
                                  <p className="text-[11px] text-stone-500 truncate">{bgm.desc}</p>
                                </div>
                              </div>

                              {bgm.id !== 'NONE' && (
                                <button
                                  type="button"
                                  disabled={isRecording}
                                  onClick={(e) => handleToggleBgmPreview(e, bgm.id)}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 transition ${
                                    isPreviewing
                                      ? 'bg-red-600 text-white'
                                      : 'bg-white border border-stone-300 text-stone-700 hover:bg-stone-900 hover:text-white'
                                  }`}
                                >
                                  {isPreviewing ? '⏹ 정지' : '▶ 미리듣기'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 프롬프터 읽기 창 */}
                    <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-2">
                      <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                        <span className="text-[11px] font-bold text-amber-800">
                          📖 읽기용 프롬프터 (글자 크기 조절 가능)
                        </span>
                        <div className="flex items-center gap-1 text-[11px]">
                          {(['base', 'lg', 'xl'] as const).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setPrompterSize(sz)}
                              className={`px-2 py-0.5 rounded font-semibold ${
                                prompterSize === sz
                                  ? 'bg-stone-900 text-white'
                                  : 'bg-stone-100 text-stone-600'
                              }`}
                            >
                              {sz === 'base' ? '보통' : sz === 'lg' ? '크게' : '아주 크게'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div
                        className={`max-h-56 overflow-y-auto pr-1 whitespace-pre-line text-stone-800 ${prompterTextClass}`}
                      >
                        {fullScript.trim()
                          ? fullScript
                          : '위 STEP 2에 대본을 입력하거나 원고 사진·PDF를 올리면 이곳에 큰 글씨로 표시됩니다.'}
                      </div>
                    </div>

                    {/* 실시간 마이크 음성 파형 + 녹음 컨트롤 */}
                    <div className="flex flex-col items-center justify-center gap-3 py-1">
                      {!isRecording ? (
                        <>
                          <button
                            type="button"
                            disabled={uploadingAudio}
                            onClick={handleStartRecording}
                            className="px-6 py-3.5 rounded-full bg-red-600 hover:bg-red-500 disabled:bg-stone-300 text-white font-bold text-sm shadow-md flex items-center gap-2 transition cursor-pointer"
                          >
                            <span className="w-3 h-3 rounded-full bg-white" />
                            <span>
                              {uploadingAudio
                                ? '녹음 파일 저장 중...'
                                : audioUrl
                                ? '다시 녹음하기'
                                : '지금 바로 녹음 시작'}
                            </span>
                          </button>
                          <p className="text-[11px] text-stone-500 text-center">
                            {selectedBgm === 'NONE'
                              ? '배경음악 없이 목소리만 녹음됩니다.'
                              : `선택한 [${BGM_PRESETS.find((b) => b.id === selectedBgm)?.title}] 배경음악이 녹음과 동시에 믹싱됩니다.`}
                          </p>
                        </>
                      ) : (
                        <div className="w-full flex flex-col items-center gap-3">
                          <div className="flex items-end justify-center gap-1 h-10 px-4 py-1.5 rounded-xl bg-white border border-red-200">
                            {waveBars.map((h, i) => (
                              <span
                                key={i}
                                style={{ height: `${isPaused ? 12 : h}%` }}
                                className={`w-1.5 rounded-full transition-all duration-75 ${
                                  isPaused ? 'bg-stone-300' : 'bg-red-500'
                                }`}
                              />
                            ))}
                          </div>

                          <div className="flex items-center gap-2 text-red-600 font-bold text-base">
                            <span
                              className={`w-3 h-3 rounded-full ${
                                isPaused ? 'bg-amber-500' : 'bg-red-600 animate-ping'
                              }`}
                            />
                            <span>
                              {isPaused ? '일시정지됨' : '녹음 중...'} {formatTimer(recordSec)}
                            </span>
                          </div>

                          <div className="flex items-center flex-wrap justify-center gap-2.5">
                            <button
                              type="button"
                              onClick={handleTogglePauseRecording}
                              className="px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer"
                            >
                              {isPaused ? '▶️ 이어서 녹음' : '⏸️ 잠깐 멈춤'}
                            </button>

                            <button
                              type="button"
                              onClick={handleStopRecording}
                              className="px-6 py-2.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs sm:text-sm shadow-md transition cursor-pointer"
                            >
                              ⏹️ 녹음 완료 및 저장
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                    <p className="text-xs text-stone-600">
                      이미 녹음해 둔 오디오 파일(MP3, M4A, WAV 등 · 최대 15분/20MB)이 있다면 선택해 주세요.
                    </p>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleAudioFileUpload}
                      className="block w-full text-xs text-stone-600 file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-amber-500 file:text-stone-950 hover:file:bg-amber-400 cursor-pointer"
                    />
                  </div>
                )}

                {audioUrl && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2 text-xs font-bold text-emerald-900">
                      <span>✅ 음성 준비 완료 ({formatTimer(durationSec)})</span>
                      <button
                        type="button"
                        disabled={trimmingAudio}
                        onClick={handleTrimSilence}
                        className="px-3 py-1 rounded-full bg-emerald-700 hover:bg-emerald-600 disabled:bg-stone-400 text-white text-[11px] font-bold transition"
                      >
                        {trimmingAudio ? '⏳ 무음 정리 중...' : '✂️ 앞뒤 무음 자동 자르기'}
                      </button>
                    </div>
                    <audio controls src={audioUrl} className="w-full h-9" />
                  </div>
                )}
              </div>

              {/* STEP 4. 이야기 사진 첨부 */}
              <div className="space-y-3 pt-2 border-t border-stone-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-stone-700 text-white text-[11px] font-bold">
                      STEP 4
                    </span>
                    <h3 className="text-sm font-bold text-stone-900">
                      분위기 사진 첨부 (선택 · 최대 {MAX_IMAGES}장)
                    </h3>
                  </div>
                  <span className="text-xs text-stone-500">
                    {imageUrls.length} / {MAX_IMAGES}장
                  </span>
                </div>

                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={imageUrls.length >= MAX_IMAGES || uploadingImages}
                  onChange={handleImagesUpload}
                  className="block w-full text-xs text-stone-600 file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-stone-800 file:text-white hover:file:bg-stone-700 cursor-pointer disabled:opacity-50"
                />

                {uploadingImages && (
                  <p className="text-xs font-semibold text-stone-700">사진 업로드 중...</p>
                )}

                {imageUrls.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 pt-1">
                    {imageUrls.map((url, idx) => (
                      <div
                        key={idx}
                        className="relative group aspect-square rounded-lg overflow-hidden border border-stone-300 bg-white"
                      >
                        <img
                          src={url}
                          alt={`첨부사진 ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white text-[10px] flex items-center justify-center hover:bg-red-600"
                        >
                          ✕
                        </button>
                        {idx === 0 && (
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-amber-500 text-stone-950 text-[9px] font-bold">
                            대표
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || uploadingAudio || uploadingImages || isRecording || trimmingAudio}
                className="w-full py-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-stone-300 text-stone-950 font-bold text-sm shadow-md transition cursor-pointer"
              >
                {submitting
                  ? '저장 중...'
                  : editingEpisodeId
                  ? '수정 내용 저장하고 반영하기'
                  : '새 오디오 스토리 즉시 발행하기'}
              </button>
            </form>

            {/* 내가 발행한 이야기 관리 (수정 + 삭제 버튼) */}
            <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4 shadow-sm">
              <h3 className="text-sm font-bold text-stone-900">
                {user.role === 'SUPER_ADMIN'
                  ? `전체 공개 이야기 관리 (${myEpisodes.length}개)`
                  : `내가 발행한 이야기 (${myEpisodes.length}개)`}
              </h3>

              {myEpisodes.length === 0 ? (
                <p className="text-xs text-stone-400 py-4 text-center">
                  아직 등록된 이야기가 없습니다.
                </p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {myEpisodes.map((ep) => (
                    <div key={ep.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-stone-900 truncate">
                          EP.{ep.epNum} · {ep.titleKo}
                        </p>
                        <p className="text-xs text-stone-500">
                          {ep.creator.nameKo} · 🎧 {ep.playCount} · 사진 {ep.imageUrls?.length || 0}장
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditEpisode(ep)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition"
                        >
                          ✏️ 수정
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEpisode(ep.id, ep.titleKo)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-600 transition"
                        >
                          삭제
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}