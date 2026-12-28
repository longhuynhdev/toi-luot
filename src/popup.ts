import { formatLongEta, formatPosition } from "./eta";
import type {
  ExtensionMessage,
  StatusResponse,
  TabQueueState,
  TestAlertResponse,
  UserSettings,
} from "./types";

const queueListEl = document.getElementById("queue-list") as HTMLElement;
const soundCheckbox = document.getElementById("sound-enabled") as HTMLInputElement;
const popupFallbackCheckbox = document.getElementById(
  "popup-fallback-enabled"
) as HTMLInputElement;
const earlySelect = document.getElementById("early-threshold") as HTMLSelectElement;
const keepAwakeSelect = document.getElementById("keep-awake-mode") as HTMLSelectElement;
const testAlertBtn = document.getElementById("btn-test-alert") as HTMLButtonElement;
const testFeedbackEl = document.getElementById("test-feedback") as HTMLElement;

let hasManualFeedback = false;

function sendMessage<T = unknown>(msg: ExtensionMessage): Promise<T> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (res: T) => resolve(res));
  });
}

function renderFeedback(params: {
  variant: "info" | "warn";
  title: string;
  tip?: string;
  showFloatingTestButton?: boolean;
}): void {
  testFeedbackEl.className = `test-feedback ${params.variant}`;
  testFeedbackEl.innerHTML = "";

  const titleEl = document.createElement("div");
  titleEl.className = "test-feedback-title";
  titleEl.textContent = params.title;
  testFeedbackEl.appendChild(titleEl);

  if (params.tip) {
    const tipEl = document.createElement("div");
    tipEl.className = "test-feedback-tip";
    tipEl.textContent = params.tip;
    testFeedbackEl.appendChild(tipEl);
  }

  if (params.showFloatingTestButton) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-link-inline";
    btn.textContent = "Mở thử cửa sổ thông báo nổi →";
    btn.addEventListener("click", () => {
      void sendMessage({ type: "TEST_POPUP_ALERT" });
    });
    testFeedbackEl.appendChild(btn);
  }

  testFeedbackEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderActiveTabs(tabs: TabQueueState[]): void {
  queueListEl.innerHTML = "";

  if (tabs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-box";
    empty.textContent =
      "Chưa gặp phòng chờ nào. Hãy mở khóa học trên binhdanhocvuso.gov.vn — tiện ích sẽ tự kích hoạt khi gặp phòng chờ.";
    queueListEl.appendChild(empty);
    return;
  }

  for (const tab of tabs) {
    const pos = tab.currentPosition ?? 0;
    const init = Math.max(tab.initialPosition ?? pos, pos);
    const pct =
      init > 0
        ? Math.min(99, Math.max(2, Math.round(((init - pos) / init) * 100)))
        : 5;

    const card = document.createElement("div");
    card.className = "queue-card";

    const headerRow = document.createElement("div");
    headerRow.className = "queue-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "queue-title-wrap";

    const liveDot = document.createElement("span");
    liveDot.className = "live-dot";

    const posEl = document.createElement("div");
    posEl.className = "queue-pos";
    posEl.textContent = "Vị trí hiện tại ";
    const posNum = document.createElement("span");
    posNum.className = "queue-pos-num";
    posNum.textContent = `#${formatPosition(pos)}`;
    posEl.appendChild(posNum);

    titleWrap.append(liveDot, posEl);

    const focusBtn = document.createElement("button");
    focusBtn.type = "button";
    focusBtn.className = "btn-focus-tab";
    focusBtn.textContent = "Đi tới khóa học →";
    focusBtn.addEventListener("click", () => {
      void sendMessage({ type: "FOCUS_TAB", tabId: tab.tabId });
    });

    headerRow.append(titleWrap, focusBtn);

    const track = document.createElement("div");
    track.className = "progress-track";
    const fill = document.createElement("div");
    fill.className = "progress-fill";
    fill.style.width = `${pct}%`;
    track.appendChild(fill);

    const metaEl = document.createElement("div");
    metaEl.className = "queue-meta";
    const speedPart =
      tab.speedPerMinute !== null
        ? ` - ~${formatPosition(tab.speedPerMinute)} lượt/phút`
        : "";
    metaEl.textContent = `${formatLongEta(tab.etaSeconds)}${speedPart}`;

    card.append(headerRow, track, metaEl);
    queueListEl.appendChild(card);
  }
}

async function refreshStatus(): Promise<void> {
  const status = await sendMessage<StatusResponse>({ type: "GET_STATUS" });
  if (!status) return;

  soundCheckbox.checked = status.settings.soundEnabled;
  popupFallbackCheckbox.checked = status.settings.popupFallbackEnabled;
  earlySelect.value = String(status.settings.earlyAlertThreshold);
  keepAwakeSelect.value = status.settings.keepAwakeMode;

  renderActiveTabs(status.activeTabs);

  if (!hasManualFeedback && status.notificationPermission === "denied") {
    renderFeedback({
      variant: "warn",
      title: "Thông báo hệ thống đang bị tắt.",
      tip: status.isMac
        ? "Mở Cài đặt hệ thống (System Settings) → Thông báo → Google Chrome và bật Cho phép thông báo. Cửa sổ thông báo nổi vẫn sẽ hoạt động bình thường."
        : "Hãy bật quyền Thông báo cho Chrome trong cài đặt hệ thống. Cửa sổ thông báo nổi vẫn sẽ hoạt động bình thường.",
      showFloatingTestButton: true,
    });
  }
}

async function pushSettingPatch(patch: Partial<UserSettings>): Promise<void> {
  await sendMessage({ type: "UPDATE_SETTINGS", settings: patch });
  await refreshStatus();
}

soundCheckbox.addEventListener("change", () => {
  void pushSettingPatch({ soundEnabled: soundCheckbox.checked });
});

popupFallbackCheckbox.addEventListener("change", () => {
  void pushSettingPatch({ popupFallbackEnabled: popupFallbackCheckbox.checked });
});

earlySelect.addEventListener("change", () => {
  void pushSettingPatch({
    earlyAlertThreshold: Number.parseInt(earlySelect.value, 10),
  });
});

keepAwakeSelect.addEventListener("change", () => {
  void pushSettingPatch({
    keepAwakeMode: keepAwakeSelect.value as UserSettings["keepAwakeMode"],
  });
});

testAlertBtn.addEventListener("click", () => {
  void (async () => {
    hasManualFeedback = true;
    const res = await sendMessage<TestAlertResponse>({ type: "TEST_ALERT" });
    if (!res) return;

    if (!res.ok || res.permissionLevel === "denied") {
      renderFeedback({
        variant: "warn",
        title: "Không thể hiện thông báo hệ thống.",
        tip: res.isMac
          ? `${res.error ?? ""} Kiểm tra Cài đặt hệ thống → Thông báo → Google Chrome (bật Cho phép thông báo & kiểu Biểu ngữ/Cảnh báo).`.trim()
          : res.error ?? "Hãy kiểm tra quyền thông báo của Chrome trên máy.",
        showFloatingTestButton: true,
      });
      return;
    }

    if (res.isMac) {
      renderFeedback({
        variant: "info",
        title: res.pageToastShown
          ? "Đã phát chuông, hiện thông báo góc dưới phải & gửi thông báo macOS."
          : res.popupWindowShown
            ? "Đã phát chuông & mở cửa sổ thông báo nổi góc dưới phải."
            : "Đã phát chuông & gửi thông báo macOS.",
        tip: "Nếu muốn nhận thêm banner của macOS: mở Cài đặt hệ thống → Thông báo → Google Chrome (bật Cho phép thông báo) và tắt Tập trung (Focus).",
        showFloatingTestButton: !res.popupWindowShown,
      });
      return;
    }

    renderFeedback({
      variant: "info",
      title: res.pageToastShown
        ? "Đã phát chuông, hiện thông báo góc dưới phải & gửi thông báo hệ thống."
        : "Đã phát chuông & gửi thông báo hệ thống.",
      showFloatingTestButton: !res.popupWindowShown,
    });
  })();
});

void refreshStatus();
window.setInterval(() => {
  void refreshStatus();
}, 2000);
