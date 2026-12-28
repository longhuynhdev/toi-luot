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
  type TestAlertResponse,
  type UserSettings,
} from "./types";

const SESSION_TABS_KEY = "toiLuotTabStates";
const SESSION_ALERT_WINDOW_KEY = "toiLuotAlertWindowId";
const SESSION_READY_TAB_KEY = "toiLuotReadyTabId";
const LOCAL_SETTINGS_KEY = "toiLuotSettings";

let cachedIsMac: boolean | null = null;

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

async function isMacPlatform(): Promise<boolean> {
  if (cachedIsMac !== null) return cachedIsMac;
  try {
    const info = await chrome.runtime.getPlatformInfo();
    cachedIsMac = info.os === "mac";
  } catch {
    cachedIsMac = false;
  }
  return cachedIsMac;
}

function getNotificationPermissionLevel(): Promise<"granted" | "denied"> {
  return new Promise((resolve) => {
    try {
      chrome.notifications.getPermissionLevel((level) => {
        if (chrome.runtime.lastError) {
          resolve("granted");
          return;
        }
        resolve(level === "denied" ? "denied" : "granted");
      });
    } catch {
      resolve("granted");
    }
  });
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

async function getReadyTabId(): Promise<number | null> {
  const raw = await chrome.storage.session.get(SESSION_READY_TAB_KEY);
  const val = raw[SESSION_READY_TAB_KEY];
  return typeof val === "number" ? val : null;
}

async function setReadyTabId(tabId: number | null): Promise<void> {
  if (tabId === null) {
    await chrome.storage.session.remove(SESSION_READY_TAB_KEY);
  } else {
    await chrome.storage.session.set({ [SESSION_READY_TAB_KEY]: tabId });
  }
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

function createNotificationAsync(
  notificationId: string,
  options: chrome.notifications.NotificationCreateOptions
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    try {
      chrome.notifications.create(notificationId, options, () => {
        const err = chrome.runtime.lastError;
        if (err) {
          resolve({
            ok: false,
            error: err.message || "Không thể tạo thông báo hệ thống.",
          });
          return;
        }
        resolve({ ok: true });
      });
    } catch (err) {
      resolve({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

interface SystemNotificationResult {
  ok: boolean;
  permissionLevel: "granted" | "denied";
  isMac: boolean;
  error?: string;
}

/**
 * Bắn thông báo góc màn hình hệ điều hành (tương thích macOS + Windows/Linux):
 * - Dùng đường dẫn tuyệt đối chrome.runtime.getURL(...) cho iconUrl
 * - Trên macOS: tránh gửi requireInteraction/buttons để Chrome không đẩy sang
 *   tiến trình phụ "Google Chrome Helper (Alerts)" (rất dễ bị macOS ẩn âm thầm)
 * - Tự động thử lại cấu hình tối giản nếu Chrome trả về chrome.runtime.lastError
 */
async function showSystemNotification(
  notificationId: string,
  title: string,
  message: string,
  requireInteraction: boolean,
  actionButtonTitle?: string
): Promise<SystemNotificationResult> {
  const [isMac, permissionLevel] = await Promise.all([
    isMacPlatform(),
    getNotificationPermissionLevel(),
  ]);

  if (permissionLevel === "denied") {
    return {
      ok: false,
      permissionLevel,
      isMac,
      error: "Quyền thông báo của Chrome đang bị tắt.",
    };
  }

  const iconUrl = chrome.runtime.getURL("icons/icon128.png");
  const options: chrome.notifications.NotificationCreateOptions = {
    type: "basic",
    iconUrl,
    title,
    message,
    priority: 2,
  };

  // Trên macOS, chỉ dùng thông báo basic chuẩn qua app chính "Google Chrome";
  // người dùng bấm thẳng vào banner vẫn kích hoạt onClicked để nhảy tới tab học.
  if (!isMac) {
    options.requireInteraction = requireInteraction;
    if (actionButtonTitle) {
      options.buttons = [{ title: actionButtonTitle }];
    }
  }

  let result = await createNotificationAsync(notificationId, options);

  // Thử lại một lần nữa với cấu hình tối giản nhất nếu gặp lỗi không tương thích
  if (!result.ok) {
    console.warn("[Tới Lượt] chrome.notifications.create lỗi lần 1:", result.error);
    result = await createNotificationAsync(`${notificationId}-retry`, {
      type: "basic",
      iconUrl,
      title,
      message,
    });
    if (!result.ok) {
      console.warn("[Tới Lượt] chrome.notifications.create lỗi lần 2:", result.error);
    }
  }

  return {
    ok: result.ok,
    permissionLevel,
    isMac,
    error: result.error,
  };
}

/** Gửi banner thông báo ngay góc trên phải trang đang mở (hoạt động kể cả khi OS chặn thông báo) */
async function sendPageToast(
  tabId: number,
  kind: "early" | "ready" | "test",
  title: string,
  message: string
): Promise<boolean> {
  try {
    const msg: ExtensionMessage = {
      type: "SHOW_PAGE_TOAST",
      kind,
      title,
      message,
    };
    await chrome.tabs.sendMessage(tabId, msg);
    return true;
  } catch {
    return false;
  }
}

async function isUserViewingTab(tabId: number): Promise<boolean> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.active || tab.windowId === undefined) return false;
    const win = await chrome.windows.get(tab.windowId);
    return Boolean(win.focused);
  } catch {
    return false;
  }
}

async function drawWindowAttention(tabId: number): Promise<void> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab.windowId !== undefined) {
      await chrome.windows.update(tab.windowId, { drawAttention: true });
    }
  } catch {
    // Ignore if window/tab no longer exists
  }
}

/**
 * Mở một cửa sổ thông báo nổi gọn nhẹ ở góc dưới bên phải cửa sổ Chrome.
 * - Không đè lên thanh công cụ hay popup extension ở góc trên phải
 * - Không bị macOS Notification Center hay chế độ Tập trung (Focus / Do Not Disturb) chặn
 */
async function showFloatingAlertWindow(params: {
  kind: "early" | "ready" | "test";
  title: string;
  message: string;
  tabId?: number;
  actionButtonTitle?: string;
}): Promise<boolean> {
  try {
    const raw = await chrome.storage.session.get(SESSION_ALERT_WINDOW_KEY);
    const prevWindowId = raw[SESSION_ALERT_WINDOW_KEY];
    if (typeof prevWindowId === "number") {
      try {
        await chrome.windows.remove(prevWindowId);
      } catch {
        // Cửa sổ cũ đã được người dùng đóng
      }
    }

    const width = 384;
    const height = 212;
    let left: number | undefined;
    let top: number | undefined;

    try {
      const lastWin = await chrome.windows.getLastFocused();
      if (
        lastWin.left !== undefined &&
        lastWin.top !== undefined &&
        lastWin.width !== undefined &&
        lastWin.height !== undefined
      ) {
        left = Math.max(0, Math.round(lastWin.left + lastWin.width - width - 20));
        top = Math.max(24, Math.round(lastWin.top + lastWin.height - height - 20));
      }
    } catch {
      // Dùng vị trí mặc định nếu không lấy được cửa sổ đang focus
    }

    const query = new URLSearchParams({
      kind: params.kind,
      title: params.title,
      message: params.message,
    });
    if (params.tabId !== undefined) {
      query.set("tabId", String(params.tabId));
    }
    if (params.actionButtonTitle) {
      query.set("actionLabel", params.actionButtonTitle);
    }

    const createData: chrome.windows.CreateData = {
      url: chrome.runtime.getURL(`alert.html?${query.toString()}`),
      type: "popup",
      width,
      height,
      focused: true,
    };
    if (left !== undefined && top !== undefined) {
      createData.left = left;
      createData.top = top;
    }

    const created = await chrome.windows.create(createData);
    if (created?.id !== undefined) {
      await chrome.storage.session.set({ [SESSION_ALERT_WINDOW_KEY]: created.id });
    }
    return true;
  } catch (err) {
    console.warn("[Tới Lượt] Không thể mở cửa sổ thông báo nổi:", err);
    return false;
  }
}

/**
 * Điều phối thông báo đa tầng (Âm thanh + OS Notification + Toast trong trang + Cửa sổ nổi dự phòng)
 */
async function dispatchQueueAlert(params: {
  tabId: number;
  kind: "early" | "ready";
  notificationId: string;
  title: string;
  message: string;
  requireInteraction: boolean;
  actionButtonTitle?: string;
}): Promise<void> {
  const settings = await getSettings();

  void playAlertSound(params.kind);
  void drawWindowAttention(params.tabId);

  const [notifRes, pageToastShown, viewingTab] = await Promise.all([
    showSystemNotification(
      params.notificationId,
      params.title,
      params.message,
      params.requireInteraction,
      params.actionButtonTitle
    ),
    sendPageToast(params.tabId, params.kind, params.title, params.message),
    isUserViewingTab(params.tabId),
  ]);

  // Nếu người dùng đang xem trực tiếp tab khóa học và toast trong trang đã hiển thị -> không cần mở thêm cửa sổ nổi
  const shouldOpenFloating =
    (!viewingTab || !pageToastShown) &&
    (settings.popupFallbackEnabled || !notifRes.ok);

  if (shouldOpenFloating) {
    await showFloatingAlertWindow({
      kind: params.kind,
      title: params.title,
      message: params.message,
      tabId: params.tabId,
      actionButtonTitle: params.actionButtonTitle ?? "Mở trang khóa học",
    });
  }
}

/**
 * Đồng bộ chế độ Chống ngủ (Keep-Alive) cho toàn bộ trình duyệt và hệ điều hành:
 * - Khóa không cho Chrome xả RAM (autoDiscardable: false) với các tab đang xếp hàng
 * - Bật chrome.power.requestKeepAwake nếu có ít nhất 1 tab đang đợi, và tự tắt ngay khi hết
 */
async function syncPowerAndTabs(): Promise<TabQueueState[]> {
  const [settings, map, readyTabId] = await Promise.all([
    getSettings(),
    getTabStateMap(),
    getReadyTabId(),
  ]);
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
  } else if (readyTabId !== null) {
    let tabStillExists = false;
    try {
      await chrome.tabs.get(readyTabId);
      tabStillExists = true;
    } catch {
      await setReadyTabId(null);
    }

    if (tabStillExists) {
      await chrome.action.setBadgeText({ text: "VÀO!" });
      await chrome.action.setBadgeBackgroundColor({ color: "#16a34a" });
      await chrome.action.setTitle({
        title: "🎉 Tới lượt rồi — Vào học ngay!",
      });
    } else {
      await chrome.action.setBadgeText({ text: "" });
      await chrome.action.setTitle({ title: "Tới Lượt — Theo dõi hàng chờ" });
    }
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
  const [settings, map, readyTabId] = await Promise.all([
    getSettings(),
    getTabStateMap(),
    getReadyTabId(),
  ]);
  if (readyTabId === tabId) {
    await setReadyTabId(null);
  }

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
    void dispatchQueueAlert({
      tabId,
      kind: "early",
      notificationId: `toi-luot-tab-${tabId}-early-${Date.now()}`,
      title: `⏰ Sắp tới lượt vào học! (Vị trí #${formatPosition(position)})`,
      message: `${formatLongEta(etaSeconds)}. Bấm vào đây để mở trang khóa học.`,
      requireInteraction: false,
      actionButtonTitle: "Mở trang khóa học",
    });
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

    const viewingTab = await isUserViewingTab(tabId);
    if (!viewingTab) {
      await setReadyTabId(tabId);
    }

    await syncPowerAndTabs();

    await dispatchQueueAlert({
      tabId,
      kind: "ready",
      notificationId: `toi-luot-tab-${tabId}-ready-${Date.now()}`,
      title: "🎉 Tới lượt rồi — Vào học ngay!",
      message:
        "Khóa học đã mở! Bạn vào học ngay kẻo quá thời gian chờ bị xếp hàng lại nhé.",
      requireInteraction: true,
      actionButtonTitle: "Mở trang khóa học",
    });
  }
}

async function focusTab(tabId: number): Promise<void> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab.windowId !== undefined) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    await chrome.tabs.update(tabId, { active: true });
  } catch {
    // Tab đã đóng
  }

  const readyTabId = await getReadyTabId();
  if (readyTabId === tabId) {
    await setReadyTabId(null);
    await syncPowerAndTabs();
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

// Lắng nghe tin nhắn từ Content Script, Popup & Cửa sổ thông báo nổi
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
        const [activeTabs, settings, notificationPermission, isMac] =
          await Promise.all([
            syncPowerAndTabs(),
            getSettings(),
            getNotificationPermissionLevel(),
            isMacPlatform(),
          ]);
        const res: StatusResponse = {
          activeTabs,
          settings,
          notificationPermission,
          isMac,
        };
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
      void (async () => {
        const title = "🔔 Chuông báo hoạt động tốt!";
        const body =
          "Loa và thông báo đã sẵn sàng. Tới Lượt sẽ gọi bạn ngay khi đến lượt vào học.";

        const settings = await getSettings();
        void playAlertSound("ready");

        const notifRes = await showSystemNotification(
          `toi-luot-test-${Date.now()}`,
          title,
          body,
          false
        );

        let pageToastShown = false;
        try {
          const [activeTab] = await chrome.tabs.query({
            active: true,
            lastFocusedWindow: true,
          });
          if (activeTab?.id !== undefined) {
            pageToastShown = await sendPageToast(activeTab.id, "test", title, body);
          }
        } catch {
          // Tab hiện tại không chạy content script -> bỏ qua
        }

        // Khi đang test ở tab khác (không có toast trong trang) và bật cửa sổ nổi (hoặc OS chặn thông báo):
        // mở luôn cửa sổ thông báo nổi ở góc dưới phải đúng như hành vi thực tế khi tới lượt!
        let popupWindowShown = false;
        if (!pageToastShown && (settings.popupFallbackEnabled || !notifRes.ok)) {
          popupWindowShown = await showFloatingAlertWindow({
            kind: "test",
            title,
            message: body,
            actionButtonTitle: "Đã hiểu",
          });
        }

        const res: TestAlertResponse = {
          ok: notifRes.ok,
          permissionLevel: notifRes.permissionLevel,
          isMac: notifRes.isMac,
          error: notifRes.error,
          pageToastShown,
          popupWindowShown,
        };
        sendResponse(res);
      })();
      return true;
    }

    if (message.type === "TEST_POPUP_ALERT") {
      void (async () => {
        const opened = await showFloatingAlertWindow({
          kind: "test",
          title: "🔔 Cửa sổ thông báo nổi hoạt động tốt!",
          message:
            "Khi tới lượt mà bạn đang ở tab hoặc ứng dụng khác, cửa sổ này sẽ tự bật lên ở góc dưới phải để bạn không bị lỡ lượt.",
          actionButtonTitle: "Đã hiểu",
        });
        sendResponse({ ok: opened });
      })();
      return true;
    }

    if (message.type === "FOCUS_TAB") {
      void focusTab(message.tabId).then(() => sendResponse({ ok: true }));
      return true;
    }

    return false;
  }
);

// Tự tắt nhãn "VÀO!" khi người dùng đã chuyển sang đúng tab khóa học
chrome.tabs.onActivated.addListener((activeInfo) => {
  void (async () => {
    const readyTabId = await getReadyTabId();
    if (readyTabId === activeInfo.tabId) {
      await setReadyTabId(null);
      await syncPowerAndTabs();
    }
  })();
});

// Dọn dẹp trạng thái và nhả chế độ chống Sleep ngay khi người dùng đóng tab đang xếp hàng
chrome.tabs.onRemoved.addListener((tabId) => {
  void (async () => {
    const [map, readyTabId] = await Promise.all([
      getTabStateMap(),
      getReadyTabId(),
    ]);
    let changed = false;
    const key = String(tabId);
    if (map[key]) {
      delete map[key];
      await saveTabStateMap(map);
      changed = true;
    }
    if (readyTabId === tabId) {
      await setReadyTabId(null);
      changed = true;
    }
    if (changed) {
      await syncPowerAndTabs();
    }
  })();
});

// Khi người dùng bấm vào thông báo hoặc nút "Mở trang khóa học" -> nhảy thẳng tới đúng trang khóa học đó
function focusTabFromNotification(notificationId: string): void {
  const match = notificationId.match(/^toi-luot-tab-(\d+)-/);
  chrome.notifications.clear(notificationId);
  if (!match) return;

  const tabId = Number.parseInt(match[1], 10);
  void focusTab(tabId);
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
