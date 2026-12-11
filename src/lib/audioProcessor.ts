function encodeWav(audioBuffer: AudioBuffer): Blob {
  const numChannels = 1;
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length;
  const channelData = audioBuffer.getChannelData(0);

  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, length * 2, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    const s = Math.max(-1, Math.min(1, channelData[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export async function trimSilenceFromAudioUrl(
  audioUrl: string,
  threshold = 0.015,
  padSec = 0.25
): Promise<{ blob: Blob; newDurationSec: number }> {
  const res = await fetch(audioUrl);
  const arrayBuf = await res.arrayBuffer();

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();

  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuf);
    const data = decoded.getChannelData(0);
    const sampleRate = decoded.sampleRate;

    let startSample = 0;
    for (let i = 0; i < data.length; i++) {
      if (Math.abs(data[i]) > threshold) {
        startSample = Math.max(0, i - Math.floor(padSec * sampleRate));
        break;
      }
    }

    let endSample = data.length - 1;
    for (let i = data.length - 1; i >= startSample; i--) {
      if (Math.abs(data[i]) > threshold) {
        endSample = Math.min(data.length - 1, i + Math.floor(padSec * sampleRate));
        break;
      }
    }

    const trimmedLength = Math.max(sampleRate, endSample - startSample + 1);
    const trimmedBuffer = audioCtx.createBuffer(1, trimmedLength, sampleRate);
    const outData = trimmedBuffer.getChannelData(0);

    for (let i = 0; i < trimmedLength; i++) {
      outData[i] = data[startSample + i] || 0;
    }

    const wavBlob = encodeWav(trimmedBuffer);
    return {
      blob: wavBlob,
      newDurationSec: Math.max(1, Math.round(trimmedLength / sampleRate)),
    };
  } finally {
    await audioCtx.close().catch(() => {});
  }
}