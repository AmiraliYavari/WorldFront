import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { Game } from '../shared/engine';
import map from '../shared/map.json';
import type { ServerMessage, Speed, WorldMap } from '../shared/types';
import { parse } from './protocol';

const PORT = Number(process.env.PORT ?? 8080);
const MAX_SESSIONS = 200;
const RESUME_MS = 5 * 60_000;
const dist = fileURLToPath(new URL('../dist', import.meta.url));
const mime: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

interface Session { token: string; game: Game; speed: Speed; socket: WebSocket | null; lostAt: number; }
const sessions = new Map<string, Session>();

const http = createServer(async (req, res) => {
  const path = normalize(join(dist, (req.url ?? '/').split('?')[0]!));
  const file = path.startsWith(dist + sep) && extname(path) ? path : join(dist, 'index.html');
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff' }).end(body);
  } catch { res.writeHead(404).end('Not found. Run "npm run build" first.'); }
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 2048 });
const send = (ws: WebSocket, m: ServerMessage) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
const push = (s: Session) => { if (s.socket) send(s.socket, { t: 'state', state: s.game.state, speed: s.speed }); };

wss.on('connection', (ws) => {
  let session: Session | null = null;
  let budget = 30; // token-bucket rate limit
  const refill = setInterval(() => { budget = Math.min(30, budget + 10); }, 1000);

  const attach = (s: Session) => {
    if (s.socket && s.socket !== ws) s.socket.close(4000, 'Opened elsewhere');
    s.socket = ws; s.lostAt = 0; session = s;
    send(ws, { t: 'joined', token: s.token, you: 0 });
    push(s);
  };

  ws.on('message', (data) => {
    if (--budget < 0) return ws.close(4008, 'Rate limit');
    const m = parse(data.toString());
    if (!m) return send(ws, { t: 'error', message: 'Invalid message' });
    if (m.t === 'create') {
      if (session) sessions.delete(session.token);
      if (sessions.size >= MAX_SESSIONS) return send(ws, { t: 'error', message: 'Server is full', fatal: true });
      const s: Session = { token: randomUUID(), game: new Game(map as unknown as WorldMap, m.name, m.bots), speed: 1, socket: null, lostAt: 0 };
      sessions.set(s.token, s);
      return attach(s);
    }
    if (m.t === 'resume') {
      const s = sessions.get(m.token);
      return s ? attach(s) : send(ws, { t: 'error', message: 'That game is no longer available', fatal: true });
    }
    if (!session || session.socket !== ws) return send(ws, { t: 'error', message: 'No active game', fatal: true });
    let error: string | null = null;
    if (m.t === 'spawn') error = session.game.spawn(m.territory);
    else if (m.t === 'speed') session.speed = m.speed;
    else error = session.speed === 0 ? 'Unpause to give orders' : session.game.command(0, m.command);
    if (error) send(ws, { t: 'error', message: error });
    push(session);
  });

  ws.on('close', () => {
    clearInterval(refill);
    if (session?.socket === ws) { session.socket = null; session.lostAt = Date.now(); }
  });
  ws.on('error', () => ws.close());
});

// Speed = simulation ticks per second. Games with a disconnected player are paused.
let frame = 0;
setInterval(() => {
  frame++;
  for (const s of sessions.values()) {
    if (!s.socket) { if (Date.now() - s.lostAt > RESUME_MS) sessions.delete(s.token); continue; }
    if (!s.speed || frame % (4 / s.speed) || s.game.state.phase !== 'running') continue;
    s.game.step();
    push(s);
  }
}, 250);

http.listen(PORT, () => console.log(`WorldFront server on http://localhost:${PORT}`));
