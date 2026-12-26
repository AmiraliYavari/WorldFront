import { Application, Container, Graphics, Text } from 'pixi.js';
import type { GameState, Terrain } from '../../shared/types';
import { world } from './map';

export type Overlay = 'political' | 'military' | 'terrain';
const NEUTRAL = 0x2b2f34;
const TERRAIN: Record<Terrain, number> = { plains: 0x566246, forest: 0x2f4a38, desert: 0x8a7449, mountain: 0x66605c };
const mix = (a: number, b: number, k: number) => [16, 8, 0].reduce((out, s) =>
  out | (Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s), 0);

function inside(ring: number[], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i]!, yi = ring[i + 1]!, xj = ring[j]!, yj = ring[j + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
export const territoryAt = (x: number, y: number) =>
  world.territories.find((t) => t.rings.some((r) => inside(r, x, y)))?.id ?? null;

/** PixiJS world map. Territories are redrawn only when their appearance changes. */
export class MapView {
  onPick: (id: number, secondary: boolean) => void = () => {};
  private app = new Application();
  private camera = new Container();
  private shapes: Graphics[] = [];
  private keys: string[] = [];
  private frontiers = new Graphics();
  private marks = new Graphics();
  private armies = new Graphics();
  private labels: Text[] = [];
  private state: GameState | null = null;
  private selected: number | null = null;
  private overlay: Overlay = 'political';
  private tickAt = 0;
  private format: (n: number) => string = String;
  private font = 'sans-serif';
  private tickMs = 1000;
  private ready = false;
  private dead = false;
  private cleanup: (() => void)[] = [];

  constructor(private host: HTMLElement, private ambient = false) { void this.init(); }

  private async init() {
    await this.app.init({ resizeTo: this.host, background: 0x0a0c0f, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio, 2) });
    if (this.dead) return this.app.destroy(true);
    this.host.appendChild(this.app.canvas);
    this.app.stage.addChild(this.camera);
    const grid = new Graphics();
    for (let x = 0; x <= world.width; x += world.width / 24) grid.moveTo(x, 0).lineTo(x, world.height);
    for (let y = 0; y <= world.height; y += world.height / 10) grid.moveTo(0, y).lineTo(world.width, y);
    grid.stroke({ color: 0xffffff, alpha: 0.04, width: 1, pixelLine: true });
    this.camera.addChild(grid);
    const lanes = new Graphics();
    for (const t of world.territories) for (const o of t.sea) {
      const c = world.territories[o]!.center;
      if (o > t.id && Math.abs(c[0] - t.center[0]) < world.width / 2) lanes.moveTo(...t.center).lineTo(...c);
    }
    lanes.stroke({ color: 0x6f8799, alpha: 0.13, width: 1, pixelLine: true });
    this.camera.addChild(lanes);
    for (const t of world.territories) { const g = new Graphics(); this.shapes[t.id] = g; this.camera.addChild(g); }
    this.camera.addChild(this.frontiers, this.marks, this.armies);
    if (!this.ambient) for (const t of world.territories) {
      const label = new Text({ text: '', style: { fontFamily: 'system-ui, sans-serif', fontSize: 14, fontWeight: '700', fill: 0xf2f3f5, stroke: { color: 0x07080a, width: 2.5 } } });
      label.anchor.set(0.5); label.position.set(...t.center); label.visible = false;
      this.labels[t.id] = label; this.camera.addChild(label);
    }
    this.ready = true;
    this.fit();
    if (!this.ambient) this.controls();
    this.app.renderer.on('resize', () => this.clamp());
    this.redraw();
    this.app.ticker.add(() => this.animate());
  }

  private get minScale() {
    const { width, height } = this.app.screen;
    return this.ambient ? Math.max(width / world.width, height / world.height) : Math.min(width / world.width, height / world.height);
  }
  private fit() {
    const k = this.minScale;
    this.camera.scale.set(k);
    this.camera.position.set((this.app.screen.width - world.width * k) / 2, (this.app.screen.height - world.height * k) / 2);
    this.relabel();
  }
  private clamp() {
    const k = Math.max(this.minScale, Math.min(this.minScale * 14, this.camera.scale.x));
    this.camera.scale.set(k);
    const { width, height } = this.app.screen;
    const axis = (pos: number, size: number, view: number) =>
      size <= view ? (view - size) / 2 : Math.min(view * 0.3, Math.max(view * 0.7 - size, pos));
    this.camera.x = axis(this.camera.x, world.width * k, width);
    this.camera.y = axis(this.camera.y, world.height * k, height);
    this.relabel();
  }
  zoom(factor: number, x = this.app.screen.width / 2, y = this.app.screen.height / 2) {
    if (!this.ready) return;
    const old = this.camera.scale.x, k = Math.max(this.minScale, Math.min(this.minScale * 14, old * factor));
    this.camera.x = x - ((x - this.camera.x) / old) * k;
    this.camera.y = y - ((y - this.camera.y) / old) * k;
    this.camera.scale.set(k);
    this.clamp();
  }

  private controls() {
    const el = this.app.canvas;
    el.style.touchAction = 'none';
    const pointers = new Map<number, { x: number; y: number }>();
    let travelled = 0;
    const local = (e: MouseEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      el.addEventListener(type, fn as EventListener, options);
      this.cleanup.push(() => el.removeEventListener(type, fn as EventListener));
    };
    on('wheel', (e) => { e.preventDefault(); const p = local(e); this.zoom(Math.exp(-e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
    on('contextmenu', (e) => e.preventDefault());
    on('pointerdown', (e) => { el.setPointerCapture(e.pointerId); if (!pointers.size) travelled = 0; pointers.set(e.pointerId, local(e)); });
    on('pointermove', (e) => {
      const prev = pointers.get(e.pointerId); if (!prev) return;
      const now = local(e);
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        travelled += 100;
        this.zoom(Math.hypot(now.x - other.x, now.y - other.y) / (Math.hypot(prev.x - other.x, prev.y - other.y) || 1), (now.x + other.x) / 2, (now.y + other.y) / 2);
      } else {
        travelled += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
        this.camera.x += now.x - prev.x; this.camera.y += now.y - prev.y; this.clamp();
      }
      pointers.set(e.pointerId, now);
    });
    on('pointerup', (e) => {
      pointers.delete(e.pointerId);
      if (travelled > 6 || pointers.size) return;
      const p = local(e), k = this.camera.scale.x;
      const id = territoryAt((p.x - this.camera.x) / k, (p.y - this.camera.y) / k);
      if (id !== null) this.onPick(id, e.button === 2);
    });
    on('pointercancel', (e) => pointers.delete(e.pointerId));
  }

  update(state: GameState | null, selected: number | null, overlay: Overlay, speed: number, format: (n: number) => string, font: string) {
    this.format = format; this.font = font;
    if (state && state.tick !== this.state?.tick) { this.tickAt = performance.now(); }
    this.tickMs = speed ? 1000 / speed : 0;
    this.state = state; this.selected = selected; this.overlay = overlay;
    this.redraw();
  }

  private redraw() {
    if (!this.ready) return;
    const s = this.state;
    let changed = false;
    for (const t of world.territories) {
      const ts = s?.territories[t.id];
      const owner = ts?.owner ?? null;
      let color = owner === null ? NEUTRAL : mix(s!.nations[owner]!.color, 0x101216, 0.28);
      if (this.overlay === 'terrain') color = TERRAIN[t.terrain];
      if (this.overlay === 'military') color = mix(0x1d2126, 0xb3202c, Math.min(1, (ts?.troops ?? 0) / 150));
      const key = `${color}`;
      if (this.keys[t.id] === key) continue;
      this.keys[t.id] = key; changed = true;
      const g = this.shapes[t.id]!.clear();
      for (const r of t.rings) g.poly(r).fill(color).stroke({ color: 0x6b737c, alpha: 0.45, width: 1, pixelLine: true });
    }
    if (changed || s) this.drawFrontiers();
    this.marks.clear();
    if (this.selected !== null) {
      const t = world.territories[this.selected]!;
      for (const r of t.rings) this.marks.poly(r).fill({ color: 0xffffff, alpha: 0.12 }).stroke({ color: 0xffffff, width: 2 });
      for (const o of [...t.land, ...t.sea]) for (const r of world.territories[o]!.rings)
        this.marks.poly(r).stroke({ color: t.land.includes(o) ? 0xe5e7eb : 0x8fc7ee, alpha: 0.7, width: 1, pixelLine: true });
    }
    this.relabel();
  }

  private drawFrontiers() {
    this.frontiers.clear();
    for (const b of world.borders) {
      const [a, c] = b.between.map((id) => this.state?.territories[id]?.owner ?? null);
      if (a === c) continue;
      this.frontiers.moveTo(b.line[0]!, b.line[1]!);
      for (let i = 2; i < b.line.length; i += 2) this.frontiers.lineTo(b.line[i]!, b.line[i + 1]!);
    }
    this.frontiers.stroke({ color: 0xe3e6ea, alpha: 0.9, width: 1.4 });
  }

  private relabel() {
    const k = this.camera.scale.x;
    for (const t of world.territories) {
      const label = this.labels[t.id], ts = this.state?.territories[t.id];
      if (!label) continue;
      const roomy = Math.sqrt(t.area) * 0.11 * k > 14 || t.id === this.selected;
      label.visible = !!ts && roomy;
      if (!label.visible) continue;
      const text = this.format(Math.floor(ts!.troops));
      if (label.style.fontFamily !== this.font) label.style.fontFamily = this.font;
      if (label.text !== text) label.text = text;
      label.scale.set(1 / k);
    }
  }

  private animate() {
    const k = this.camera.scale.x;
    if (this.ambient) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const span = world.width * k - this.app.screen.width;
      if (span > 0) this.camera.x = -span * (0.5 - 0.5 * Math.cos(performance.now() / 40000));
    }
    this.armies.clear();
    const s = this.state; if (!s) return;
    const part = this.tickMs ? Math.min(1, (performance.now() - this.tickAt) / this.tickMs) : 0;
    for (const a of s.armies) {
      const from = world.territories[a.from]!.center, to = world.territories[a.to]!.center;
      // Routes that cross the antimeridian wrap around the edge of the map.
      let dx = to[0] - from[0];
      if (Math.abs(dx) > world.width / 2) dx -= Math.sign(dx) * world.width;
      const p = Math.min(1, (s.tick + part - a.start) / (a.arrive - a.start));
      const x = (from[0] + dx * p + world.width) % world.width, y = from[1] + (to[1] - from[1]) * p;
      const color = s.nations[a.owner]!.color;
      this.armies.circle(x, y, (3 + Math.min(5, Math.sqrt(a.troops) / 2)) / k).fill(color).stroke({ color: a.sea ? 0x8fc7ee : 0xffffff, width: 1.5 / k });
    }
  }

  destroy() {
    this.dead = true;
    this.cleanup.forEach((f) => f());
    if (this.ready) this.app.destroy(true);
  }
}
