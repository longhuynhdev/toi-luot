import { formatLongEta, formatPosition } from "./eta";
import type {
  ExtensionMessage,
  StatusResponse,
  TabQueueState,
  UserSettings,
} from "./types";

const queueListEl = document.getElementById("queue-list") as HTMLElement;
const soundCheckbox = document.getElementById("sound-enabled") as HTMLInputElement;
const earlySelect = document.getElementById("early-threshold") as HTMLSelectElement;
const keepAwakeSelect = document.getElementById("keep-awake-mode") as HTMLSelectElement;
const testAlertBtn = document.getElementById("btn-test-alert") as HTMLButtonElement;

function sendMessage<T = unknown>(msg: ExtensionMessage): Promise<T> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (res: T) => resolve(res));
  });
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
    const pct = init > 0 ? Math.min(99, Math.max(2, Math.round(((init - pos) / init) * 100))) : 5;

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
      void chrome.tabs.update(tab.tabId, { active: true });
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
  earlySelect.value = String(status.settings.earlyAlertThreshold);
  keepAwakeSelect.value = status.settings.keepAwakeMode;

  renderActiveTabs(status.activeTabs);
}

async function pushSettingPatch(patch: Partial<UserSettings>): Promise<void> {
  await sendMessage({ type: "UPDATE_SETTINGS", settings: patch });
  await refreshStatus();
}

soundCheckbox.addEventListener("change", () => {
  void pushSettingPatch({ soundEnabled: soundCheckbox.checked });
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
  void sendMessage({ type: "TEST_ALERT" });
});

void refreshStatus();
window.setInterval(() => {
  void refreshStatus();
}, 2000);
