/**
 * Trang giả lập phòng chờ Bình dân học vụ số tại http://localhost:8787
 * Giúp bạn test toàn bộ tính năng của Extension (Tab Title, ETA, Báo sớm, Hết hàng chờ) chỉ trong 30 giây!
 */
const PORT = 8787;

const HTML = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Phổ cập kỹ năng số cho sinh viên | Bình dân học vụ số</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        background: #f4f6f9;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: #1e293b;
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .dev-toolbar {
        width: 100%;
        background: #0f172a;
        color: #f8fafc;
        padding: 12px 20px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 10px;
        font-size: 13px;
      }
      .dev-toolbar strong { color: #38bdf8; }
      .dev-toolbar button {
        border: none;
        border-radius: 6px;
        padding: 7px 12px;
        font-weight: 600;
        font-size: 12.5px;
        cursor: pointer;
        background: #334155;
        color: #ffffff;
      }
      .dev-toolbar button:hover { background: #475569; }
      .dev-toolbar button.primary { background: #0284c7; }
      .dev-toolbar button.warn { background: #d97706; }
      .dev-toolbar button.success { background: #16a34a; }

      .card {
        margin-top: 72px;
        width: min(640px, 92vw);
        background: #ffffff;
        border-radius: 16px;
        border-top: 6px solid #be123c;
        padding: 40px 44px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
      }
      .card h1 {
        margin: 0 0 16px;
        font-size: 28px;
        color: #1e293b;
      }
      .desc {
        font-size: 17px;
        line-height: 1.55;
        color: #334155;
        margin: 0 0 24px;
      }
      .queue-box {
        background: #fdf2f4;
        border-radius: 12px;
        padding: 20px 24px;
        font-size: 21px;
        font-weight: 700;
        color: #1e293b;
        margin-bottom: 24px;
      }
      .note {
        font-size: 14.5px;
        color: #64748b;
        margin: 0;
      }
      .course-view {
        border-top-color: #16a34a;
      }
      .course-badge {
        display: inline-block;
        background: #dcfce7;
        color: #15803d;
        padding: 6px 12px;
        border-radius: 999px;
        font-weight: 700;
        font-size: 13px;
        margin-bottom: 14px;
      }
    </style>
  </head>
  <body>
    <div class="dev-toolbar">
      <strong>🧪 Thanh điều khiển Giả lập Phòng chờ:</strong>
      <button id="btn-step" class="primary">-800 lượt ngay</button>
      <button id="btn-near" class="warn">Nhảy tới #140 (Test Báo sớm)</button>
      <button id="btn-enter" class="success">Vào khóa học ngay (Test Hết hàng đợi)</button>
      <button id="btn-reset">Reset về #39.197</button>
    </div>

    <div id="app"></div>

    <script>
      let position = 39197;
      let enteredCourse = false;

      function formatVi(n) {
        return n.toLocaleString("vi-VN");
      }

      function render() {
        const app = document.getElementById("app");
        if (enteredCourse) {
          app.innerHTML = \`
            <div class="card course-view">
              <span class="course-badge">✓ ĐÃ VÀO LỚP HỌC</span>
              <h1>MOET01: Phổ cập kỹ năng số cho sinh viên</h1>
              <p class="desc">Chúc mừng! Bạn đã vượt qua phòng chờ và vào trang nội dung bài giảng Open edX. Lúc này Extension sẽ nổ chuông báo và tự động nhả chế độ chống Sleep máy tính.</p>
              <p class="note">Bấm "Reset về #39.197" trên thanh công cụ phía trên nếu muốn thử lại.</p>
            </div>
          \`;
          return;
        }

        app.innerHTML = \`
          <div class="card">
            <h1>Hệ thống đang đông người học</h1>
            <p class="desc">Bạn đang trong phòng chờ. Khi đến lượt, trang sẽ tự mở, bạn không cần tải lại.</p>
            <div class="queue-box">Bạn đang ở vị trí thứ \${formatVi(position)} trong hàng chờ</div>
            <p class="note">Hãy giữ trang này mở. Bài làm và tiến độ đã lưu của bạn không bị ảnh hưởng.</p>
          </div>
        \`;
      }

      // Tự động nhích hàng chờ mỗi 3 giây (mỗi lần giảm 180-260 lượt) để bạn thấy ETA nhảy trực tiếp
      setInterval(() => {
        if (enteredCourse) return;
        const drop = 180 + Math.floor(Math.random() * 80);
        position = Math.max(0, position - drop);
        if (position === 0) {
          enteredCourse = true;
        }
        render();
      }, 3000);

      document.getElementById("btn-step").addEventListener("click", () => {
        enteredCourse = false;
        position = Math.max(1, position - 800);
        render();
      });

      document.getElementById("btn-near").addEventListener("click", () => {
        enteredCourse = false;
        position = 140;
        render();
      });

      document.getElementById("btn-enter").addEventListener("click", () => {
        enteredCourse = true;
        position = 0;
        render();
      });

      document.getElementById("btn-reset").addEventListener("click", () => {
        enteredCourse = false;
        position = 39197;
        render();
      });

      render();
    </script>
  </body>
</html>`;

Bun.serve({
  port: PORT,
  fetch() {
    return new Response(HTML, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  },
});

console.log(`🚀 Trang giả lập phòng chờ đang chạy tại: http://localhost:${PORT}/courses/course-v1:MOET+MOET01+2025-1/about`);
console.log("   (Nhấn Ctrl+C để tắt server giả lập)");
