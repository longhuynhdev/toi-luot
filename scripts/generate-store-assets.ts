import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import { STORE_ASSETS_CONFIG } from "../store-assets/config";
import { buildAllRenderSpecs, type RenderSpec } from "../store-assets/templates";

const ROOT = resolve(import.meta.dir, "..");
const OUT_DIR = join(ROOT, "store-assets", "out");

/** Bảng CRC32 để ghi lại PNG 24-bit RGB chuẩn (không alpha, không cần thư viện ngoài) */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, Buffer.from(data)])), 0);
  return Buffer.concat([lenBuf, typeBuf, Buffer.from(data), crcBuf]);
}

/**
 * Cắt chính xác vùng (0, 0, targetW, targetH) từ ảnh PNG do Chrome headless xuất ra
 * và đóng gói thành PNG 24-bit RGB (colorType = 2, không có kênh alpha — chuẩn Chrome Web Store).
 */
function cropPngTo24BitRgb(pngBytes: Buffer, targetW: number, targetH: number): Buffer {
  let off = 8;
  let srcW = 0;
  let srcH = 0;
  let colorType = 2;
  const idats: Buffer[] = [];

  while (off < pngBytes.length) {
    const len = pngBytes.readUInt32BE(off);
    const type = pngBytes.subarray(off + 4, off + 8).toString("ascii");
    const data = pngBytes.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      srcW = data.readUInt32BE(0);
      srcH = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === "IDAT") {
      idats.push(data);
    }
    off += 12 + len;
  }

  const bpp = colorType === 6 ? 4 : 3;
  const srcStride = srcW * bpp;
  const raw = inflateSync(Buffer.concat(idats));

  const pixels = Buffer.alloc(srcH * srcStride);
  for (let y = 0; y < srcH; y++) {
    const filter = raw[y * (srcStride + 1)];
    const rowIn = y * (srcStride + 1) + 1;
    const rowOut = y * srcStride;
    for (let x = 0; x < srcStride; x++) {
      const v = raw[rowIn + x];
      const a = x >= bpp ? pixels[rowOut + x - bpp] : 0;
      const b = y > 0 ? pixels[rowOut - srcStride + x] : 0;
      const c = x >= bpp && y > 0 ? pixels[rowOut - srcStride + x - bpp] : 0;
      let val = v;
      if (filter === 1) val = (v + a) & 255;
      else if (filter === 2) val = (v + b) & 255;
      else if (filter === 3) val = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        val = (v + pr) & 255;
      }
      pixels[rowOut + x] = val;
    }
  }

  const outStride = 1 + targetW * 3;
  const outRaw = Buffer.alloc(targetH * outStride);
  for (let y = 0; y < targetH; y++) {
    const outRow = y * outStride;
    outRaw[outRow] = 0;
    const srcRow = y * srcStride;
    for (let x = 0; x < targetW; x++) {
      const si = srcRow + x * bpp;
      const di = outRow + 1 + x * 3;
      outRaw[di] = pixels[si];
      outRaw[di + 1] = pixels[si + 1];
      outRaw[di + 2] = pixels[si + 2];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(targetW, 0);
  ihdr.writeUInt32BE(targetH, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB 24-bit, NO alpha
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(outRaw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function findChromeBinary(): string {
  if (process.env.CHROME_BIN && existsSync(process.env.CHROME_BIN)) {
    return process.env.CHROME_BIN;
  }

  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];

  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }

  throw new Error(
    "Không tìm thấy trình duyệt Chrome/Chromium. Hãy đặt biến môi trường CHROME_BIN=/duong/dan/chrome."
  );
}

function fileToDataUri(relPath: string, mime: string): string {
  const fullPath = resolve(ROOT, relPath);
  if (!existsSync(fullPath)) {
    throw new Error(`Không tìm thấy file ảnh nguồn: ${fullPath}`);
  }
  const base64 = readFileSync(fullPath).toString("base64");
  return `data:${mime};base64,${base64}`;
}

function renderSpecToPng(
  chromeBin: string,
  spec: RenderSpec,
  workDir: string
): string {
  const htmlPath = join(workDir, `${spec.id}.html`);
  const rawPngPath = join(workDir, `${spec.id}-raw.png`);
  const profileDir = join(workDir, `profile-${spec.id}`);
  const outPath = join(OUT_DIR, spec.filename);

  writeFileSync(htmlPath, spec.html, "utf-8");

  const winW = Math.max(spec.width, 520);
  const winH = spec.height + 160;

  const proc = Bun.spawnSync(
    [
      chromeBin,
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--user-data-dir=${profileDir}`,
      `--window-size=${winW},${winH}`,
      `--screenshot=${rawPngPath}`,
      `file://${htmlPath}`,
    ],
    {
      stdout: "pipe",
      stderr: "pipe",
    }
  );

  if (proc.exitCode !== 0 || !existsSync(rawPngPath)) {
    const errText = new TextDecoder().decode(proc.stderr);
    throw new Error(`Lỗi khi xuất ${spec.filename} (code ${proc.exitCode}):\n${errText}`);
  }

  const cropped = cropPngTo24BitRgb(readFileSync(rawPngPath), spec.width, spec.height);
  writeFileSync(outPath, cropped);

  return outPath;
}

function writePreviewGallery(specs: RenderSpec[]): void {
  const cards = specs
    .map(
      (s) => `
      <section class="card">
        <div class="meta">
          <h2>${s.label}</h2>
          <code>store-assets/out/${s.filename} (${s.width}×${s.height})</code>
        </div>
        <img src="out/${s.filename}" alt="${s.label}" />
      </section>`
    )
    .join("\n");

  const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>Xem trước Banner & Screenshot — Tới Lượt</title>
<style>
  body {
    margin: 0;
    padding: 32px;
    background: #0f172a;
    color: #f8fafc;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  h1 { margin: 0 0 8px; font-size: 26px; }
  p { margin: 0 0 28px; color: #94a3b8; }
  .grid { display: flex; flex-direction: column; gap: 28px; max-width: 1440px; }
  .card {
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 16px;
    padding: 20px;
  }
  .meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 14px;
  }
  h2 { margin: 0; font-size: 17px; }
  code {
    background: #0f172a;
    color: #38bdf8;
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 12.5px;
  }
  img {
    max-width: 100%;
    height: auto;
    display: block;
    border-radius: 8px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
  }
</style>
</head>
<body>
  <h1>Bộ ảnh Chrome Web Store — Tới Lượt (2 Promo + 2 Screenshot)</h1>
  <p>Sửa nội dung tại <code>store-assets/config.ts</code> rồi chạy <code>bun run store:assets</code> để cập nhật.</p>
  <div class="grid">${cards}</div>
</body>
</html>`;

  writeFileSync(join(ROOT, "store-assets", "preview.html"), html, "utf-8");
}

async function main(): Promise<void> {
  const start = performance.now();
  const filterIds = new Set(process.argv.slice(2));
  const chromeBin = findChromeBinary();

  mkdirSync(OUT_DIR, { recursive: true });

  const assets = {
    iconSvgDataUri: fileToDataUri(STORE_ASSETS_CONFIG.brand.iconSvgPath, "image/svg+xml"),
    popupDataUri: fileToDataUri(
      STORE_ASSETS_CONFIG.promoMarquee.popupScreenshotPath,
      "image/png"
    ),
    overviewDataUri: fileToDataUri(
      STORE_ASSETS_CONFIG.screenshots.overview.screenshotPath,
      "image/png"
    ),
    workBgDataUri: fileToDataUri(
      STORE_ASSETS_CONFIG.screenshots.workOtherTab.backgroundScreenshotPath,
      "image/png"
    ),
    earlyAlertDataUri: fileToDataUri(
      STORE_ASSETS_CONFIG.screenshots.workOtherTab.earlyAlertScreenshotPath,
      "image/png"
    ),
    readyAlertDataUri: fileToDataUri(
      STORE_ASSETS_CONFIG.screenshots.workOtherTab.readyAlertScreenshotPath,
      "image/png"
    ),
  };

  const allSpecs = buildAllRenderSpecs(STORE_ASSETS_CONFIG, assets);
  const specs =
    filterIds.size > 0 ? allSpecs.filter((s) => filterIds.has(s.id)) : allSpecs;

  if (specs.length === 0) {
    console.error(
      `❌ Không khớp asset nào. Các ID hợp lệ: ${allSpecs.map((s) => s.id).join(", ")}`
    );
    process.exit(1);
  }

  // Khi render toàn bộ, dọn các file PNG cũ không còn nằm trong danh sách xuất
  if (filterIds.size === 0) {
    const validFiles = new Set(allSpecs.map((s) => s.filename));
    for (const file of readdirSync(OUT_DIR)) {
      if (file.endsWith(".png") && !validFiles.has(file)) {
        rmSync(join(OUT_DIR, file), { force: true });
      }
    }
  }

  const workDir = mkdtempSync(join(tmpdir(), "toi-luot-store-assets-"));
  try {
    for (const spec of specs) {
      const outPath = renderSpecToPng(chromeBin, spec, workDir);
      console.log(`✅ ${spec.filename} (${spec.width}×${spec.height}) -> ${outPath}`);
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  writePreviewGallery(allSpecs);

  const elapsed = ((performance.now() - start) / 1000).toFixed(2);
  console.log(`\n🎉 Hoàn tất ${specs.length} ảnh trong ${elapsed}s -> store-assets/out/`);
}

await main();
