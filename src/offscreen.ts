import type { ExtensionMessage } from "./types";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

/** Phát một nốt chuông êm dịu bằng Web Audio API (không cần đính kèm file .mp3) */
function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  volume = 0.25
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + startOffsetSec);

  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffsetSec);
  gain.gain.exponentialRampToValueAtTime(
    volume,
    ctx.currentTime + startOffsetSec + 0.02
  );
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    ctx.currentTime + startOffsetSec + durationSec
  );

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(ctx.currentTime + startOffsetSec);
  osc.stop(ctx.currentTime + startOffsetSec + durationSec + 0.02);
}

/** Giai điệu chuông báo theo mức độ khẩn cấp */
function playChime(kind: "early" | "ready"): void {
  const ctx = getAudioContext();

  if (kind === "early") {
    // 2 nốt nhắc nhẹ (C5 -> G5)
    playTone(ctx, 523.25, 0.0, 0.22, 0.22);
    playTone(ctx, 783.99, 0.22, 0.38, 0.26);
    return;
  }

  // "ready": Giai điệu 4 nốt tươi sáng lặp 2 lần (C5 -> E5 -> G5 -> C6) báo đã vào khóa học!
  const notes = [523.25, 659.25, 783.99, 1046.5];
  for (let round = 0; round < 2; round++) {
    const base = round * 0.95;
    notes.forEach((freq, idx) => {
      playTone(ctx, freq, base + idx * 0.16, 0.28, 0.3);
    });
  }
}

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  if (message.type === "PLAY_SOUND") {
    playChime(message.kind);
    sendResponse({ ok: true });
  }
  return false;
});
