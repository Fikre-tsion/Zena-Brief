/**
 * Pure RIFF/WAVE header helper for raw PCM (audio/L16) returned by Gemini TTS models.
 * Zero Node-specific imports beyond Uint8Array / DataView so it works in any runtime & test.
 */
export function parseSampleRateFromMime(mimeType: string | undefined, fallback = 24000): number {
  if (!mimeType) return fallback;
  const match = mimeType.match(/rate\s*=\s*(\d{4,6})/i);
  if (!match) return fallback;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed) || parsed < 8000 || parsed > 96000) return fallback;
  return parsed;
}

export function isWavBytes(data: Uint8Array): boolean {
  if (data.byteLength < 12) return false;
  // "RIFF" ... "WAVE"
  return (
    data[0] === 0x52 &&
    data[1] === 0x49 &&
    data[2] === 0x46 &&
    data[3] === 0x46 &&
    data[8] === 0x57 &&
    data[9] === 0x41 &&
    data[10] === 0x56 &&
    data[11] === 0x45
  );
}

export function wrapPcmAsWav(
  pcm: Uint8Array,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16,
): Uint8Array {
  const headerSize = 44;
  const out = new Uint8Array(headerSize + pcm.byteLength);
  const view = new DataView(out.buffer);
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);

  // RIFF chunk descriptor
  out[0] = 0x52; out[1] = 0x49; out[2] = 0x46; out[3] = 0x46; // RIFF
  view.setUint32(4, 36 + pcm.byteLength, true);
  out[8] = 0x57; out[9] = 0x41; out[10] = 0x56; out[11] = 0x45; // WAVE

  // fmt sub-chunk
  out[12] = 0x66; out[13] = 0x6d; out[14] = 0x74; out[15] = 0x20; // fmt 
  view.setUint32(16, 16, true); // PCM sub-chunk size
  view.setUint16(20, 1, true); // PCM audio format = 1
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data sub-chunk
  out[36] = 0x64; out[37] = 0x61; out[38] = 0x74; out[39] = 0x61; // data
  view.setUint32(40, pcm.byteLength, true);
  out.set(pcm, headerSize);
  return out;
}

export function ensureWavBytes(data: Uint8Array, mimeType?: string): Uint8Array {
  if (isWavBytes(data)) return data;
  const rate = parseSampleRateFromMime(mimeType, 24000);
  const chMatch = mimeType?.match(/channels\s*=\s*(\d)/i);
  const channels = chMatch ? Math.min(2, Math.max(1, Number.parseInt(chMatch[1], 10))) : 1;
  return wrapPcmAsWav(data, rate, channels, 16);
}
