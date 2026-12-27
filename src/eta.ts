import type { QueueSample } from "./types";

/** Cửa sổ trượt 5 phút để tính tốc độ hàng chờ sát với thời điểm hiện tại nhất */
const ROLLING_WINDOW_MS = 5 * 60 * 1000;
/** Cần tối thiểu 3 giây chênh lệch giữa 2 lần nhảy số để ước lượng không bị nhiễu */
const MIN_ELAPSED_MS = 3 * 1000;
/** Giữ tối đa 25 mẫu gần nhất cho mỗi tab */
const MAX_SAMPLES = 25;

/**
 * Cập nhật danh sách mẫu đo và tính tốc độ giảm hàng chờ + ETA
 */
export function recordSampleAndComputeEta(
  existingSamples: QueueSample[],
  newPosition: number,
  now: number = Date.now()
): {
  samples: QueueSample[];
  etaSeconds: number | null;
  speedPerMinute: number | null;
} {
  // Nếu người dùng bị reset ra xếp hàng lại với số thứ tự cao hơn hẳn -> làm mới lịch sử mẫu
  const last = existingSamples[existingSamples.length - 1];
  let baseSamples = existingSamples;
  if (last && newPosition > last.position + 50) {
    baseSamples = [];
  }

  // Chỉ ghi mẫu mới nếu vị trí thực sự thay đổi hoặc chưa có mẫu nào
  const samples = [...baseSamples];
  if (!last || last.position !== newPosition) {
    samples.push({ timestamp: now, position: newPosition });
  }

  // Cắt bớt mẫu quá cũ ngoài giới hạn lưu trữ
  while (samples.length > MAX_SAMPLES) {
    samples.shift();
  }

  if (samples.length < 2) {
    return { samples, etaSeconds: null, speedPerMinute: null };
  }

  // Chọn điểm mốc cũ nhất nằm trong cửa sổ trượt 5 phút (hoặc mẫu liền trước nếu mới có 2 mẫu)
  const cutoff = now - ROLLING_WINDOW_MS;
  const anchor = samples.find((s) => s.timestamp >= cutoff) ?? samples[0];
  const latest = samples[samples.length - 1];

  const elapsedMs = latest.timestamp - anchor.timestamp;
  const dropped = anchor.position - latest.position;

  if (elapsedMs < MIN_ELAPSED_MS || dropped <= 0) {
    return { samples, etaSeconds: null, speedPerMinute: null };
  }

  const ratePerMs = dropped / elapsedMs;
  const speedPerMinute = Math.round(ratePerMs * 60_000);
  const etaSeconds = Math.max(1, Math.round(latest.position / (ratePerMs * 1000)));

  return { samples, etaSeconds, speedPerMinute };
}

/** Định dạng số thứ tự kiểu Việt Nam: 39197 -> "39.197" */
export function formatPosition(pos: number): string {
  return pos.toLocaleString("vi-VN");
}

/** Định dạng thời gian còn lại ngắn gọn: "Còn ~21 phút", "Còn ~1g15p", "Còn <1 phút" */
export function formatShortEta(etaSeconds: number | null): string | null {
  if (etaSeconds === null) return null;
  if (etaSeconds < 60) return "Còn <1 phút";

  const totalMinutes = Math.ceil(etaSeconds / 60);
  if (totalMinutes < 60) return `Còn ~${totalMinutes} phút`;

  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `Còn ~${hours}g${mins}p` : `Còn ~${hours} giờ`;
}

/**
 * Chuỗi trạng thái gọn theo đúng mẫu:
 * - Chưa có ETA: "#827"
 * - Đã có ETA:   "#827 - Còn ~5 phút"
 */
export function formatPositionWithEta(
  position: number,
  etaSeconds: number | null
): string {
  const shortEta = formatShortEta(etaSeconds);
  return shortEta
    ? `#${formatPosition(position)} - ${shortEta}`
    : `#${formatPosition(position)}`;
}

/** Định dạng ETA đầy đủ: "Còn khoảng 42 phút", "Còn khoảng 1 giờ 15 phút" */
export function formatLongEta(etaSeconds: number | null): string {
  if (etaSeconds === null) return "Đang tính thời gian chờ...";
  if (etaSeconds < 60) return "Còn dưới 1 phút";

  const totalMinutes = Math.ceil(etaSeconds / 60);
  if (totalMinutes < 60) return `Còn khoảng ${totalMinutes} phút`;

  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0
    ? `Còn khoảng ${hours} giờ ${mins} phút`
    : `Còn khoảng ${hours} giờ`;
}
