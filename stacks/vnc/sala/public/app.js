import RFB from "./novnc/core/rfb.js";

const wsBase = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;
const screenEl = document.getElementById("screen");
const overlay = document.getElementById("overlay");
const statusEl = document.getElementById("status");
const ctx = overlay.getContext("2d");

let me = null;
let users = [];
let presence = null;
let rfb = null;

function setStatus(text) {
  if (text) {
    statusEl.textContent = text;
    statusEl.hidden = false;
  } else {
    statusEl.hidden = true;
  }
}

function resizeOverlay() {
  const rect = overlay.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  overlay.width = Math.round(rect.width * dpr);
  overlay.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

function draw() {
  const w = overlay.clientWidth;
  const h = overlay.clientHeight;
  ctx.clearRect(0, 0, w, h);
  for (const u of users) {
    if (me && u.id === me.id) continue;
    const x = u.x * w;
    const y = u.y * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 11, y + 4);
    ctx.lineTo(x + 4, y + 11);
    ctx.closePath();
    ctx.fillStyle = u.color;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.55)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = "600 11px ui-sans-serif, system-ui, sans-serif";
    const pad = 5;
    const tw = ctx.measureText(u.name).width;
    ctx.fillStyle = u.color;
    ctx.beginPath();
    ctx.roundRect(x + 14, y + 8, tw + pad * 2, 18, 5);
    ctx.fill();
    ctx.fillStyle = "#0b0c0e";
    ctx.fillText(u.name, x + 14 + pad, y + 8 + 13);
  }
}

function startRfb() {
  if (rfb) return;
  try {
    rfb = new RFB(screenEl, `${wsBase}/vnc`, { credentials: { password: "" } });
    rfb.scaleViewport = true;
    rfb.resizeSession = false;
    rfb.clipViewport = false;
    rfb.background = "#000";
    rfb.addEventListener("connect", () => setStatus(""));
    rfb.addEventListener("disconnect", (ev) => {
      if (!ev.detail.clean) setStatus("a tela caiu — recarregue");
    });
  } catch (err) {
    setStatus(`falha: ${err.message}`);
    rfb = null;
  }
}

function stopRfb() {
  if (!rfb) return;
  try {
    rfb.disconnect();
  } catch {}
  rfb = null;
}

function connectPresence() {
  presence = new WebSocket(`${wsBase}/presence`);

  presence.addEventListener("open", () => {
    presence.send(JSON.stringify({ type: "hello", name: localStorage.getItem("sala.name") || "" }));
    startRfb();
  });

  presence.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === "welcome") {
      me = msg;
      if (!localStorage.getItem("sala.name")) localStorage.setItem("sala.name", msg.name);
    } else if (msg.type === "state") {
      users = msg.users;
      draw();
    }
  });

  presence.addEventListener("close", () => {
    stopRfb();
    setStatus("reconectando…");
    setTimeout(connectPresence, 3000);
  });
}

setInterval(() => {
  if (presence && presence.readyState === 1) presence.send(JSON.stringify({ type: "ping" }));
}, 25_000);

let lastSent = 0;
screenEl.addEventListener("mousemove", (ev) => {
  const now = performance.now();
  if (now - lastSent < 40) return;
  lastSent = now;
  if (!presence || presence.readyState !== 1) return;
  const rect = screenEl.getBoundingClientRect();
  presence.send(
    JSON.stringify({
      type: "cursor",
      x: (ev.clientX - rect.left) / rect.width,
      y: (ev.clientY - rect.top) / rect.height,
    }),
  );
});

document.getElementById("stage").addEventListener("dblclick", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.getElementById("stage").requestFullscreen();
});

window.addEventListener("resize", resizeOverlay);
resizeOverlay();
connectPresence();
