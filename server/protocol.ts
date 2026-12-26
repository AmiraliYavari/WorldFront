import type { ClientMessage, Command } from '../shared/types';

const int = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

function command(c: any): Command | null {
  if (!c || typeof c !== 'object') return null;
  if (c.type === 'send' && int(c.from) && int(c.to) && int(c.troops)) return { type: 'send', from: c.from, to: c.to, troops: c.troops };
  if (c.type === 'recruit' && int(c.territory) && int(c.troops)) return { type: 'recruit', territory: c.territory, troops: c.troops };
  if (c.type === 'upgrade' && int(c.territory) && ['farm', 'factory', 'fort'].includes(c.upgrade)) return { type: 'upgrade', territory: c.territory, upgrade: c.upgrade };
  if (c.type === 'tax' && ['low', 'normal', 'high'].includes(c.rate)) return { type: 'tax', rate: c.rate };
  return null;
}

/** Strict parser: anything unexpected is rejected and extra fields are dropped. */
export function parse(raw: string): ClientMessage | null {
  let m: any;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  if (m.t === 'create' && typeof m.name === 'string' && int(m.bots)) {
    const name = m.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 24) || 'Commander';
    return { t: 'create', name, bots: Math.min(11, Math.max(1, m.bots)) };
  }
  if (m.t === 'resume' && typeof m.token === 'string' && m.token.length <= 64) return { t: 'resume', token: m.token };
  if (m.t === 'spawn' && int(m.territory)) return { t: 'spawn', territory: m.territory };
  if (m.t === 'speed' && [0, 1, 2, 4].includes(m.speed)) return { t: 'speed', speed: m.speed };
  if (m.t === 'command') { const c = command(m.command); return c && { t: 'command', command: c }; }
  return null;
}
