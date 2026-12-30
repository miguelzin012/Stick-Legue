// Servidor multiplayer simples. O modo offline não depende deste arquivo.
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const PORT = process.env.PORT || 3000;
// Serve a interface e os arquivos do jogo pelo mesmo endereço do Socket.io.
app.use(express.static(__dirname));
const FIELD_X = 17, FIELD_Z = 25;
const rooms = new Map();

function makeRoom(id) {
  return {
    id, players: new Map(),
    ball: { x: 0, y: 1.1, z: 0, vx: 0, vy: 0, vz: 0 },
    score: [0, 0], time: 180, last: Date.now(), running: true
  };
}
function roomState(room) {
  return {
    room: room.id, score: room.score, time: room.time,
    ball: room.ball,
    players: [...room.players.values()].map(p => ({
      id: p.id, x: p.x, z: p.z, yaw: p.yaw, team: p.team,
      boost: p.boost, name: p.name
    }))
  };
}
function resetBall(room) {
  Object.assign(room.ball, { x: 0, y: 1.1, z: 0, vx: 0, vy: 0, vz: 0 });
}
function stepRoom(room, dt) {
  if (!room.running) return;
  room.time = Math.max(0, room.time - dt);
  const b = room.ball;
  b.vy -= 18 * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  b.vx *= Math.pow(0.985, dt * 60);
  b.vz *= Math.pow(0.985, dt * 60);
  if (b.y < 0.85) { b.y = 0.85; b.vy = Math.abs(b.vy) * 0.68; b.vx *= 0.985; b.vz *= 0.985; }
  if (Math.abs(b.x) > FIELD_X - 0.7) { b.x = Math.sign(b.x) * (FIELD_X - 0.7); b.vx *= -0.82; }
  if (Math.abs(b.z) > FIELD_Z - 0.7 && Math.abs(b.x) > 4.2) {
    b.z = Math.sign(b.z) * (FIELD_Z - 0.7); b.vz *= -0.82;
  }
  // Colisão jogador-bola e impulso na direção para a qual o jogador está virado.
  for (const p of room.players.values()) {
    const dx = b.x - p.x, dz = b.z - p.z, dist = Math.hypot(dx, dz);
    if (dist < 1.65 && b.y < 3.1) {
      const a = p.yaw;
      const fx = Math.sin(a), fz = Math.cos(a);
      b.vx += fx * 10 + dx * 2;
      b.vz += fz * 10 + dz * 2;
      b.vy = Math.max(b.vy, 3.4);
    }
  }
  // Gols nas extremidades de Z.
  if (Math.abs(b.z) > FIELD_Z - 1.2 && Math.abs(b.x) < 4.2 && b.y < 4.2) {
    if (b.z < 0) room.score[1]++; else room.score[0]++;
    resetBall(room);
  }
  if (room.time <= 0) room.running = false;
}
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    const dt = Math.min(0.05, (now - room.last) / 1000);
    room.last = now;
    stepRoom(room, dt);
    io.to(room.id).emit("state", roomState(room));
  }
}, 1000 / 30);

io.on("connection", socket => {
  socket.on("joinRoom", ({ room: roomId, name }) => {
    roomId = String(roomId || "ARENA").trim().slice(0, 24) || "ARENA";
    let room = rooms.get(roomId);
    if (!room) { room = makeRoom(roomId); rooms.set(roomId, room); }
    if (room.players.size >= 8) return socket.emit("roomError", "Sala cheia (máximo 8 jogadores).");
    const team = room.players.size % 2;
    const p = {
      id: socket.id, name: String(name || "Jogador").slice(0, 16),
      x: team === 0 ? -5 : 5, z: team === 0 ? 13 : -13,
      yaw: team === 0 ? Math.PI : 0, team, boost: 100
    };
    room.players.set(socket.id, p);
    socket.join(roomId);
    socket.data.room = roomId;
    socket.emit("joined", { id: socket.id, room: roomId, team });
    io.to(roomId).emit("state", roomState(room));
  });
  socket.on("input", data => {
    const room = rooms.get(socket.data.room);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (!p) return;
    const dt = 1 / 30;
    const forward = Math.max(-1, Math.min(1, Number(data.forward) || 0));
    const turn = Math.max(-1, Math.min(1, Number(data.turn) || 0));
    p.yaw += turn * 2.5 * dt;
    const speed = data.boost && p.boost > 0 ? 13 : 8;
    if (data.boost && p.boost > 0) p.boost = Math.max(0, p.boost - 30 * dt);
    else p.boost = Math.min(100, p.boost + 18 * dt);
    p.x += Math.sin(p.yaw) * forward * speed * dt;
    p.z += Math.cos(p.yaw) * forward * speed * dt;
    p.x = Math.max(-15.5, Math.min(15.5, p.x));
    p.z = Math.max(-23.5, Math.min(23.5, p.z));
    if (data.dash) {
      p.x += Math.sin(p.yaw) * 1.8;
      p.z += Math.cos(p.yaw) * 1.8;
    }
  });
  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.room);
    if (!room) return;
    room.players.delete(socket.id);
    io.to(room.id).emit("state", roomState(room));
    if (!room.players.size) rooms.delete(room.id);
  });
});

app.get("/health", (_req, res) => res.json({ ok: true, service: "Stick League 3D" }));
server.listen(PORT, () => console.log(`Stick League 3D rodando em http://localhost:${PORT}`));
