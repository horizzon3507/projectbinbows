import http from "node:http";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import { WebSocketServer } from "ws";

const PORT = 3000;
const ROOT = path.join(process.cwd(), "public");
const VNC_HOST = process.env.VNC_HOST || "windows7";
const VNC_PORT = Number(process.env.VNC_PORT || 5900);
const KEEPALIVE_MS = 30_000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end("not found");
    const vendor = p.startsWith("/novnc/");
    res.writeHead(200, {
      "content-type": MIME[path.extname(file)] || "application/octet-stream",
      "cache-control": vendor ? "public, max-age=86400" : "no-store",
    });
    res.end(data);
  });
});

const COLORS = ["#f97316", "#22d3ee", "#a3e635", "#f472b6", "#facc15", "#818cf8", "#2dd4bf"];
const clients = new Map();
let nextId = 1;

const presenceWss = new WebSocketServer({ noServer: true });
const vncWss = new WebSocketServer({ noServer: true });

function broadcast() {
  const msg = JSON.stringify({
    type: "state",
    users: [...clients.values()].map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      x: c.x,
      y: c.y,
    })),
  });
  for (const c of clients.values()) if (c.ws.readyState === 1) c.ws.send(msg);
}

server.on("upgrade", (req, socket, head) => {
  const { pathname } = new URL(req.url, "http://x");
  if (pathname === "/presence") {
    presenceWss.handleUpgrade(req, socket, head, (ws) => presenceWss.emit("connection", ws, req));
  } else if (pathname === "/vnc") {
    vncWss.handleUpgrade(req, socket, head, (ws) => vncWss.emit("connection", ws, req));
  } else {
    socket.destroy();
  }
});

presenceWss.on("connection", (ws) => {
  const id = nextId++;
  const color = COLORS[(id - 1) % COLORS.length];
  const client = { id, ws, name: `user${id}`, color, x: 0.5, y: 0.5 };
  clients.set(id, client);

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === "hello" && typeof msg.name === "string") {
      client.name = msg.name.slice(0, 24) || client.name;
      broadcast();
    } else if (msg.type === "cursor") {
      client.x = Math.min(1, Math.max(0, Number(msg.x) || 0));
      client.y = Math.min(1, Math.max(0, Number(msg.y) || 0));
      broadcast();
    } else if (msg.type === "ping") {
      ws.send(JSON.stringify({ type: "pong" }));
    }
  });

  ws.on("close", () => {
    clients.delete(id);
    broadcast();
  });

  ws.send(JSON.stringify({ type: "welcome", id, color, name: client.name }));
  broadcast();
});

vncWss.on("connection", (ws) => {
  const tcp = net.connect(VNC_PORT, VNC_HOST);
  let keepalive = null;

  tcp.on("connect", () => {
    keepalive = setTimeout(() => {
      setInterval(() => {
        if (ws.readyState === 1) ws.send(Buffer.from([0x00, 0x00, 0x00, 0x00]));
      }, KEEPALIVE_MS);
    }, 10_000);
  });

  ws.on("message", (data, isBinary) => {
    if (tcp.destroyed) return;
    tcp.write(isBinary ? data : Buffer.from(data.toString(), "base64"));
  });

  tcp.on("data", (buf) => {
    if (ws.readyState === 1) ws.send(buf);
  });

  const shutdown = () => {
    clearTimeout(keepalive);
    if (!tcp.destroyed) tcp.destroy();
    if (ws.readyState === 1) ws.close();
  };

  tcp.on("close", shutdown);
  tcp.on("error", shutdown);
  ws.on("close", shutdown);
  ws.on("error", shutdown);
});

server.listen(PORT, "0.0.0.0", () => console.log(`sala on ${PORT}, vnc → ${VNC_HOST}:${VNC_PORT}`));
