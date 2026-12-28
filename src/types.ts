/**
 * Cài đặt người dùng (lưu trong chrome.storage.local để giữ lại sau khi tắt trình duyệt)
 */
export interface UserSettings {
  /** Phát âm thanh chuông báo qua Offscreen Document */
  soundEnabled: boolean;
  /** Mở cửa sổ thông báo nổi trong Chrome khi đang ở tab/ứng dụng khác (chống bị macOS / Tập trung ẩn mất thông báo) */
  popupFallbackEnabled: boolean;
  /** Báo sớm khi vị trí còn <= ngưỡng này (0 = tắt báo sớm) */
  earlyAlertThreshold: number;
  /**
   * Chế độ chống Sleep máy tính:
   * - "system": Giữ CPU & mạng thức, màn hình vẫn được phép tắt tiết kiệm pin (Khuyên dùng)
   * - "display": Giữ sáng cả màn hình
   * - "off": Không can thiệp nguồn OS (chỉ chống Chrome xả RAM tab)
   */
  keepAwakeMode: "system" | "display" | "off";
}

export const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  popupFallbackEnabled: true,
  earlyAlertThreshold: 150,
  keepAwakeMode: "system",
};

/** Một mẫu đo vị trí theo thời gian để tính tốc độ nhả hàng chờ */
export interface QueueSample {
  timestamp: number;
  position: number;
}

/** Trạng thái hàng chờ của từng Tab (lưu trong chrome.storage.session) */
export interface TabQueueState {
  tabId: number;
  url: string;
  inQueue: boolean;
  currentPosition: number | null;
  initialPosition: number | null;
  etaSeconds: number | null;
  speedPerMinute: number | null;
  earlyAlertFired: boolean;
  samples: QueueSample[];
  updatedAt: number;
}

/** Kết quả trả về cho Content Script sau mỗi lần báo vị trí mới */
export interface QueueUpdateResponse {
  etaSeconds: number | null;
  speedPerMinute: number | null;
}

/** Kết quả trả về cho Popup khi mở bảng điều khiển */
export interface StatusResponse {
  activeTabs: TabQueueState[];
  settings: UserSettings;
  notificationPermission: "granted" | "denied";
  isMac: boolean;
}

/** Kết quả trả về khi bấm "Nghe thử chuông & thông báo" */
export interface TestAlertResponse {
  ok: boolean;
  permissionLevel: "granted" | "denied";
  isMac: boolean;
  error?: string;
  pageToastShown: boolean;
  popupWindowShown: boolean;
}

/**
 * Các gói tin (Message) trao đổi giữa Content Script, Popup, Background, Alert và Offscreen.
 * Dùng Discriminated Union của TypeScript giúp trình soạn thảo kiểm tra chặt từng trường dữ liệu.
 */
export type ExtensionMessage =
  | {
      type: "QUEUE_POSITION_UPDATE";
      position: number;
      url: string;
    }
  | {
      type: "QUEUE_CLEARED";
      url: string;
    }
  | {
      type: "GET_STATUS";
    }
  | {
      type: "UPDATE_SETTINGS";
      settings: Partial<UserSettings>;
    }
  | {
      type: "TEST_ALERT";
    }
  | {
      type: "TEST_POPUP_ALERT";
    }
  | {
      type: "PLAY_SOUND";
      kind: "early" | "ready";
    }
  | {
      type: "SHOW_PAGE_TOAST";
      kind: "early" | "ready" | "test";
      title: string;
      message: string;
    }
  | {
      type: "FOCUS_TAB";
      tabId: number;
    };
