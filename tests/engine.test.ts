import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from '../server/protocol';
import { Game } from '../shared/engine';
import raw from '../shared/map.json';
import type { WorldMap } from '../shared/types';

const map = raw as unknown as WorldMap;
const id = (n: string) => map.territories.find((t) => t.name === n)!.id;
const started = (bots = 3) => { const g = new Game(map, 'Test', bots, 42); g.spawn(id('France')); return g; };

test('every territory is reachable and links are symmetric', () => {
  const seen = new Set([0]), q = [0];
  while (q.length) {
    const t = map.territories[q.pop()!]!;
    for (const n of [...t.land, ...t.sea]) {
      const o = map.territories[n]!;
      assert(o.land.includes(t.id) || o.sea.includes(t.id));
      if (!seen.has(n)) { seen.add(n); q.push(n); }
    }
  }
  assert.equal(seen.size, map.territories.length);
});

test('server rejects illegal orders', () => {
  const g = started(), fr = id('France');
  assert(g.command(0, { type: 'send', from: id('Japan'), to: fr, troops: 1 }));
  assert(g.command(0, { type: 'send', from: fr, to: id('Japan'), troops: 1 }));
  assert(g.command(0, { type: 'send', from: fr, to: id('Spain'), troops: 9999 }));
  assert(g.command(0, { type: 'send', from: fr, to: id('Spain'), troops: -5 }));
  assert(g.command(0, { type: 'recruit', territory: fr, troops: 1e9 }));
  assert.equal(g.state.territories[fr]!.troops, 40);
  assert.equal(parse('{"t":"command","command":{"type":"send","from":1,"to":2,"troops":1.5}}'), null);
  assert.equal(parse('nonsense'), null);
});

test('an overwhelming attack captures the territory', () => {
  const g = started(), fr = id('France'), es = id('Spain');
  g.state.territories[es]!.troops = 3;
  assert.equal(g.command(0, { type: 'send', from: fr, to: es, troops: 35 }), null);
  for (let i = 0; i < 4; i++) g.step();
  assert.equal(g.state.territories[es]!.owner, 0);
});

test('long bot run stays consistent', () => {
  for (const seed of [1, 7, 99]) {
    const g = new Game(map, 'Idle', 8, seed);
    g.spawn(id('France'));
    for (let i = 0; i < 2000 && g.state.phase === 'running'; i++) g.step();
    const s = g.state;
    for (const t of s.territories) assert(t.troops >= 0 && Number.isFinite(t.population));
    for (const n of s.nations) assert([n.gold, n.food, n.supplies].every((v) => Number.isFinite(v) && v >= 0));
    console.log(`seed ${seed}: tick ${s.tick} ${s.phase}, owned ${s.territories.filter((t) => t.owner !== null).length}, top land ${Math.max(...s.nations.map((n) => n.land)).toFixed(2)}, alive ${s.nations.filter((n) => n.alive).length}`);
  }
});
