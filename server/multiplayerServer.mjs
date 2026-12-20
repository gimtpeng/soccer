import http from 'node:http';
import { attachMultiplayerWebSocketServer } from './multiplayerCore.mjs';

/**
 * Standalone Online Multiplayer WebSocket Server (for production / preview builds).
 * In dev mode (`npm run dev`), Vite automatically embeds `attachMultiplayerWebSocketServer` on port 5173!
 */
const PORT = Number(process.env.PORT || process.env.MP_PORT || 5174);
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true, service: 'webkick-3d-multiplayer', ...mp.getStats() }));
});

const mp = attachMultiplayerWebSocketServer(server, '/ws-multiplayer');

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[WebKick 3D Multiplayer] WebSocket server listening on ws://0.0.0.0:${PORT}/ws-multiplayer`);
});

