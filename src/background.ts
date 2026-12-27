import { formatLongEta, formatPosition, recordSampleAndComputeEta } from "./eta";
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

/** Rút gọn số thứ tự để vừa giới hạn 4 ký tự trên Icon Extension (vd: 39197 -> "39k") */
function formatBadgeNumber(pos: number): string {
  if (pos >= 10_000) return `${Math.round(pos / 1000)}k`;
  if (pos >= 1_000) return `${(pos / 1000).toFixed(1)}k`;
  return String(pos);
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

/** Bắn thông báo góc màn hình hệ điều hành (bấm vào sẽ nhảy thẳng tới tab khóa học) */
function showSystemNotification(
  notificationId: string,
  title: string,
  message: string,
  requireInteraction: boolean
): void {
  chrome.notifications.create(notificationId, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title,
    message,
    priority: 2,
    requireInteraction,
  });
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

      // Hiển thị vị trí rút gọn ngay trên icon tiện ích
      const isNear =
        settings.earlyAlertThreshold > 0 &&
        state.currentPosition <= settings.earlyAlertThreshold;
      await chrome.action.setBadgeText({
        tabId: state.tabId,
        text: formatBadgeNumber(state.currentPosition),
      });
      await chrome.action.setBadgeBackgroundColor({
        tabId: state.tabId,
        color: isNear ? "#f59e0b" : "#0ea5e9",
      });
    } else {
      await chrome.action.setBadgeText({ tabId: state.tabId, text: "" });
    }
  }

  if (changed) {
    await saveTabStateMap(map);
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
      `⏰ Sắp đến lượt vào học! (Còn #${formatPosition(position)})`,
      `${formatLongEta(etaSeconds)}. Bấm vào thông báo này để mở ngay tab khóa học.`,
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
async function handleQueueCleared(tabId: number, url: string): Promise<void> {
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
      "🎉 Đã hết hàng đợi — Vào học ngay!",
      `Tab khóa học của bạn đã mở thành công (${new URL(url).pathname}). Quay lại tương tác để tránh hết phiên nhé!`,
      true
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
        "🔔 Chuông thử nghiệm Tới Lượt",
        "Thông báo hệ thống và loa của bạn đang hoạt động tốt! Yên tâm treo máy chờ đến lượt nhé.",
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

// Khi người dùng bấm vào thông báo ở góc màn hình -> nhảy thẳng tới đúng tab khóa học đó
chrome.notifications.onClicked.addListener((notificationId) => {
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
});

// Đồng bộ lại chế độ chống Sleep khi trình duyệt khởi động lại Service Worker
chrome.runtime.onStartup.addListener(() => {
  void syncPowerAndTabs();
});
chrome.runtime.onInstalled.addListener(() => {
  void syncPowerAndTabs();
});
