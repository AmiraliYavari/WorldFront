// Deterministic simulation. Only the server runs it; clients receive snapshots.
import * as R from './rules';
import type { Army, Command, GameState, Nation, WorldMap } from './types';

const COLORS = [0xc8323c, 0x3d7dd8, 0x3fa66b, 0xd99a2b, 0x8b5fd0, 0x2aa7a1, 0xd66b9f, 0x9aa83a, 0xd8703a, 0x5f6fd9, 0x7fb4d6, 0xa87358];
const BOT_NAMES = ['Iron Pact', 'Meridian League', 'Northern Accord', 'Cobalt Union', 'Ashen Dominion', 'Coral Republic', 'Tideholm', 'Verdant Front', 'Amber Coalition', 'Obsidian State', 'Silver Concord'];

export class Game {
  state: GameState;
  private seed: number;
  private nextArmy = 1;
  private landTotal: number;

  constructor(readonly map: WorldMap, playerName: string, bots: number, seed = Date.now()) {
    this.seed = seed >>> 0;
    this.landTotal = map.territories.reduce((s, t) => s + t.area, 0);
    this.state = {
      phase: 'spawn', tick: 0, winner: null, armies: [], log: [], nations: [],
      territories: map.territories.map((t) => ({
        owner: null, troops: Math.round(6 + Math.sqrt(t.area) / 3 + this.rand() * 6),
        population: Math.round(30 + Math.sqrt(t.area) * 2), farm: 0, factory: 0, fort: 0,
      })),
    };
    this.addNation(playerName, false);
    for (let i = 0; i < Math.min(bots, BOT_NAMES.length); i++) this.addNation(BOT_NAMES[i]!, true);
  }

  private rand() { // mulberry32
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private addNation(name: string, bot: boolean) {
    const id = this.state.nations.length;
    this.state.nations.push({
      id, name, bot, color: COLORS[id % COLORS.length]!, alive: true, gold: 250, food: 200, supplies: 100, tax: 'normal',
      income: { gold: 0, food: 0, supplies: 0 }, population: 0, industry: 0, troops: 0, land: 0,
    });
  }

  private claim(nation: number, territory: number) {
    const t = this.state.territories[territory]!;
    t.owner = nation; t.troops = 40; t.population += 40; t.farm = 1; t.factory = 1;
  }

  spawn(territory: number): string | null {
    if (this.state.phase !== 'spawn') return 'The game has already started';
    if (!this.map.territories[territory]) return 'Unknown territory';
    this.claim(0, territory);
    const taken = [territory];
    for (const n of this.state.nations.slice(1)) {
      // Spread rivals out: the farthest of several random picks from other capitals.
      let best = -1, bestScore = -1;
      for (let i = 0; i < 40; i++) {
        const c = this.map.territories[Math.floor(this.rand() * this.map.territories.length)]!;
        if (taken.includes(c.id) || c.area < 80) continue;
        const score = Math.min(...taken.map((o) => {
          const p = this.map.territories[o]!.center;
          return Math.hypot(p[0] - c.center[0], p[1] - c.center[1]);
        }));
        if (score > bestScore) { bestScore = score; best = c.id; }
      }
      if (best < 0) best = this.map.territories.find((t) => !taken.includes(t.id))!.id;
      taken.push(best);
      this.claim(n.id, best);
    }
    this.state.phase = 'running';
    this.recount();
    this.note(`${this.state.nations[0]!.name} founded in ${this.map.territories[territory]!.name}`);
    return null;
  }

  /** Validates and applies a command. Returns an error message, or null on success. */
  command(nationId: number, c: Command): string | null {
    const s = this.state, n = s.nations[nationId];
    if (s.phase !== 'running' || !n?.alive) return 'You cannot act right now';
    if (c.type === 'tax') {
      if (!Object.hasOwn(R.TAX, c.rate)) return 'Invalid tax rate';
      n.tax = c.rate;
      return null;
    }
    const id = c.type === 'send' ? c.from : c.territory;
    const t = Number.isInteger(id) ? s.territories[id] : undefined;
    if (!t || t.owner !== nationId) return 'You do not control that territory';

    if (c.type === 'upgrade') {
      if (!Object.hasOwn(R.UPGRADES, c.upgrade)) return 'Invalid upgrade';
      const level = t[c.upgrade], cost = R.upgradeCost(c.upgrade, level);
      if (level >= R.UPGRADES[c.upgrade].max) return 'Already at maximum level';
      if (n.gold < cost) return `Need ${cost} gold`;
      n.gold -= cost;
      t[c.upgrade]++;
      return null;
    }
    if (!Number.isInteger(c.troops) || c.troops < 1) return 'Invalid troop count';
    if (c.type === 'recruit') {
      const { gold, supplies, population } = R.RECRUIT;
      if (n.gold < c.troops * gold) return 'Not enough gold';
      if (n.supplies < c.troops * supplies) return 'Not enough military supplies';
      if (t.population - c.troops * population < 10) return 'Not enough population here';
      n.gold -= c.troops * gold;
      n.supplies -= c.troops * supplies;
      t.population -= c.troops * population;
      t.troops += c.troops;
      return null;
    }
    if (c.type !== 'send') return 'Unknown command';
    const from = this.map.territories[c.from]!;
    const sea = !from.land.includes(c.to);
    if (sea && !from.sea.includes(c.to)) return 'Target is out of reach';
    if (c.troops > t.troops) return 'Not enough troops';
    if (s.armies.filter((a) => a.owner === nationId).length >= 40) return 'Too many armies on the move';
    t.troops -= c.troops;
    s.armies.push({
      id: this.nextArmy++, owner: nationId, from: c.from, to: c.to, troops: c.troops, sea,
      start: s.tick, arrive: s.tick + (sea ? R.SEA_TICKS : R.LAND_TICKS),
    });
    return null;
  }

  step() {
    const s = this.state;
    if (s.phase !== 'running') return;
    s.tick++;
    const arriving = s.armies.filter((a) => a.arrive <= s.tick);
    s.armies = s.armies.filter((a) => a.arrive > s.tick);
    for (const a of arriving) this.arrive(a);
    this.economy();
    for (const n of s.nations) if (n.bot && n.alive && (s.tick + n.id) % 5 === 0) this.bot(n);
    this.recount();
    this.checkEnd();
  }

  private arrive(a: Army) {
    const s = this.state, t = s.territories[a.to]!, m = this.map.territories[a.to]!;
    if (t.owner === a.owner) { t.troops += a.troops; return; }
    const atkMod = (a.sea ? R.SEA_ATTACK : 1) * (0.9 + this.rand() * 0.2);
    const defMod = R.DEFENSE[m.terrain] * (1 + t.fort * R.FORT_BONUS);
    const attack = a.troops * atkMod, defense = t.troops * defMod;
    if (attack > defense) {
      const loser = t.owner;
      t.owner = a.owner;
      t.troops = Math.max(1, Math.round((attack - defense) / atkMod));
      t.population *= 0.85;
      if (t.fort > 0) t.fort--;
      if (loser !== null) this.note(`${s.nations[a.owner]!.name} took ${m.name} from ${s.nations[loser]!.name}`);
    } else {
      t.troops = Math.max(0, Math.round((defense - attack) / defMod));
      if (a.owner === 0) this.note(`Your attack on ${m.name} was repelled`);
      else if (t.owner === 0) this.note(`You held ${m.name} against ${s.nations[a.owner]!.name}`);
    }
  }

  private economy() {
    const s = this.state;
    for (const n of s.nations) {
      if (!n.alive) continue;
      const owned = s.territories.map((t, i) => [t, this.map.territories[i]!] as const).filter(([t]) => t.owner === n.id);
      let gold = 0, food = 0, supplies = 0, eaten = 0, troops = 0;
      for (const [t, m] of owned) {
        gold += t.population * 0.012 * R.TAX[n.tax].gold + t.factory * 1.5;
        food += (1 + Math.sqrt(m.area) / 12) * R.FERTILITY[m.terrain] * (1 + t.farm * 0.35);
        supplies += 0.3 + t.factory * 1.2;
        eaten += t.population * 0.004;
        troops += t.troops;
      }
      for (const a of s.armies) if (a.owner === n.id) troops += a.troops;
      eaten += troops * 0.02;
      n.income = { gold, food: food - eaten, supplies: supplies - troops * 0.012 };
      n.gold += n.income.gold;
      n.food = Math.max(0, Math.min(2000, n.food + n.income.food));
      n.supplies = Math.max(0, Math.min(2000, n.supplies + n.income.supplies));
      for (const [t, m] of owned) {
        const cap = 60 + Math.sqrt(m.area) * 6 * (1 + t.farm * 0.25);
        if (n.food === 0) t.population = Math.max(10, t.population * 0.99);
        else if (t.population < cap) t.population = Math.min(cap, t.population * (1 + 0.004 * R.TAX[n.tax].growth));
        // Unsupplied armies slowly desert.
        if (n.supplies === 0 && t.troops > 5 && this.rand() < 0.2) t.troops = Math.floor(t.troops * 0.97);
      }
    }
  }

  private bot(n: Nation) {
    const s = this.state;
    const mine = s.territories.map((t, id) => ({ t, id })).filter((x) => x.t.owner === n.id);
    const neighbours = (id: number) => [...this.map.territories[id]!.land, ...this.map.territories[id]!.sea];
    const exposure = (id: number) => neighbours(id).filter((o) => s.territories[o]!.owner !== n.id);
    const front = mine.filter((x) => exposure(x.id).length);

    let best: { from: number; to: number; troops: number; score: number } | null = null;
    for (const { t, id } of front) for (const to of exposure(id)) {
      const target = s.territories[to]!, m = this.map.territories[to]!;
      if (s.armies.some((a) => a.owner === n.id && a.to === to)) continue;
      if (target.owner === 0 && s.tick < R.GRACE_TICKS) continue;
      const sea = !this.map.territories[id]!.land.includes(to);
      const need = Math.ceil(target.troops * R.DEFENSE[m.terrain] * (1 + target.fort * R.FORT_BONUS) / (sea ? R.SEA_ATTACK : 1) * 1.3) + 3;
      const spare = t.troops - 5;
      if (spare < need) continue;
      const score = (20 + Math.sqrt(m.area) / 10) / (need + 5) * (sea ? 0.6 : 1) * (0.8 + this.rand() * 0.4);
      if (!best || score > best.score) best = { from: id, to, troops: Math.min(spare, Math.round(need * 1.3)), score };
    }
    if (best) this.command(n.id, { type: 'send', from: best.from, to: best.to, troops: best.troops });

    // Move interior troops toward the front.
    for (const { t, id } of mine) {
      if (exposure(id).length || t.troops < 8) continue;
      const next = neighbours(id);
      const to = next.find((o) => exposure(o).length) ?? next[Math.floor(this.rand() * next.length)]!;
      if (s.territories[to]!.owner === n.id) this.command(n.id, { type: 'send', from: id, to, troops: Math.floor(t.troops - 3) });
    }

    // Mostly pile troops into one spearhead so that defended borders can be broken.
    const spot = this.rand() < 0.6
      ? front.reduce<(typeof front)[number] | undefined>((a, x) => (!a || x.t.troops > a.t.troops ? x : a), undefined)
      : front[Math.floor(this.rand() * front.length)];
    if (!spot) return;
    if (n.food < 50 || n.supplies < 30) {
      this.command(n.id, { type: 'upgrade', territory: spot.id, upgrade: n.food < 50 ? 'farm' : 'factory' });
      return;
    }
    const can = Math.floor(Math.min(n.gold / R.RECRUIT.gold, n.supplies, spot.t.population - 10));
    if (can >= 5) this.command(n.id, { type: 'recruit', territory: spot.id, troops: can });
    else if (n.gold > 300) this.command(n.id, { type: 'upgrade', territory: spot.id, upgrade: 'factory' });
  }

  private recount() {
    const s = this.state;
    for (const n of s.nations) { n.population = 0; n.industry = 0; n.troops = 0; n.land = 0; }
    s.territories.forEach((t, i) => {
      if (t.owner === null) return;
      const n = s.nations[t.owner]!;
      n.population += t.population; n.industry += t.factory; n.troops += t.troops;
      n.land += this.map.territories[i]!.area / this.landTotal;
    });
    for (const a of s.armies) s.nations[a.owner]!.troops += a.troops;
  }

  private checkEnd() {
    const s = this.state;
    for (const n of s.nations) {
      if (!n.alive || n.land > 0 || s.armies.some((a) => a.owner === n.id)) continue;
      n.alive = false;
      this.note(`${n.name} has fallen`);
    }
    const alive = s.nations.filter((n) => n.alive);
    const winner = alive.find((n) => n.land >= R.VICTORY_SHARE) ?? (alive.length === 1 ? alive[0] : undefined);
    if (winner || !s.nations[0]!.alive) {
      s.phase = 'over';
      s.winner = winner?.id ?? [...alive].sort((a, b) => b.land - a.land)[0]?.id ?? null;
    }
  }

  private note(text: string) {
    this.state.log.push({ tick: this.state.tick, text });
    if (this.state.log.length > 8) this.state.log.shift();
  }
}
