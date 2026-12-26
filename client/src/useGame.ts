import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, GameState, Msg, ServerMessage, Speed } from '../../shared/types';

const KEY = 'worldfront.token';
const store = {
  get: () => { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set: (v: string | null) => { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch { /* storage blocked */ } },
};

/** WebSocket session with automatic reconnect. The server owns all game state. */
export function useGame() {
  const socket = useRef<WebSocket | null>(null);
  const queued = useRef<ClientMessage | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [speed, setSpeed] = useState<Speed>(1);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState<(Msg & { at: number }) | null>(null);
  const [canResume, setCanResume] = useState(() => !!store.get());
  const active = useRef(false);

  useEffect(() => {
    let closed = false, timer = 0;
    const connect = () => {
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      socket.current = ws;
      ws.onopen = () => {
        setOnline(true);
        const token = store.get();
        if (queued.current) { ws.send(JSON.stringify(queued.current)); queued.current = null; }
        else if (active.current && token) ws.send(JSON.stringify({ t: 'resume', token }));
      };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data) as ServerMessage;
        if (m.t === 'joined') { store.set(m.token); setCanResume(true); active.current = true; }
        else if (m.t === 'state') { setState(m.state); setSpeed(m.speed); }
        else {
          setError({ key: m.key, args: m.args, at: Date.now() });
          if (m.fatal) { store.set(null); active.current = false; setCanResume(false); setState(null); }
        }
      };
      ws.onclose = (e) => {
        setOnline(false);
        if (!closed && e.code !== 4000) timer = window.setTimeout(connect, 1500);
      };
    };
    connect();
    return () => { closed = true; clearTimeout(timer); socket.current?.close(); };
  }, []);

  const send = useCallback((m: ClientMessage) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(m));
    else if (m.t === 'create') queued.current = m;
  }, []);
  const resume = useCallback(() => { const token = store.get(); if (token) { active.current = true; send({ t: 'resume', token }); } }, [send]);
  const leave = useCallback(() => { active.current = false; send({ t: 'speed', speed: 0 }); setState(null); }, [send]);

  return { state, speed, online, error, canResume, send, resume, leave };
}
