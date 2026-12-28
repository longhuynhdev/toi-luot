import { formatLongEta, formatPosition, formatPositionWithEta } from "./eta";
import type { ExtensionMessage, QueueUpdateResponse } from "./types";

/**
 * Từ khóa nhận diện trang đang ở trạng thái Phòng chờ
 * (giúp tránh bắt nhầm các con số trong nội dung bài giảng bình thường)
 */
const WAITING_ROOM_KEYWORDS = [
  "bạn đang trong phòng chờ",
  "hệ thống đang đông người học",
  "trong hàng chờ",
];

/**
 * Regex bắt số thứ tự tiếng Việt, hỗ trợ dấu chấm/phẩy phân cách hàng nghìn (vd: 39.197, 1.205, 85)
 */
const POSITION_REGEXES = [
  /vị\s*trí\s*thứ\s*([\d]+(?:[.,\s]\d{3})*|\d+)\s*trong\s*hàng\s*chờ/i,
  /vị\s*trí\s*(?:thứ|hiện\s*tại)?\s*[:#]?\s*([\d]+(?:[.,]\d{3})*|\d+)/i,
];

/** Chờ 2.5 giây xác nhận trang đã tải xong nội dung thật mới báo "Hết hàng chờ" (tránh nhầm lúc SPA đang xoay loading) */
const CLEAR_CONFIRM_DELAY_MS = 2500;
const HEARTBEAT_INTERVAL_MS = 25_000;
const WIDGET_HOST_ID = "toi-luot-widget-host";
const TOAST_HOST_ID = "toi-luot-toast-host";

let basePageTitle = stripTitlePrefix(document.title) || "Bình dân học vụ số";
let lastReportedPosition: number | null = null;
let lastEtaSeconds: number | null = null;
let lastSpeedPerMinute: number | null = null;
let isInWaitingRoom = false;

let debounceTimer: number | null = null;
let clearConfirmTimer: number | null = null;
let toastDismissTimer: number | null = null;
let keepAlivePort: chrome.runtime.Port | null = null;
let heartbeatTimer: number | null = null;

/** Bóc tiền tố [#39.197 | ...] do chính extension gắn vào để lấy lại tiêu đề gốc của trang */
function stripTitlePrefix(title: string): string {
  return title.replace(/^\[#[^\]]+\]\s*/, "").trim();
}

/** Đọc văn bản trang hiện tại và trích xuất vị trí hàng chờ (trả về null nếu không ở phòng chờ) */
function extractQueuePositionFromDom(): number | null {
  if (!document.body) return null;

  const text = document.body.innerText || "";
  const normalized = text.toLowerCase();

  const looksLikeWaitingRoom = WAITING_ROOM_KEYWORDS.some((kw) =>
    normalized.includes(kw)
  );
  if (!looksLikeWaitingRoom) return null;

  for (const regex of POSITION_REGEXES) {
    const match = text.match(regex);
    if (match?.[1]) {
      const digitsOnly = match[1].replace(/[^\d]/g, "");
      const parsed = Number.parseInt(digitsOnly, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }

  return null;
}

/** Cập nhật tiêu đề Tab trình duyệt mà không gây vòng lặp vô hạn cho MutationObserver */
function updateTabTitle(position: number | null, etaSeconds: number | null): void {
  const currentClean = stripTitlePrefix(document.title);
  if (currentClean) {
    basePageTitle = currentClean;
  }

  const nextTitle =
    position !== null
      ? `[${formatPositionWithEta(position, etaSeconds)}] ${basePageTitle}`
      : basePageTitle;

  if (document.title !== nextTitle) {
    document.title = nextTitle;
  }
}

/** Hiển thị thanh trạng thái nhỏ góc dưới bên phải (dùng Shadow DOM để cách ly CSS 100%) */
function renderFloatingWidget(
  position: number | null,
  etaSeconds: number | null,
  speedPerMinute: number | null
): void {
  let host = document.getElementById(WIDGET_HOST_ID);

  if (position === null) {
    host?.remove();
    syncToastBottomOffset();
    return;
  }

  if (!host) {
    host = document.createElement("div");
    host.id = WIDGET_HOST_ID;
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        .pill {
          position: fixed;
          right: 16px;
          bottom: 16px;
          z-index: 2147483647;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          border-radius: 12px;
          background: rgba(15, 23, 42, 0.92);
          color: #f8fafc;
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 13px;
          line-height: 1.4;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.22);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(148, 163, 184, 0.25);
          pointer-events: none;
        }
        .dot {
          width: 9px;
          height: 9px;
          border-radius: 999px;
          background: #22c55e;
          box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.22);
          flex-shrink: 0;
        }
        .title {
          font-weight: 600;
          color: #ffffff;
        }
        .meta {
          color: #cbd5e1;
          font-size: 12px;
        }
      </style>
      <div class="pill">
        <span class="dot"></span>
        <div>
          <div class="title" id="tl-main"></div>
          <div class="meta" id="tl-sub"></div>
        </div>
      </div>
    `;
    document.body.appendChild(host);
  }

  const shadow = host.shadowRoot;
  if (!shadow) return;

  const mainEl = shadow.getElementById("tl-main");
  const subEl = shadow.getElementById("tl-sub");

  if (mainEl) {
    mainEl.textContent = `Vị trí hiện tại #${formatPosition(position)}`;
  }
  if (subEl) {
    const speedText =
      speedPerMinute !== null ? ` - ~${formatPosition(speedPerMinute)} lượt/phút` : "";
    subEl.textContent = `${formatLongEta(etaSeconds)}${speedText}`;
  }

  syncToastBottomOffset();
}

/** Tính khoảng cách bottom để Toast luôn nằm gọn ngay phía trên khung trạng thái góc dưới phải */
function computeToastBottomPx(): number {
  const widgetHost = document.getElementById(WIDGET_HOST_ID);
  const pill = widgetHost?.shadowRoot?.querySelector(".pill");
  if (!pill) return 16;

  const height = Math.ceil(pill.getBoundingClientRect().height);
  return 16 + (height > 0 ? height : 56) + 10;
}

function syncToastBottomOffset(): void {
  const toastHost = document.getElementById(TOAST_HOST_ID);
  const toastEl = toastHost?.shadowRoot?.querySelector(".toast") as HTMLElement | null;
  if (!toastEl) return;
  toastEl.style.bottom = `${computeToastBottomPx()}px`;
}

/** Hiển thị banner thông báo nổi ngay góc dưới bên phải (phía trên khung vị trí hàng chờ) */
function showInPageToast(
  kind: "early" | "ready" | "test",
  title: string,
  message: string
): void {
  if (!document.body) return;

  if (toastDismissTimer !== null) {
    clearTimeout(toastDismissTimer);
    toastDismissTimer = null;
  }

  let host = document.getElementById(TOAST_HOST_ID);
  if (host) {
    host.remove();
  }

  const accentMap = {
    early: { bar: "#f59e0b", bg: "#fffbeb", border: "#fde68a", badge: "#b45309" },
    ready: { bar: "#16a34a", bg: "#f0fdf4", border: "#bbf7d0", badge: "#15803d" },
    test: { bar: "#0284c7", bg: "#f0f9ff", border: "#bae6fd", badge: "#0369a1" },
  }[kind];

  const bottomPx = computeToastBottomPx();

  host = document.createElement("div");
  host.id = TOAST_HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>
      @keyframes tl-slide-in {
        from {
          opacity: 0;
          transform: translateY(10px) scale(0.98);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }
      .toast {
        position: fixed;
        bottom: ${bottomPx}px;
        right: 16px;
        z-index: 2147483647;
        width: min(360px, calc(100vw - 32px));
        background: #ffffff;
        color: #0f172a;
        border: 1px solid ${accentMap.border};
        border-left: 5px solid ${accentMap.bar};
        border-radius: 12px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.2);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        padding: 13px 13px 13px 15px;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        animation: tl-slide-in 0.22s ease-out;
        transition: bottom 0.2s ease;
      }
      .body {
        flex: 1;
        min-width: 0;
      }
      .brand {
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: ${accentMap.badge};
        margin-bottom: 3px;
      }
      .title {
        font-size: 13.5px;
        font-weight: 700;
        color: #0f172a;
        line-height: 1.35;
        margin-bottom: 3px;
      }
      .msg {
        font-size: 12.5px;
        color: #475569;
        line-height: 1.45;
      }
      .close-btn {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        border: none;
        border-radius: 7px;
        background: ${accentMap.bg};
        color: #475569;
        font-size: 16px;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .close-btn:hover {
        background: #e2e8f0;
        color: #0f172a;
      }
    </style>
    <div class="toast" role="alert" aria-live="assertive">
      <div class="body">
        <div class="brand">Tới Lượt</div>
        <div class="title" id="tl-toast-title"></div>
        <div class="msg" id="tl-toast-msg"></div>
      </div>
      <button type="button" class="close-btn" id="tl-toast-close" aria-label="Đóng thông báo">×</button>
    </div>
  `;

  const titleEl = shadow.getElementById("tl-toast-title");
  const msgEl = shadow.getElementById("tl-toast-msg");
  const closeBtn = shadow.getElementById("tl-toast-close");

  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;

  const dismiss = () => {
    if (toastDismissTimer !== null) {
      clearTimeout(toastDismissTimer);
      toastDismissTimer = null;
    }
    host?.remove();
  };

  closeBtn?.addEventListener("click", dismiss);
  document.body.appendChild(host);

  // Thông báo báo sớm / test tự ẩn sau 10s; thông báo "Tới lượt rồi" giữ nguyên cho tới khi đóng
  if (kind !== "ready") {
    toastDismissTimer = window.setTimeout(dismiss, 10_000);
  }
}

/** Duy trì kết nối Port ngầm với Background Worker để ngăn Chrome đóng băng Tab hoặc Service Worker */
function ensureKeepAlivePort(): void {
  if (keepAlivePort) return;

  try {
    keepAlivePort = chrome.runtime.connect({ name: "toi-luot-keepalive" });
    keepAlivePort.onDisconnect.addListener(() => {
      keepAlivePort = null;
    });

    if (heartbeatTimer === null) {
      heartbeatTimer = window.setInterval(() => {
        if (!isInWaitingRoom) return;
        if (!keepAlivePort) {
          ensureKeepAlivePort();
        }
        try {
          keepAlivePort?.postMessage({ type: "PING", ts: Date.now() });
        } catch {
          keepAlivePort = null;
        }
      }, HEARTBEAT_INTERVAL_MS);
    }
  } catch {
    keepAlivePort = null;
  }
}

function stopKeepAlivePort(): void {
  if (heartbeatTimer !== null) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (keepAlivePort) {
    try {
      keepAlivePort.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    keepAlivePort = null;
  }
}

/** Gửi tin nhắn có kiểu dữ liệu sang Background Service Worker */
function sendToBackground<TResponse = unknown>(
  message: ExtensionMessage
): Promise<TResponse | null> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (response: TResponse) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response ?? null);
      });
    } catch {
      resolve(null);
    }
  });
}

/** Hàm kiểm tra trạng thái DOM chính */
async function evaluateDomState(): Promise<void> {
  const position = extractQueuePositionFromDom();

  if (position !== null) {
    // Đang ở trong phòng chờ -> hủy bộ đếm xác nhận thoát hàng chờ (nếu có)
    if (clearConfirmTimer !== null) {
      clearTimeout(clearConfirmTimer);
      clearConfirmTimer = null;
    }

    isInWaitingRoom = true;
    ensureKeepAlivePort();

    // Chỉ gửi cập nhật lên Background khi số thứ tự thay đổi (hoặc lần đầu phát hiện)
    if (position !== lastReportedPosition) {
      lastReportedPosition = position;
      const res = await sendToBackground<QueueUpdateResponse>({
        type: "QUEUE_POSITION_UPDATE",
        position,
        url: window.location.href,
      });
      if (res) {
        lastEtaSeconds = res.etaSeconds;
        lastSpeedPerMinute = res.speedPerMinute;
      }
    }

    updateTabTitle(position, lastEtaSeconds);
    renderFloatingWidget(position, lastEtaSeconds, lastSpeedPerMinute);
    return;
  }

  // Không thấy giao diện phòng chờ trên DOM -> chờ xác nhận 2.5s để chắc chắn không phải màn hình loading tạm
  if (clearConfirmTimer === null) {
    clearConfirmTimer = window.setTimeout(async () => {
      clearConfirmTimer = null;

      // Kiểm tra lại lần nữa sau 2.5s
      if (extractQueuePositionFromDom() !== null) return;

      const bodyTextLength = (document.body?.innerText || "").trim().length;
      if (document.readyState !== "complete" || bodyTextLength < 20) {
        return;
      }

      isInWaitingRoom = false;
      lastReportedPosition = null;
      lastEtaSeconds = null;
      lastSpeedPerMinute = null;

      stopKeepAlivePort();
      updateTabTitle(null, null);
      renderFloatingWidget(null, null, null);

      await sendToBackground({
        type: "QUEUE_CLEARED",
        url: window.location.href,
      });
    }, CLEAR_CONFIRM_DELAY_MS);
  }
}

function scheduleEvaluation(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    void evaluateDomState();
  }, 250);
}

function isInternalHostNode(node: Node | null): boolean {
  return (
    node instanceof Element &&
    (node.id === WIDGET_HOST_ID || node.id === TOAST_HOST_ID)
  );
}

/** Khởi động Content Script */
function bootstrap(): void {
  chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
    if (message.type === "SHOW_PAGE_TOAST") {
      showInPageToast(message.kind, message.title, message.message);
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });

  void evaluateDomState();

  // Lưu ý quan trọng: Chỉ observe document.body (KHÔNG observe documentElement/<head>)
  // để việc gán document.title không tự kích hoạt lại MutationObserver gây treo tab!
  if (document.body) {
    const observer = new MutationObserver((mutations) => {
      const onlyInternal = mutations.every((m) => {
        if (isInternalHostNode(m.target)) return true;
        if (m.type === "childList") {
          const nodes = [...Array.from(m.addedNodes), ...Array.from(m.removedNodes)];
          return nodes.length > 0 && nodes.every((n) => isInternalHostNode(n));
        }
        return false;
      });
      if (onlyInternal) return;
      scheduleEvaluation();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  // Quét dự phòng mỗi 5 giây
  window.setInterval(() => {
    void evaluateDomState();
  }, 5000);
}

bootstrap();
