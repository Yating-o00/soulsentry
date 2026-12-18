/** Float32 PCM 重采样到 16k，并打包成 16bit 单声道 WAV（阿里云一句话识别直接可用）。 */
export function encodeWav16k(chunks, inputRate) {
  const targetRate = 16000;
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  if (total === 0) return new Blob([], { type: "audio/wav" });
  const merged = new Float32Array(total);
  let offset = 0;
  chunks.forEach((chunk) => {
    merged.set(chunk, offset);
    offset += chunk.length;
  });
  const step = (inputRate || targetRate) / targetRate;
  const outLen = Math.max(1, Math.floor(total / step));
  const pcm = new Int16Array(outLen);
  for (let index = 0; index < outLen; index += 1) {
    const pos = index * step;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, total - 1);
    const frac = pos - i0;
    const value = merged[i0] * (1 - frac) + merged[i1] * frac;
    pcm[index] = Math.max(-1, Math.min(1, value)) * 32767;
  }
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const writeString = (at, value) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(at + index, value.charCodeAt(index));
  };
  writeString(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  new Int16Array(buffer, 44).set(pcm);
  return new Blob([buffer], { type: "audio/wav" });
}
