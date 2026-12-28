/**
 * Cấu hình nội dung cho bộ 4 ảnh đăng Chrome Web Store (2 Promo + 2 Screenshot).
 *
 * Bạn chỉ cần sửa tiêu đề, phụ đề, nhãn hoặc đường dẫn ảnh tại file này,
 * sau đó chạy lệnh:
 *   bun run store:assets
 *
 * Ảnh PNG 24-bit (không alpha, đúng chuẩn Chrome Web Store) sẽ được xuất vào:
 *   store-assets/out/
 */

export interface StoreAssetsConfig {
  brand: {
    name: string;
    domain: string;
    iconSvgPath: string;
  };
  promoSmall: {
    badge: string;
    title: string;
    subtitle: string;
    pillLabel: string;
    pillPosition: string;
    pillEta: string;
  };
  promoMarquee: {
    badge: string;
    headline: string;
    subheadline: string;
    featurePills: string[];
    tabLabel: string;
    badgeCount: string;
    toastTitle: string;
    toastSubtitle: string;
    popupScreenshotPath: string;
  };
  screenshots: {
    overview: {
      eyebrow: string;
      headline: string;
      subtitle: string;
      screenshotPath: string;
      callouts: [string, string, string];
      privacyBadge: string;
    };
    workOtherTab: {
      eyebrow: string;
      headline: string;
      subtitle: string;
      backgroundScreenshotPath: string;
      earlyAlertScreenshotPath: string;
      readyAlertScreenshotPath: string;
      badgeCallout: string;
      earlyStepLabel: string;
      readyStepLabel: string;
    };
  };
}

export const STORE_ASSETS_CONFIG: StoreAssetsConfig = {
  brand: {
    name: "Tới Lượt",
    domain: "binhdanhocvuso.gov.vn",
    iconSvgPath: "public/icons/icon.svg",
  },

  // 1. Small Promo Tile (440x280) — Ô quảng bá nhỏ trên Chrome Web Store
  promoSmall: {
    badge: "binhdanhocvuso.gov.vn",
    title: "Tới Lượt",
    subtitle: "Theo dõi hàng đợi & thông báo khi vào học được trên binhdanhocvuso",
    pillLabel: "Vị trí hiện tại",
    pillPosition: "#142",
    pillEta: "Ước tính còn ~2 phút",
  },

  // 2. Marquee Promo Tile (1400x560) — Banner lớn nổi bật trên Chrome Web Store
  promoMarquee: {
    badge: "Dành riêng cho binhdanhocvuso.gov.vn",
    headline: "Không còn phải ngồi canh mòn mỏi binhdanhocvuso",
    subheadline:
      "Xem vị trí hiện tại trong hàng chờ & ước tính thời gian chờ ngay trên tab, giữ tab và máy thức và thông báo vào học ngay khi tới lượt.",
    featurePills: [
      "Vị trí hiện tại trong hàng chờ & ước tính thời gian chờ",
      "Giữ cho tab và máy thức",
      "Thông báo khi vào học được",
    ],
    tabLabel: "[#34 - Còn ~1p] binhdanhocvuso...",
    badgeCount: "#34",
    toastTitle: "Tới lượt rồi — Vào học ngay!",
    toastSubtitle: "Khóa học binhdanhocvuso đã mở — bấm để nhảy thẳng tới tab học.",
    popupScreenshotPath: "screenshots/dashboard.png",
  },

  // 3. Bộ 2 Screenshot chuẩn 1280x800 (16:10) cô đọng, dễ nắm bắt trong 1 cái nhìn
  screenshots: {
    // Tấm 1: Theo dõi hàng đợi, cài đặt & an toàn ngay trên binhdanhocvuso
    overview: {
      eyebrow: "BINHDANHOCVUSO.GOV.VN",
      headline: "Theo dõi vị trí hiện tại & giữ tab và máy thức",
      subtitle:
        "Xem vị trí hiện tại trong hàng đợi và ước tính thời gian chờ ngay trên tab — không cần ngồi canh màn hình.",
      screenshotPath: "screenshots/overview.png",
      callouts: [
        "Vị trí hiện tại & ước tính trên tab",
        "Số rút gọn trên biểu tượng",
        "Thanh trạng thái góc màn hình",
      ],
      privacyBadge: "An toàn · Không can thiệp bài học hay đọc VNeID",
    },

    // Tấm 2: Mở tab khác làm việc thoải mái — vẫn nhận thông báo sắp tới & vào học được
    workOtherTab: {
      eyebrow: "MỞ TAB KHÁC · LÀM VIỆC KHÁC",
      headline: "Cứ làm việc khác — có thông báo khi vào học được",
      subtitle:
        "Thoải mái soạn tài liệu hay chuyển sang tab khác. Tới Lượt nhắc trước khi sắp tới và mở ngay khóa học binhdanhocvuso chỉ với 1 bấm.",
      backgroundScreenshotPath: "screenshots/Screenshot 2026-12-28 at 10.48.28.png",
      earlyAlertScreenshotPath: "screenshots/Screenshot 2026-12-28 at 10.48.20.png",
      readyAlertScreenshotPath: "screenshots/Screenshot 2026-12-28 at 10.48.28.png",
      badgeCallout: "Biểu tượng báo xanh khi vào học được",
      earlyStepLabel: "1 · Nhắc trước khi sắp tới lượt",
      readyStepLabel: "2 · Thông báo vào học được ngay",
    },
  },
};
