import {
  formatLongEta,
  formatPosition,
  formatPositionWithEta,
  recordSampleAndComputeEta,
} from "./eta";
import {
  DEFAULT_SETTINGS,
  type ExtensionMessage,
  type QueueUpdateResponse,
  type StatusResponse,
  type TabQueueState,
  type UserSettings,
} from "./types";

const SESSION_TABS_KEY = "toiLuotTabStates";
const LOCAL_SETTINGS_KEY = "toiLuotSettings";

/**
 * Rút gọn số thứ tự để vừa giới hạn cứng ~4 ký tự trên ô Badge của Icon Chromium:
 * - < 1.000: "#827"
 * - 1.000..9.999: "8.5k"
 * - >= 10.000: "39k"
 */
function formatBadgeNumber(pos: number): string {
  if (pos >= 10_000) return `${Math.round(pos / 1000)}k`;
  if (pos >= 1_000) return `${(pos / 1000).toFixed(1)}k`;
  return `#${pos}`;
}

async function getSettings(): Promise<UserSettings> {
  const raw = await chrome.storage.local.get(LOCAL_SETTINGS_KEY);
  return {
    ...DEFAULT_SETTINGS,
    ...(raw[LOCAL_SETTINGS_KEY] as Partial<UserSettings> | undefined),
  };
}

async function saveSettings(patch: Partial<UserSettings>): Promise<UserSettings> {
  const current = await getSettings();
  const updated: UserSettings = { ...current, ...patch };
  await chrome.storage.local.set({ [LOCAL_SETTINGS_KEY]: updated });
  return updated;
}

async function getTabStateMap(): Promise<Record<string, TabQueueState>> {
  const raw = await chrome.storage.session.get(SESSION_TABS_KEY);
  return (raw[SESSION_TABS_KEY] as Record<string, TabQueueState> | undefined) ?? {};
}

async function saveTabStateMap(map: Record<string, TabQueueState>): Promise<void> {
  await chrome.storage.session.set({ [SESSION_TABS_KEY]: map });
}

/** Đảm bảo Offscreen Document đã được mở để phát âm thanh ở nền */
async function playAlertSound(kind: "early" | "ready"): Promise<void> {
  const settings = await getSettings();
  if (!settings.soundEnabled) return;

  try {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
      justification: "Phát âm thanh chuông báo khi sắp hết hoặc đã hết hàng đợi học trực tuyến",
    });
  } catch {
    // Offscreen document đã tồn tại sẵn -> bỏ qua lỗi tạo trùng
  }

  try {
    const msg: ExtensionMessage = { type: "PLAY_SOUND", kind };
    await chrome.runtime.sendMessage(msg);
  } catch {
    // Ignore send errors
  }
}

/** Bắn thông báo góc màn hình hệ điều hành (bấm vào thông báo hoặc nút sẽ nhảy thẳng tới trang khóa học) */
function showSystemNotification(
  notificationId: string,
  title: string,
  message: string,
  requireInteraction: boolean,
  actionButtonTitle?: string
): void {
  const options: chrome.notifications.NotificationCreateOptions = {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title,
    message,
    priority: 2,
    requireInteraction,
  };

  if (actionButtonTitle) {
    options.buttons = [{ title: actionButtonTitle }];
  }

  chrome.notifications.create(notificationId, options);
}

/**
 * Đồng bộ chế độ Chống ngủ (Keep-Alive) cho toàn bộ trình duyệt và hệ điều hành:
 * - Khóa không cho Chrome xả RAM (autoDiscardable: false) với các tab đang xếp hàng
 * - Bật chrome.power.requestKeepAwake nếu có ít nhất 1 tab đang đợi, và tự tắt ngay khi hết
 */
async function syncPowerAndTabs(): Promise<TabQueueState[]> {
  const [settings, map] = await Promise.all([getSettings(), getTabStateMap()]);
  let changed = false;
  const activeQueuedTabs: TabQueueState[] = [];

  for (const [key, state] of Object.entries(map)) {
    try {
      await chrome.tabs.get(state.tabId);
    } catch {
      // Tab đã bị đóng khi Service Worker đang nghỉ -> dọn dẹp
      delete map[key];
      changed = true;
      continue;
    }

    if (state.inQueue && state.currentPosition !== null) {
      activeQueuedTabs.push(state);

      // Tầng 1: Ngăn Chrome Memory Saver đóng băng/xả tab
      try {
        await chrome.tabs.update(state.tabId, { autoDiscardable: false });
      } catch {
        // Ignore if tab cannot be updated
      }
    }
  }

  if (changed) {
    await saveTabStateMap(map);
  }

  // Hiển thị Badge & Tooltip TOÀN CỤC (Global - không truyền tabId) để chuyển sang bất kỳ tab nào vẫn thấy!
  if (activeQueuedTabs.length > 0) {
    // Nếu mở nhiều tab chờ cùng lúc, ưu tiên hiển thị tab gần tới lượt nhất
    const primary = [...activeQueuedTabs].sort(
      (a, b) => (a.currentPosition ?? Infinity) - (b.currentPosition ?? Infinity)
    )[0];
    const pos = primary.currentPosition!;
    const isNear =
      settings.earlyAlertThreshold > 0 && pos <= settings.earlyAlertThreshold;

    await chrome.action.setBadgeText({ text: formatBadgeNumber(pos) });
    await chrome.action.setBadgeBackgroundColor({
      color: isNear ? "#f59e0b" : "#0ea5e9",
    });
    await chrome.action.setTitle({
      title: formatPositionWithEta(pos, primary.etaSeconds),
    });
  } else {
    await chrome.action.setBadgeText({ text: "" });
    await chrome.action.setTitle({ title: "Tới Lượt — Theo dõi hàng chờ" });
  }

  // Tầng 2: Ngăn hệ điều hành tự Sleep khi có ít nhất 1 tab đang xếp hàng
  if (activeQueuedTabs.length > 0 && settings.keepAwakeMode !== "off") {
    chrome.power.requestKeepAwake(settings.keepAwakeMode);
  } else {
    chrome.power.releaseKeepAwake();
  }

  return activeQueuedTabs;
}

/** Xử lý khi Content Script báo vị trí hàng chờ mới */
async function handlePositionUpdate(
  tabId: number,
  position: number,
  url: string
): Promise<QueueUpdateResponse> {
  const [settings, map] = await Promise.all([getSettings(), getTabStateMap()]);
  const key = String(tabId);
  const prev = map[key];

  const { samples, etaSeconds, speedPerMinute } = recordSampleAndComputeEta(
    prev?.samples ?? [],
    position
  );

  // Nếu bị xếp hàng lại với vị trí cao hơn ngưỡng báo sớm -> cho phép báo sớm lại
  const resetEarlyAlert =
    prev?.currentPosition !== null &&
    prev?.currentPosition !== undefined &&
    position > settings.earlyAlertThreshold * 2;

  let earlyAlertFired = resetEarlyAlert ? false : (prev?.earlyAlertFired ?? false);

  // Kiểm tra ngưỡng "Báo thức sớm" (vd: còn <= 150 lượt)
  if (
    !earlyAlertFired &&
    settings.earlyAlertThreshold > 0 &&
    position <= settings.earlyAlertThreshold
  ) {
    earlyAlertFired = true;
    showSystemNotification(
      `toi-luot-tab-${tabId}-early-${Date.now()}`,
      `⏰ Sắp tới lượt vào học! (Vị trí #${formatPosition(position)})`,
      `${formatLongEta(etaSeconds)}. Bấm vào đây để mở tab khóa học.`,
      false
    );
    void playAlertSound("early");
  }

  map[key] = {
    tabId,
    url,
    inQueue: true,
    currentPosition: position,
    initialPosition: prev?.initialPosition ?? position,
    etaSeconds,
    speedPerMinute,
    earlyAlertFired,
    samples,
    updatedAt: Date.now(),
  };

  await saveTabStateMap(map);
  await syncPowerAndTabs();

  return { etaSeconds, speedPerMinute };
}

/** Xử lý khi trang không còn giao diện phòng chờ (đã vào được khóa học hoặc vào thẳng trang thường) */
async function handleQueueCleared(tabId: number, _url: string): Promise<void> {
  const map = await getTabStateMap();
  const key = String(tabId);
  const prev = map[key];

  // Chỉ nổ chuông "Đã vào khóa học!" nếu trước đó tab này THỰC SỰ đang nằm trong hàng chờ
  if (prev?.inQueue) {
    delete map[key];
    await saveTabStateMap(map);

    try {
      await chrome.tabs.update(tabId, { autoDiscardable: true });
    } catch {
      // Ignore
    }

    await syncPowerAndTabs();

    showSystemNotification(
      `toi-luot-tab-${tabId}-ready-${Date.now()}`,
      "🎉 Tới lượt rồi — Vào học ngay!",
      "Khóa học đã mở! Bạn vào học ngay kẻo quá thời gian chờ bị xếp hàng lại nhé.",
      true,
      "Mở trang khóa học"
    );
    void playAlertSound("ready");
  }
}

// Giữ kết nối Port từ Content Script để ngăn Chrome đóng băng Tab nền
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "toi-luot-keepalive") return;
  port.onMessage.addListener((msg) => {
    if (msg?.type === "PING") {
      port.postMessage({ type: "PONG", ts: Date.now() });
    }
  });
});

// Lắng nghe tin nhắn từ Content Script & Popup
chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, sender, sendResponse) => {
    if (message.type === "QUEUE_POSITION_UPDATE") {
      const tabId = sender.tab?.id;
      if (tabId === undefined) {
        sendResponse({ etaSeconds: null, speedPerMinute: null });
        return false;
      }
      void handlePositionUpdate(tabId, message.position, message.url).then(
        sendResponse
      );
      return true; // Giữ kênh bất đồng bộ mở để chờ Promise trả kết quả
    }

    if (message.type === "QUEUE_CLEARED") {
      const tabId = sender.tab?.id;
      if (tabId !== undefined) {
        void handleQueueCleared(tabId, message.url).then(() =>
          sendResponse({ ok: true })
        );
        return true;
      }
      sendResponse({ ok: false });
      return false;
    }

    if (message.type === "GET_STATUS") {
      void (async () => {
        const [activeTabs, settings] = await Promise.all([
          syncPowerAndTabs(),
          getSettings(),
        ]);
        const res: StatusResponse = { activeTabs, settings };
        sendResponse(res);
      })();
      return true;
    }

    if (message.type === "UPDATE_SETTINGS") {
      void (async () => {
        const settings = await saveSettings(message.settings);
        await syncPowerAndTabs();
        sendResponse({ settings });
      })();
      return true;
    }

    if (message.type === "TEST_ALERT") {
      showSystemNotification(
        `toi-luot-test-${Date.now()}`,
        "🔔 Chuông báo hoạt động tốt!",
        "Loa và thông báo đã sẵn sàng. Tới Lượt sẽ gọi bạn ngay khi đến lượt vào học.",
        false
      );
      void playAlertSound("ready");
      sendResponse({ ok: true });
      return false;
    }

    return false;
  }
);

// Dọn dẹp trạng thái và nhả chế độ chống Sleep ngay khi người dùng đóng tab đang xếp hàng
chrome.tabs.onRemoved.addListener((tabId) => {
  void (async () => {
    const map = await getTabStateMap();
    const key = String(tabId);
    if (map[key]) {
      delete map[key];
      await saveTabStateMap(map);
      await syncPowerAndTabs();
    }
  })();
});

// Khi người dùng bấm vào thông báo hoặc nút "Mở trang khóa học" -> nhảy thẳng tới đúng trang khóa học đó
function focusTabFromNotification(notificationId: string): void {
  const match = notificationId.match(/^toi-luot-tab-(\d+)-/);
  if (!match) return;

  const tabId = Number.parseInt(match[1], 10);
  void (async () => {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.windowId !== undefined) {
        await chrome.windows.update(tab.windowId, { focused: true });
      }
      await chrome.tabs.update(tabId, { active: true });
    } catch {
      // Tab đã đóng
    }
    chrome.notifications.clear(notificationId);
  })();
}

chrome.notifications.onClicked.addListener((notificationId) => {
  focusTabFromNotification(notificationId);
});

chrome.notifications.onButtonClicked.addListener((notificationId) => {
  focusTabFromNotification(notificationId);
});

// Đồng bộ lại chế độ chống Sleep khi trình duyệt khởi động lại Service Worker
chrome.runtime.onStartup.addListener(() => {
  void syncPowerAndTabs();
});
chrome.runtime.onInstalled.addListener(() => {
  void syncPowerAndTabs();
});
