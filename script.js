// === Khởi tạo Canvas & DOM ===
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMessage = document.getElementById("overlayMessage");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const restartBtn = document.getElementById("restartBtn");

// === Trạng thái Game ===
const GAME_STATE = {
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
  GAME_OVER: "gameover",
};

let state = GAME_STATE.MENU;
let score = 0;
let lastTime = 0;

// === Đối tượng người chơi mẫu ===
const player = {
  x: canvas.width / 2 - 20,
  y: canvas.height / 2 - 20,
  width: 40,
  height: 40,
  speed: 280, // pixel / giây
  color: "#38bdf8",
};

// === Quản lý phím bấm ===
const keys = new Set();

window.addEventListener("keydown", (e) => {
  keys.add(e.key.toLowerCase());

  if (e.key.toLowerCase() === "p" && (state === GAME_STATE.PLAYING || state === GAME_STATE.PAUSED)) {
    togglePause();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

// === Điều khiển UI ===
function showOverlay(title, message, buttonText) {
  overlayTitle.textContent = title;
  overlayMessage.textContent = message;
  startBtn.textContent = buttonText;
  overlay.classList.remove("hidden");
}

function hideOverlay() {
  overlay.classList.add("hidden");
}

function resetGame() {
  score = 0;
  scoreEl.textContent = score;
  player.x = canvas.width / 2 - player.width / 2;
  player.y = canvas.height / 2 - player.height / 2;
}

function startGame() {
  if (state === GAME_STATE.MENU || state === GAME_STATE.GAME_OVER) {
    resetGame();
  }
  state = GAME_STATE.PLAYING;
  pauseBtn.textContent = "Tạm dừng";
  hideOverlay();
  lastTime = performance.now();
}

function togglePause() {
  if (state === GAME_STATE.PLAYING) {
    state = GAME_STATE.PAUSED;
    pauseBtn.textContent = "Tiếp tục";
    showOverlay("Tạm dừng", "Nhấn Tiếp tục hoặc phím P để chơi tiếp", "Tiếp tục");
  } else if (state === GAME_STATE.PAUSED) {
    startGame();
  }
}

startBtn.addEventListener("click", startGame);
pauseBtn.addEventListener("click", togglePause);
restartBtn.addEventListener("click", () => {
  resetGame();
  state = GAME_STATE.PLAYING;
  pauseBtn.textContent = "Tạm dừng";
  hideOverlay();
  lastTime = performance.now();
});

// === Cập nhật logic (Update) ===
function update(dt) {
  if (state !== GAME_STATE.PLAYING) return;

  let dx = 0;
  let dy = 0;

  if (keys.has("arrowleft") || keys.has("a")) dx -= 1;
  if (keys.has("arrowright") || keys.has("d")) dx += 1;
  if (keys.has("arrowup") || keys.has("w")) dy -= 1;
  if (keys.has("arrowdown") || keys.has("s")) dy += 1;

  // Chuẩn hóa vector khi đi chéo
  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  player.x += dx * player.speed * dt;
  player.y += dy * player.speed * dt;

  // Giới hạn trong khung canvas
  player.x = Math.max(0, Math.min(canvas.width - player.width, player.x));
  player.y = Math.max(0, Math.min(canvas.height - player.height, player.y));
}

// === Vẽ khung hình (Render) ===
function render() {
  // Xóa nền
  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Vẽ lưới nền nhẹ
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1;
  const gridSize = 40;
  for (let x = 0; x <= canvas.width; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Vẽ người chơi
  ctx.fillStyle = player.color;
  ctx.fillRect(player.x, player.y, player.width, player.height);
}

// === Vòng lặp chính (Game Loop) ===
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

// Khởi chạy vòng lặp
requestAnimationFrame((ts) => {
  lastTime = ts;
  gameLoop(ts);
});
