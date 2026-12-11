export type BgmPresetId = 'NONE' | 'PIANO' | 'AMBIENT' | 'RAIN' | 'MUSICBOX';

export type BgmPreset = {
  id: BgmPresetId;
  emoji: string;
  title: string;
  desc: string;
};

export const BGM_PRESETS: BgmPreset[] = [
  { id: 'NONE', emoji: '🔇', title: '배경음악 없음', desc: '목소리만 깨끗하게 녹음' },
  { id: 'PIANO', emoji: '🎹', title: '비 오는 날의 피아노', desc: '차분하고 감성적인 건반 화음' },
  { id: 'AMBIENT', emoji: '🌅', title: '새벽 호숫가의 앰비언트', desc: '따뜻하게 감싸는 잔잔한 공간음' },
  { id: 'RAIN', emoji: '🌧️', title: '심야 카페의 빗소리', desc: '편안한 집중을 돕는 은은한 빗방울 소리' },
  { id: 'MUSICBOX', emoji: '🎶', title: '맑은 아침의 오르골', desc: '포근하고 서정적인 작은 오르골 선율' },
];

export type BgmEngine = {
  audioCtx: AudioContext;
  destination: MediaStreamAudioDestinationNode;
  setVolume: (vol: number) => void;
  stop: () => void;
};

export function startBgmEngine(
  preset: BgmPresetId,
  initialVolume = 0.25,
  playToSpeaker = true
): BgmEngine | null {
  if (preset === 'NONE' || typeof window === 'undefined') return null;

  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(Math.max(0, Math.min(1, initialVolume)), audioCtx.currentTime);

  const destination = audioCtx.createMediaStreamDestination();
  masterGain.connect(destination);
  if (playToSpeaker) {
    masterGain.connect(audioCtx.destination);
  }

  let intervalId: ReturnType<typeof setInterval> | null = null;
  const activeNodes: AudioNode[] = [];

  if (preset === 'RAIN') {
    // 부드러운 로우패스 필터링 핑크 노이즈 기반 빗소리
    const bufferSize = audioCtx.sampleRate * 3;
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
      b6 = white * 0.115926;
    }

    const noiseSource = audioCtx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 950;

    noiseSource.connect(filter);
    filter.connect(masterGain);
    noiseSource.start();
    activeNodes.push(noiseSource, filter);
  } else if (preset === 'AMBIENT') {
    // 따뜻한 Cmaj9 드론 패드 + 느린 LFO 모듈레이션
    const freqs = [130.81, 196.0, 246.94, 293.66, 329.63]; // C3, G3, B3, D4, E4
    freqs.forEach((f, idx) => {
      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      noteGain.gain.value = 0.06;

      osc.connect(noteGain);
      noteGain.connect(masterGain);
      osc.start();
      activeNodes.push(osc, noteGain);
    });
  } else {
    // PIANO 또는 MUSICBOX 아르페지오 시퀀스
    const chords =
      preset === 'PIANO'
        ? [
            [261.63, 329.63, 392.0, 493.88], // Cmaj7
            [220.0, 261.63, 329.63, 392.0],  // Am7
            [174.61, 220.0, 261.63, 349.23], // Fmaj7
            [196.0, 246.94, 293.66, 392.0],  // G6
          ]
        : [
            [523.25, 659.25, 783.99, 659.25],
            [440.0, 523.25, 659.25, 523.25],
            [349.23, 440.0, 523.25, 440.0],
            [392.0, 493.88, 587.33, 493.88],
          ];

    let step = 0;
    const playNote = () => {
      const chord = chords[Math.floor(step / 4) % chords.length];
      const freq = chord[step % 4];
      step += 1;

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const env = audioCtx.createGain();

      osc.type = preset === 'PIANO' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const peak = preset === 'PIANO' ? 0.16 : 0.12;
      const decay = preset === 'PIANO' ? 1.6 : 1.1;

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

      osc.connect(env);
      env.connect(masterGain);
      osc.start(now);
      osc.stop(now + decay + 0.05);
    };

    playNote();
    intervalId = setInterval(playNote, preset === 'PIANO' ? 850 : 650);
  }

  return {
    audioCtx,
    destination,
    setVolume: (vol: number) => {
      masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), audioCtx.currentTime, 0.05);
    },
    stop: () => {
      if (intervalId) clearInterval(intervalId);
      activeNodes.forEach((n) => {
        try {
          if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
            (n as OscillatorNode).stop();
          }
          n.disconnect();
        } catch {}
      });
      audioCtx.close().catch(() => {});
    },
  };
}