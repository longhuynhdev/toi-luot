import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const ROOT = import.meta.dir ? join(import.meta.dir, "..") : process.cwd();
const SRC_DIR = join(ROOT, "src");
const PUBLIC_DIR = join(ROOT, "public");
const DIST_DIR = join(ROOT, "dist");

const args = new Set(process.argv.slice(2));
const isDev = args.has("--dev");
const isWatch = args.has("--watch");

/** Tạo bảng CRC32 chuẩn để đóng gói file ảnh PNG hợp lệ không cần thư viện ngoài */
const crcTable = (() => {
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
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBuf, Buffer.from(data)]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lenBuf, crcInput, crcBuf]);
}

/** Vẽ icon chuông xanh dương bo góc (RGBA PNG) cho kích thước 16, 48, 128 */
function generateBellIconPng(size: number): Buffer {
  const raw = Buffer.alloc(size * (1 + size * 4));

  for (let y = 0; y < size; y++) {
    const rowOffset = y * (1 + size * 4);
    raw[rowOffset] = 0; // PNG filter type 0 (None)

    for (let x = 0; x < size; x++) {
      const px = rowOffset + 1 + x * 4;
      const nx = (x + 0.5) / size; // 0..1
      const ny = (y + 0.5) / size; // 0..1

      // Bo góc nền hình vuông (squircle)
      const margin = 0.06;
      const radius = 0.22;
      const qx = Math.max(0, Math.abs(nx - 0.5) - (0.5 - margin - radius));
      const qy = Math.max(0, Math.abs(ny - 0.5) - (0.5 - margin - radius));
      const distCorner = Math.hypot(qx, qy);

      if (distCorner > radius) {
        // Trong suốt ngoài góc bo
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      // Màu nền xanh biển đậm chuyển sắc nhẹ
      let r = Math.round(2 + 12 * (1 - ny));
      let g = Math.round(115 + 45 * (1 - ny));
      let b = Math.round(185 + 45 * (1 - ny));

      // Vẽ hình chiếc chuông trắng ở giữa
      const dx = nx - 0.5;
      const inDome = ny >= 0.24 && ny <= 0.58 && Math.hypot(dx, (ny - 0.44) * 0.9) <= 0.2;
      const inSkirt = ny >= 0.44 && ny <= 0.66 && Math.abs(dx) <= 0.14 + (ny - 0.44) * 0.55;
      const inRim = ny >= 0.64 && ny <= 0.71 && Math.abs(dx) <= 0.28;
      const inClapper = Math.hypot(dx, ny - 0.76) <= 0.065;
      const inTopKnob = Math.hypot(dx, ny - 0.22) <= 0.045;

      // Chấm cam thông báo góc trên phải
      const inAlertDot = Math.hypot(nx - 0.73, ny - 0.27) <= 0.11;

      if (inAlertDot) {
        r = 251;
        g = 146;
        b = 60;
      } else if (inDome || inSkirt || inRim || inClapper || inTopKnob) {
        r = 255;
        g = 255;
        b = 255;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = deflateSync(raw);

  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function ensureIcons(iconsDir: string): void {
  mkdirSync(iconsDir, { recursive: true });
  for (const size of [16, 48, 128]) {
    const iconPath = join(iconsDir, `icon${size}.png`);
    if (!existsSync(iconPath)) {
      writeFileSync(iconPath, generateBellIconPng(size));
    }
  }
}

async function buildOnce(): Promise<void> {
  const start = performance.now();

  mkdirSync(DIST_DIR, { recursive: true });
  ensureIcons(join(PUBLIC_DIR, "icons"));

  // 1. Biên dịch từng file TypeScript thành file JS độc lập (IIFE an toàn cho mọi môi trường Chrome Extension)
  const entrypoints = ["content.ts", "background.ts", "popup.ts", "offscreen.ts", "alert.ts"];
  for (const file of entrypoints) {
    const result = await Bun.build({
      entrypoints: [join(SRC_DIR, file)],
      outdir: DIST_DIR,
      target: "browser",
      format: "iife",
      sourcemap: isDev ? "inline" : "none",
      minify: !isDev,
    });

    if (!result.success) {
      console.error(`❌ Lỗi khi build ${file}:`, result.logs);
      process.exitCode = 1;
      return;
    }
  }

  // 2. Copy các file tĩnh (HTML, CSS, Icons) sang dist/
  for (const asset of ["popup.html", "popup.css", "offscreen.html", "alert.html", "alert.css"]) {
    copyFileSync(join(PUBLIC_DIR, asset), join(DIST_DIR, asset));
  }

  const distIconsDir = join(DIST_DIR, "icons");
  mkdirSync(distIconsDir, { recursive: true });
  for (const size of [16, 48, 128]) {
    copyFileSync(
      join(PUBLIC_DIR, "icons", `icon${size}.png`),
      join(distIconsDir, `icon${size}.png`)
    );
  }

  // 3. Sinh dist/manifest.json (Chế độ --dev cho phép chạy thử trên trang giả lập http://localhost:8787/*)
  const manifest = JSON.parse(
    readFileSync(join(PUBLIC_DIR, "manifest.json"), "utf-8")
  );

  if (isDev) {
    manifest.short_name = "Tới Lượt [DEV]";
    manifest.content_scripts[0].matches.push("http://localhost:8787/*");
  }

  writeFileSync(
    join(DIST_DIR, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n"
  );

  const elapsed = (performance.now() - start).toFixed(0);
  console.log(
    `✅ Build thành công (${isDev ? "DEV" : "PRODUCTION"}) -> dist/ trong ${elapsed}ms`
  );
}

// Xóa sạch dist cũ trước lần build đầu
rmSync(DIST_DIR, { recursive: true, force: true });
await buildOnce();

if (isWatch) {
  console.log("👀 Đang theo dõi thay đổi trong src/ và public/ ...");
  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void buildOnce();
    }, 120);
  };
  watch(SRC_DIR, { recursive: true }, trigger);
  watch(PUBLIC_DIR, { recursive: true }, trigger);
}
