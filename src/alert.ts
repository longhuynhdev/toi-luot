import type { ExtensionMessage } from "./types";

const params = new URLSearchParams(window.location.search);
const kind = params.get("kind") || "ready";
const title = params.get("title") || "Tới Lượt";
const message = params.get("message") || "";
const tabIdRaw = params.get("tabId");
const actionLabel = params.get("actionLabel");

const cardEl = document.getElementById("alert-card") as HTMLElement;
const titleEl = document.getElementById("alert-title") as HTMLElement;
const messageEl = document.getElementById("alert-message") as HTMLElement;
const primaryBtn = document.getElementById("btn-primary") as HTMLButtonElement;
const closeBtn = document.getElementById("btn-close") as HTMLButtonElement;

cardEl.classList.remove("kind-ready", "kind-early", "kind-test");
if (kind === "early") {
  cardEl.classList.add("kind-early");
} else if (kind === "test") {
  cardEl.classList.add("kind-test");
} else {
  cardEl.classList.add("kind-ready");
}

document.title = "Tới Lượt";
titleEl.textContent = title;
messageEl.textContent = message;

const tabId = tabIdRaw ? Number.parseInt(tabIdRaw, 10) : NaN;
const hasTargetTab = Number.isFinite(tabId);

if (actionLabel) {
  primaryBtn.textContent = actionLabel;
} else if (!hasTargetTab) {
  primaryBtn.textContent = "Đã hiểu";
}

if (!hasTargetTab) {
  closeBtn.style.display = "none";
}

primaryBtn.addEventListener("click", () => {
  if (hasTargetTab) {
    const msg: ExtensionMessage = { type: "FOCUS_TAB", tabId };
    chrome.runtime.sendMessage(msg, () => {
      window.close();
    });
    return;
  }
  window.close();
});

closeBtn.addEventListener("click", () => {
  window.close();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    window.close();
  }
});
