import type { StoreAssetsConfig } from "./config";

export interface TemplateAssets {
  iconSvgDataUri: string;
  popupDataUri: string;
  overviewDataUri: string;
  workBgDataUri: string;
  earlyAlertDataUri: string;
  readyAlertDataUri: string;
}

export interface RenderSpec {
  id: string;
  filename: string;
  label: string;
  width: number;
  height: number;
  html: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const BASE_CSS = `
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #000000;
    overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  .canvas {
    position: relative;
    overflow: hidden;
  }
`;

/** 1. Small Promo Tile (440x280) */
function renderPromoSmall(
  cfg: StoreAssetsConfig,
  assets: TemplateAssets
): string {
  const s = cfg.promoSmall;
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<style>
  ${BASE_CSS}
  .canvas {
    width: 440px;
    height: 280px;
    background: linear-gradient(135deg, #075985 0%, #0284c7 52%, #0ea5e9 100%);
    color: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 22px 24px 20px;
  }
  .glow-1 {
    position: absolute;
    width: 280px;
    height: 280px;
    border-radius: 999px;
    background: radial-gradient(circle, rgba(255, 195, 77, 0.24) 0%, rgba(255, 195, 77, 0) 70%);
    top: -110px;
    right: -75px;
    pointer-events: none;
  }
  .glow-2 {
    position: absolute;
    width: 300px;
    height: 300px;
    border-radius: 999px;
    background: radial-gradient(circle, rgba(56, 189, 248, 0.34) 0%, rgba(56, 189, 248, 0) 72%);
    bottom: -140px;
    left: -80px;
    pointer-events: none;
  }
  .rings {
    position: absolute;
    right: -28px;
    top: 18px;
    width: 190px;
    height: 190px;
    border-radius: 999px;
    border: 1.5px solid rgba(255, 255, 255, 0.14);
    pointer-events: none;
  }
  .rings::after {
    content: "";
    position: absolute;
    inset: 22px;
    border-radius: 999px;
    border: 1.5px solid rgba(255, 255, 255, 0.1);
  }
  .top-row {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .icon-wrap {
    width: 60px;
    height: 60px;
    border-radius: 16px;
    background: rgba(255, 255, 255, 0.96);
    padding: 4px;
    box-shadow: 0 10px 24px rgba(3, 40, 74, 0.28);
    flex-shrink: 0;
  }
  .icon-wrap img {
    width: 100%;
    height: 100%;
    display: block;
    border-radius: 12px;
  }
  .brand-col {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .domain-pill {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: 6px;
    padding: 3px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.2);
    border: 1px solid rgba(255, 255, 255, 0.34);
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.01em;
    color: #ffffff;
  }
  .domain-dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: #4ade80;
  }
  .title {
    font-size: 32px;
    font-weight: 800;
    letter-spacing: -0.025em;
    line-height: 1.08;
    text-shadow: 0 2px 10px rgba(3, 40, 74, 0.22);
  }
  .subtitle {
    position: relative;
    z-index: 2;
    font-size: 15.5px;
    font-weight: 500;
    line-height: 1.4;
    color: rgba(255, 255, 255, 0.96);
    max-width: 375px;
    text-wrap: balance;
  }
  .status-bar {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    background: rgba(15, 23, 42, 0.86);
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 13px;
    padding: 10px 13px;
    box-shadow: 0 10px 24px rgba(2, 32, 60, 0.28);
  }
  .status-left {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .live-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #22c55e;
    box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.28);
    flex-shrink: 0;
  }
  .pos-text {
    font-size: 13.5px;
    font-weight: 700;
    color: #ffffff;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .pos-num {
    color: #38bdf8;
  }
  .eta-chip {
    background: rgba(249, 115, 22, 0.22);
    border: 1px solid rgba(251, 146, 60, 0.48);
    color: #fed7aa;
    font-size: 11.5px;
    font-weight: 700;
    padding: 4px 9px;
    border-radius: 999px;
    white-space: nowrap;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="glow-1"></div>
    <div class="glow-2"></div>
    <div class="rings"></div>

    <div class="top-row">
      <div class="icon-wrap">
        <img src="${assets.iconSvgDataUri}" alt="Tới Lượt" />
      </div>
      <div class="brand-col">
        <div class="domain-pill">
          <span class="domain-dot"></span>
          <span>${escapeHtml(s.badge)}</span>
        </div>
        <div class="title">${escapeHtml(s.title)}</div>
      </div>
    </div>

    <div class="subtitle">${escapeHtml(s.subtitle)}</div>

    <div class="status-bar">
      <div class="status-left">
        <span class="live-dot"></span>
        <span class="pos-text">${escapeHtml(s.pillLabel)} <span class="pos-num">${escapeHtml(s.pillPosition)}</span></span>
      </div>
      <div class="eta-chip">${escapeHtml(s.pillEta)}</div>
    </div>
  </div>
</body>
</html>`;
}

/** 2. Marquee Promo Tile (1400x560) */
function renderPromoMarquee(
  cfg: StoreAssetsConfig,
  assets: TemplateAssets
): string {
  const m = cfg.promoMarquee;
  const pillsHtml = m.featurePills
    .map(
      (p) => `<div class="pill">
        <span class="pill-check">✓</span>
        <span>${escapeHtml(p)}</span>
      </div>`
    )
    .join("");

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<style>
  ${BASE_CSS}
  .canvas {
    width: 1400px;
    height: 560px;
    background: linear-gradient(122deg, #082f49 0%, #0369a1 45%, #0284c7 78%, #0ea5e9 100%);
    color: #ffffff;
    display: flex;
    align-items: center;
    padding: 0 72px;
    gap: 50px;
  }
  .bg-grid {
    position: absolute;
    inset: 0;
    background-image: radial-gradient(rgba(255, 255, 255, 0.11) 1.2px, transparent 1.2px);
    background-size: 28px 28px;
    opacity: 0.45;
    pointer-events: none;
  }
  .orb-warm {
    position: absolute;
    width: 560px;
    height: 560px;
    border-radius: 999px;
    background: radial-gradient(circle, rgba(251, 146, 60, 0.25) 0%, rgba(251, 146, 60, 0) 68%);
    right: -80px;
    top: -170px;
    pointer-events: none;
  }
  .orb-cool {
    position: absolute;
    width: 620px;
    height: 620px;
    border-radius: 999px;
    background: radial-gradient(circle, rgba(56, 189, 248, 0.3) 0%, rgba(56, 189, 248, 0) 70%);
    left: -140px;
    bottom: -260px;
    pointer-events: none;
  }

  .left {
    position: relative;
    z-index: 2;
    width: 710px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .brand-header {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .brand-logo {
    width: 66px;
    height: 66px;
    border-radius: 17px;
    background: #ffffff;
    padding: 4px;
    box-shadow: 0 12px 28px rgba(2, 32, 60, 0.32);
    flex-shrink: 0;
  }
  .brand-logo img {
    width: 100%;
    height: 100%;
    display: block;
    border-radius: 13px;
  }
  .brand-meta {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .brand-name {
    font-size: 26px;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }
  .badge-pill {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: 7px;
    padding: 4px 13px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.18);
    border: 1px solid rgba(255, 255, 255, 0.3);
    font-size: 13.5px;
    font-weight: 700;
    color: #ffffff;
  }
  .badge-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: #4ade80;
  }
  .headline {
    font-size: 46px;
    font-weight: 800;
    line-height: 1.13;
    letter-spacing: -0.03em;
    color: #ffffff;
    text-wrap: balance;
    text-shadow: 0 4px 18px rgba(2, 24, 48, 0.26);
  }
  .subheadline {
    font-size: 18.5px;
    line-height: 1.5;
    color: rgba(240, 249, 255, 0.93);
    max-width: 650px;
    text-wrap: balance;
  }
  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 4px;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 9px 14px;
    border-radius: 12px;
    background: rgba(15, 23, 42, 0.36);
    border: 1px solid rgba(255, 255, 255, 0.22);
    font-size: 14px;
    font-weight: 600;
    color: #ffffff;
  }
  .pill-check {
    width: 19px;
    height: 19px;
    border-radius: 999px;
    background: #22c55e;
    color: #052e16;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11.5px;
    font-weight: 800;
  }

  .right {
    position: relative;
    z-index: 2;
    flex: 1;
    height: 560px;
  }

  .tab-preview {
    position: absolute;
    top: 34px;
    left: -14px;
    z-index: 4;
    background: #f1f5f9;
    border-radius: 14px;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    box-shadow: 0 18px 38px rgba(2, 24, 48, 0.34);
    border: 1px solid rgba(255, 255, 255, 0.85);
  }
  .tab-chip {
    background: #ffffff;
    border-radius: 9px;
    padding: 7px 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
  }
  .tab-spinner {
    width: 12px;
    height: 12px;
    border-radius: 999px;
    border: 2px solid #0284c7;
    border-top-color: transparent;
  }
  .tab-text {
    font-size: 13px;
    font-weight: 700;
    color: #0f172a;
    white-space: nowrap;
  }
  .ext-badge-wrap {
    position: relative;
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .ext-badge-wrap img {
    width: 24px;
    height: 24px;
    border-radius: 6px;
  }
  .ext-badge {
    position: absolute;
    bottom: -2px;
    right: -6px;
    background: #d97706;
    color: #ffffff;
    font-size: 9.5px;
    font-weight: 800;
    padding: 1px 4px;
    border-radius: 4px;
    line-height: 1.15;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  }

  .popup-frame {
    position: absolute;
    top: 82px;
    right: 6px;
    width: 344px;
    height: 448px;
    border-radius: 18px;
    overflow: hidden;
    background: #f1f5f9;
    box-shadow: 0 28px 60px rgba(2, 24, 48, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.35);
    z-index: 2;
  }
  .popup-frame img {
    width: 392px;
    height: auto;
    display: block;
    margin-top: -40px;
    margin-left: -4px;
  }

  .ready-toast {
    position: absolute;
    bottom: 36px;
    left: -30px;
    z-index: 5;
    width: 336px;
    background: #ffffff;
    color: #0f172a;
    border-radius: 15px;
    border-left: 6px solid #16a34a;
    padding: 14px 16px;
    box-shadow: 0 20px 44px rgba(2, 24, 48, 0.38);
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }
  .toast-icon {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: #dcfce7;
    color: #16a34a;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    font-weight: 800;
    flex-shrink: 0;
  }
  .toast-eyebrow {
    font-size: 10.5px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #15803d;
    margin-bottom: 2px;
  }
  .toast-title {
    font-size: 15px;
    font-weight: 800;
    color: #0f172a;
    margin-bottom: 3px;
  }
  .toast-sub {
    font-size: 12.5px;
    line-height: 1.4;
    color: #475569;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="bg-grid"></div>
    <div class="orb-warm"></div>
    <div class="orb-cool"></div>

    <div class="left">
      <div class="brand-header">
        <div class="brand-logo">
          <img src="${assets.iconSvgDataUri}" alt="${escapeHtml(cfg.brand.name)}" />
        </div>
        <div class="brand-meta">
          <div class="brand-name">${escapeHtml(cfg.brand.name)}</div>
          <div class="badge-pill">
            <span class="badge-dot"></span>
            <span>${escapeHtml(m.badge)}</span>
          </div>
        </div>
      </div>

      <div class="headline">${escapeHtml(m.headline)}</div>
      <div class="subheadline">${escapeHtml(m.subheadline)}</div>
      <div class="pills">${pillsHtml}</div>
    </div>

    <div class="right">
      <div class="tab-preview">
        <div class="tab-chip">
          <span class="tab-spinner"></span>
          <span class="tab-text">${escapeHtml(m.tabLabel)}</span>
        </div>
        <div class="ext-badge-wrap">
          <img src="${assets.iconSvgDataUri}" alt="" />
          <span class="ext-badge">${escapeHtml(m.badgeCount)}</span>
        </div>
      </div>

      <div class="popup-frame">
        <img src="${assets.popupDataUri}" alt="Popup Tới Lượt" />
      </div>

      <div class="ready-toast">
        <div class="toast-icon">✓</div>
        <div>
          <div class="toast-eyebrow">TỚI LƯỢT · THÔNG BÁO</div>
          <div class="toast-title">${escapeHtml(m.toastTitle)}</div>
          <div class="toast-sub">${escapeHtml(m.toastSubtitle)}</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/** 3. Screenshot 1 (1280x800): Tổng quan trên binhdanhocvuso + cam kết an toàn gọn gàng */
function renderScreenshotOverview(
  cfg: StoreAssetsConfig,
  assets: TemplateAssets
): string {
  const sc = cfg.screenshots.overview;
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<style>
  ${BASE_CSS}
  .canvas {
    width: 1280px;
    height: 800px;
    background: linear-gradient(155deg, #0c4a6e 0%, #0369a1 48%, #0284c7 100%);
    color: #ffffff;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px 48px 28px;
    gap: 18px;
  }
  .bg-glow {
    position: absolute;
    width: 720px;
    height: 400px;
    border-radius: 999px;
    background: radial-gradient(circle, rgba(56, 189, 248, 0.34) 0%, rgba(56, 189, 248, 0) 70%);
    top: -150px;
    left: 50%;
    transform: translateX(-50%);
    pointer-events: none;
  }
  .header {
    position: relative;
    z-index: 2;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
  }
  .eyebrow-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 14px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.16);
    border: 1px solid rgba(255, 255, 255, 0.26);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #e0f2fe;
  }
  .eyebrow-row img {
    width: 18px;
    height: 18px;
    border-radius: 4px;
  }
  .headline {
    font-size: 34px;
    font-weight: 800;
    letter-spacing: -0.025em;
    line-height: 1.15;
    text-wrap: balance;
  }
  .subtitle {
    font-size: 15.5px;
    color: rgba(240, 249, 255, 0.92);
    max-width: 860px;
    line-height: 1.4;
    text-wrap: balance;
  }

  .stage {
    position: relative;
    z-index: 2;
    width: 1080px;
    height: 588px;
    flex-shrink: 0;
  }
  .shot-frame {
    width: 1080px;
    height: 588px;
    border-radius: 14px;
    overflow: hidden;
    background: #ffffff;
    box-shadow: 0 26px 60px rgba(2, 24, 48, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.45);
  }
  .shot-frame img {
    width: 1080px;
    height: 588px;
    display: block;
    object-fit: cover;
  }

  .callout {
    position: absolute;
    z-index: 5;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 14px;
    border-radius: 999px;
    background: #0f172a;
    color: #ffffff;
    font-size: 13px;
    font-weight: 700;
    box-shadow: 0 10px 24px rgba(15, 23, 42, 0.34);
    border: 2px solid #ffffff;
  }
  .callout-num {
    width: 21px;
    height: 21px;
    border-radius: 999px;
    background: #f97316;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11.5px;
    font-weight: 800;
  }
  .callout-1 {
    top: 62px;
    left: 46px;
  }
  .callout-2 {
    top: 4px;
    right: 106px;
  }
  .callout-3 {
    bottom: 50px;
    right: 12px;
  }
  .ring {
    position: absolute;
    z-index: 4;
    border: 2.5px solid #f97316;
    border-radius: 9px;
    box-shadow: 0 0 0 4px rgba(249, 115, 22, 0.22);
    pointer-events: none;
  }
  .ring-tab {
    top: 2px;
    left: 46px;
    width: 176px;
    height: 24px;
  }
  .ring-badge {
    top: 26px;
    right: 52px;
    width: 31px;
    height: 24px;
  }
  .ring-widget {
    bottom: 3px;
    right: 3px;
    width: 174px;
    height: 38px;
  }

  /* Compact trust chip tucked cleanly into empty lower-left area */
  .privacy-pill {
    position: absolute;
    bottom: 18px;
    left: 20px;
    z-index: 5;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 14px;
    border-radius: 999px;
    background: #f0fdf4;
    border: 1.5px solid #86efac;
    color: #166534;
    font-size: 12.5px;
    font-weight: 700;
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.1);
  }
  .privacy-pill svg {
    width: 16px;
    height: 16px;
    color: #16a34a;
    flex-shrink: 0;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="bg-glow"></div>

    <div class="header">
      <div class="eyebrow-row">
        <img src="${assets.iconSvgDataUri}" alt="" />
        <span>${escapeHtml(sc.eyebrow)}</span>
      </div>
      <div class="headline">${escapeHtml(sc.headline)}</div>
      <div class="subtitle">${escapeHtml(sc.subtitle)}</div>
    </div>

    <div class="stage">
      <div class="shot-frame">
        <img src="${assets.overviewDataUri}" alt="Tổng quan Tới Lượt" />
      </div>
      <div class="ring ring-tab"></div>
      <div class="ring ring-badge"></div>
      <div class="ring ring-widget"></div>

      <div class="callout callout-1">
        <span class="callout-num">1</span>
        <span>${escapeHtml(sc.callouts[0])}</span>
      </div>
      <div class="callout callout-2">
        <span class="callout-num">2</span>
        <span>${escapeHtml(sc.callouts[1])}</span>
      </div>
      <div class="callout callout-3">
        <span class="callout-num">3</span>
        <span>${escapeHtml(sc.callouts[2])}</span>
      </div>

      <div class="privacy-pill">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
        <span>${escapeHtml(sc.privacyBadge)}</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * 4. Screenshot 2 (1280x800): Mở tab khác làm việc khác — nhận thông báo sắp tới & vào học được
 * Dùng 100% ảnh thật từ Screenshot 10.48.20 (báo sớm #34) và 10.48.28 (vào học ngay + badge VÀO!)
 */
function renderScreenshotWorkOtherTab(
  cfg: StoreAssetsConfig,
  assets: TemplateAssets
): string {
  const sc = cfg.screenshots.workOtherTab;

  // Vùng cửa sổ thông báo thật trong ảnh 1913x1046: x=1511..1892 (w=382), y=814..1026 (h=212)
  // Hiển thị ở kích thước 382x212 (tỷ lệ 1:1 siêu nét)
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<style>
  ${BASE_CSS}
  .canvas {
    width: 1280px;
    height: 800px;
    background: linear-gradient(145deg, #f0f9ff 0%, #e0f2fe 58%, #f8fafc 100%);
    color: #0f172a;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px 48px 28px;
    gap: 18px;
  }
  .bg-orb {
    position: absolute;
    width: 660px;
    height: 660px;
    border-radius: 999px;
    background: radial-gradient(circle, rgba(2, 132, 199, 0.12) 0%, rgba(2, 132, 199, 0) 68%);
    right: -140px;
    bottom: -220px;
    pointer-events: none;
  }
  .header {
    position: relative;
    z-index: 2;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
  }
  .eyebrow-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 14px;
    border-radius: 999px;
    background: #ffffff;
    border: 1px solid #bae6fd;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #0369a1;
    box-shadow: 0 2px 8px rgba(2, 132, 199, 0.08);
  }
  .eyebrow-row img {
    width: 18px;
    height: 18px;
    border-radius: 4px;
  }
  .headline {
    font-size: 34px;
    font-weight: 800;
    letter-spacing: -0.025em;
    line-height: 1.15;
    color: #0f172a;
    text-wrap: balance;
  }
  .subtitle {
    font-size: 15.5px;
    color: #475569;
    max-width: 860px;
    line-height: 1.42;
    text-wrap: balance;
  }

  /* Browser stage matching 1914:1045 -> 1080 x 590 */
  .stage {
    position: relative;
    z-index: 2;
    width: 1080px;
    height: 590px;
    flex-shrink: 0;
  }
  .shot-frame {
    width: 1080px;
    height: 590px;
    border-radius: 14px;
    overflow: hidden;
    background: #ffffff;
    box-shadow: 0 24px 56px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(148, 163, 184, 0.4);
  }
  .shot-frame > img {
    width: 1080px;
    height: 590px;
    display: block;
    object-fit: cover;
  }

  /* Soft light scrim at bottom of Google Docs page so the 2 real zoomed popups pop cleanly without ghosting */
  .bottom-scrim {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 315px;
    border-radius: 0 0 14px 14px;
    background: linear-gradient(180deg, rgba(248, 250, 252, 0) 0%, rgba(248, 250, 252, 0.96) 38%, #f1f5f9 54%, #f1f5f9 100%);
    pointer-events: none;
    z-index: 3;
  }

  /* Highlight ring around the real green "VÀO!" badge on Chrome toolbar */
  .ring-badge {
    position: absolute;
    top: 22px;
    right: 74px;
    width: 28px;
    height: 24px;
    border: 2.5px solid #16a34a;
    border-radius: 8px;
    box-shadow: 0 0 0 4px rgba(22, 163, 74, 0.22);
    z-index: 5;
    pointer-events: none;
  }
  .badge-callout {
    position: absolute;
    top: 16px;
    right: 112px;
    z-index: 6;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 14px;
    border-radius: 999px;
    background: #0f172a;
    color: #ffffff;
    font-size: 12.5px;
    font-weight: 700;
    border: 2px solid #ffffff;
    box-shadow: 0 10px 24px rgba(15, 23, 42, 0.25);
  }
  .badge-callout-dot {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: #22c55e;
  }

  /* Two real cropped alert windows side-by-side at 1:1 native sharpness */
  .alerts-dock {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 24px;
    z-index: 6;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 22px;
  }
  .alert-col {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }
  .step-pill {
    display: inline-flex;
    align-items: center;
    padding: 5px 13px;
    border-radius: 999px;
    font-size: 12.5px;
    font-weight: 800;
    letter-spacing: 0.01em;
    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.1);
  }
  .step-early {
    background: #fffbeb;
    border: 1.5px solid #f59e0b;
    color: #b45309;
  }
  .step-ready {
    background: #f0fdf4;
    border: 1.5px solid #16a34a;
    color: #15803d;
  }
  .crop-box {
    width: 382px;
    height: 212px;
    border-radius: 14px;
    overflow: hidden;
    background: #ffffff;
    box-shadow: 0 20px 44px rgba(15, 23, 42, 0.22), 0 0 0 1px rgba(148, 163, 184, 0.35);
    position: relative;
  }
  .crop-box img {
    position: absolute;
    width: 1913px;
    height: 1046px;
    left: -1511px;
    top: -814px;
    max-width: none;
    display: block;
  }
  .crop-box.ready-box img {
    width: 1914px;
    height: 1045px;
    left: -1511px;
    top: -814px;
  }
  .flow-arrow {
    width: 40px;
    height: 40px;
    border-radius: 999px;
    background: #0284c7;
    color: #ffffff;
    font-size: 20px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 86px;
    box-shadow: 0 8px 18px rgba(2, 132, 199, 0.32);
    flex-shrink: 0;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="bg-orb"></div>

    <div class="header">
      <div class="eyebrow-row">
        <img src="${assets.iconSvgDataUri}" alt="" />
        <span>${escapeHtml(sc.eyebrow)}</span>
      </div>
      <div class="headline">${escapeHtml(sc.headline)}</div>
      <div class="subtitle">${escapeHtml(sc.subtitle)}</div>
    </div>

    <div class="stage">
      <div class="shot-frame">
        <img src="${assets.workBgDataUri}" alt="Làm việc trên tab khác" />
      </div>
      <div class="bottom-scrim"></div>

      <div class="ring-badge"></div>
      <div class="badge-callout">
        <span class="badge-callout-dot"></span>
        <span>${escapeHtml(sc.badgeCallout)}</span>
      </div>

      <div class="alerts-dock">
        <div class="alert-col">
          <div class="step-pill step-early">${escapeHtml(sc.earlyStepLabel)}</div>
          <div class="crop-box">
            <img src="${assets.earlyAlertDataUri}" alt="Thông báo sắp tới lượt" />
          </div>
        </div>

        <div class="flow-arrow">→</div>

        <div class="alert-col">
          <div class="step-pill step-ready">${escapeHtml(sc.readyStepLabel)}</div>
          <div class="crop-box ready-box">
            <img src="${assets.readyAlertDataUri}" alt="Thông báo đã vào học được" />
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function buildAllRenderSpecs(
  cfg: StoreAssetsConfig,
  assets: TemplateAssets
): RenderSpec[] {
  return [
    {
      id: "promo-small",
      filename: "promo-small-440x280.png",
      label: "Small Promo Tile (440×280)",
      width: 440,
      height: 280,
      html: renderPromoSmall(cfg, assets),
    },
    {
      id: "promo-marquee",
      filename: "promo-marquee-1400x560.png",
      label: "Marquee Promo Tile (1400×560)",
      width: 1400,
      height: 560,
      html: renderPromoMarquee(cfg, assets),
    },
    {
      id: "screenshot-1-overview",
      filename: "screenshot-1-overview-1280x800.png",
      label: "Screenshot 1 — Theo dõi vị trí hiện tại & giữ tab và máy thức (1280×800)",
      width: 1280,
      height: 800,
      html: renderScreenshotOverview(cfg, assets),
    },
    {
      id: "screenshot-2-work-other-tab",
      filename: "screenshot-2-work-other-tab-1280x800.png",
      label: "Screenshot 2 — Mở tab khác làm việc, nhận thông báo vào học được (1280×800)",
      width: 1280,
      height: 800,
      html: renderScreenshotWorkOtherTab(cfg, assets),
    },
  ];
}
