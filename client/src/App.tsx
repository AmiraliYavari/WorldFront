import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFENSE, FORT_BONUS, RECRUIT, UPGRADES, upgradeCost, VICTORY_SHARE } from '../../shared/rules';
import type { Command, TaxRate, Upgrade } from '../../shared/types';
import { world } from './map';
import { MapView, type Overlay } from './MapView';
import { useGame } from './useGame';

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const num = (v: number) => v >= 10000 ? `${(v / 1000).toFixed(1)}k` : String(Math.floor(v));
const signed = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`;

function Backdrop() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => { const view = new MapView(host.current!, true); return () => view.destroy(); }, []);
  return <div className="backdrop" ref={host} aria-hidden />;
}

function Menu({ game, start }: { game: ReturnType<typeof useGame>; start: () => void }) {
  const [panel, setPanel] = useState<'main' | 'custom' | 'help'>('main');
  const [name, setName] = useState('Commander');
  const [bots, setBots] = useState(6);
  const play = (count: number) => { game.send({ t: 'create', name, bots: count }); start(); };
  return (
    <main className="menu">
      <Backdrop />
      <div className="menu-card">
        <h1>WORLD<span>FRONT</span></h1>
        <p className="sub">Global Strategy &amp; Warfare</p>
        {panel === 'main' && <nav>
          <button className="primary" onClick={() => play(6)}>Play</button>
          {game.canResume && <button onClick={() => { game.resume(); start(); }}>Resume game</button>}
          <button onClick={() => setPanel('custom')}>Custom game</button>
          <button onClick={() => setPanel('help')}>How to play</button>
          {['Multiplayer', 'Leaderboards', 'Statistics', 'Profile'].map((l) => <button key={l} disabled>{l}<small>coming later</small></button>)}
        </nav>}
        {panel === 'custom' && <form onSubmit={(e) => { e.preventDefault(); play(bots); }}>
          <label>Nation name<input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} /></label>
          <label>Rival nations: {bots}<input type="range" min={1} max={11} value={bots} onChange={(e) => setBots(+e.target.value)} /></label>
          <button className="primary">Start game</button>
          <button type="button" onClick={() => setPanel('main')}>Back</button>
        </form>}
        {panel === 'help' && <div className="help">
          <p>Pick a homeland. An attack must be larger than the target’s defense strength. Select your territory, then click a neighbour to send troops. Right-click does the same.</p>
          <p>Recruit battalions, build farms and industry, and fortify your borders. Mountains and forests favour the defender; sea landings are weaker.</p>
          <p>Hold {Math.round(VICTORY_SHARE * 100)}% of the world’s land to win.</p>
          <button onClick={() => setPanel('main')}>Back</button>
        </div>}
        <p className={game.online ? 'status' : 'status off'}>{game.online ? 'Server connected' : 'Connecting to server…'}</p>
      </div>
    </main>
  );
}

function Battle({ game, exit }: { game: ReturnType<typeof useGame>; exit: () => void }) {
  const { state, speed, send } = game;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<MapView | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [share, setShare] = useState(75);
  const [overlay, setOverlay] = useState<Overlay>('political');
  const [toast, setToast] = useState('');
  const me = state?.nations[0];
  const order = useCallback((command: Command) => send({ t: 'command', command }), [send]);

  useEffect(() => { view.current = new MapView(host.current!); return () => view.current?.destroy(); }, []);
  useEffect(() => {
    if (!view.current) return;
    view.current.onPick = (id, secondary) => {
      if (!state) return;
      if (state.phase === 'spawn') return send({ t: 'spawn', territory: id });
      const from = selected === null ? null : world.territories[selected]!;
      const mine = selected !== null && state.territories[selected]!.owner === 0;
      const reachable = !!from && [...from.land, ...from.sea].includes(id);
      if (mine && reachable && (secondary || state.territories[id]!.owner !== 0)) {
        const troops = Math.floor(state.territories[selected!]!.troops * share / 100);
        const target = state.territories[id]!;
        const need = target.troops * DEFENSE[world.territories[id]!.terrain] * (1 + target.fort * FORT_BONUS);
        if (target.owner !== 0 && troops <= need) setToast(`Not enough: ${troops} sent against defense ${Math.ceil(need)}`);
        else if (troops > 0) order({ type: 'send', from: selected!, to: id, troops });
      } else setSelected(id);
    };
    view.current.update(state, selected, overlay, speed);
  }, [state, selected, share, overlay, speed, send, order]);
  useEffect(() => { if (game.error) setToast(game.error.text); }, [game.error]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); send({ t: 'speed', speed: speed ? 0 : 1 }); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [speed, send]);

  const t = selected === null ? null : state?.territories[selected];
  const info = selected === null ? null : world.territories[selected]!;
  const mine = t?.owner === 0 && state?.phase === 'running';

  return (
    <main className="battle">
      <div className="map" ref={host} />
      <header>
        <button onClick={() => { game.leave(); exit(); }}>Menu</button>
        {me && <dl>
          <div><dt>Gold</dt><dd>{num(me.gold)} <i>{signed(me.income.gold)}</i></dd></div>
          <div><dt>Food</dt><dd>{num(me.food)} <i className={me.income.food < 0 ? 'bad' : ''}>{signed(me.income.food)}</i></dd></div>
          <div><dt>Supplies</dt><dd>{num(me.supplies)} <i className={me.income.supplies < 0 ? 'bad' : ''}>{signed(me.income.supplies)}</i></dd></div>
          <div><dt>Population</dt><dd>{num(me.population)}</dd></div>
          <div><dt>Industry</dt><dd>{me.industry}</dd></div>
          <div><dt>Army</dt><dd>{num(me.troops)}</dd></div>
        </dl>}
        <div className="group" aria-label="Game speed">
          {([0, 1, 2, 4] as const).map((v) => <button key={v} aria-pressed={speed === v} onClick={() => send({ t: 'speed', speed: v })}>{v ? `${v}×` : 'Pause'}</button>)}
        </div>
      </header>

      {state?.phase === 'spawn' && <div className="banner">Choose your homeland</div>}
      {!game.online && <div className="banner warn">Connection lost. Reconnecting…</div>}
      {toast && <div className="toast" role="alert">{toast}</div>}

      {state && state.phase !== 'spawn' && <aside className="board">
        <h2>Standings</h2>
        <ol>{[...state.nations].sort((a, b) => b.land - a.land).map((n) => <li key={n.id} className={n.alive ? '' : 'dead'}>
          <span style={{ background: hex(n.color) }} />{n.name}<b>{(n.land * 100).toFixed(1)}%</b></li>)}</ol>
        <ul>{state.log.slice(-3).reverse().map((l, i) => <li key={`${l.tick}-${i}`}>{l.text}</li>)}</ul>
      </aside>}

      {t && info && state && <section className="panel">
        <button className="close" onClick={() => setSelected(null)} aria-label="Close">×</button>
        <h2>{info.name}</h2>
        <p>{t.owner === null ? 'Neutral' : state.nations[t.owner]!.name} · {info.terrain}</p>
        <p>Troops <b>{Math.floor(t.troops)}</b> · People <b>{num(t.population)}</b> · Fort <b>{t.fort}</b></p>
        {t.owner !== 0 && <p>Defense strength <b>{Math.ceil(t.troops * DEFENSE[info.terrain] * (1 + t.fort * FORT_BONUS))}</b>: send more than this to capture</p>}
        {mine && me && <>
          <label>Send {share}% per order<input type="range" min={10} max={100} step={5} value={share} onChange={(e) => setShare(+e.target.value)} /></label>
          <div className="row">
            {[10, 50].map((n) => <button key={n} disabled={me.gold < n * RECRUIT.gold || me.supplies < n * RECRUIT.supplies || t.population - n < 10}
              onClick={() => order({ type: 'recruit', territory: info.id, troops: n })}>Recruit {n}<small>{n * RECRUIT.gold} gold, {n * RECRUIT.supplies} supplies</small></button>)}
          </div>
          <div className="row">
            {(Object.keys(UPGRADES) as Upgrade[]).map((u) => {
              const u_ = UPGRADES[u], max = t[u] >= u_.max, cost = upgradeCost(u, t[u]);
              return <button key={u} title={u_.effect} disabled={max || me.gold < cost} onClick={() => order({ type: 'upgrade', territory: info.id, upgrade: u })}>
                {u_.label} {t[u]}/{u_.max}<small>{max ? 'maximum' : `${cost} gold`}</small></button>;
            })}
          </div>
          <label>Taxes<select value={me.tax} onChange={(e) => order({ type: 'tax', rate: e.target.value as TaxRate })}>
            <option value="low">Low: fast growth</option><option value="normal">Normal</option><option value="high">High: more gold</option>
          </select></label>
        </>}
      </section>}

      <footer>
        <div className="group">{(['political', 'military', 'terrain'] as const).map((o) => <button key={o} aria-pressed={overlay === o} onClick={() => setOverlay(o)}>{o}</button>)}</div>
        <div className="group"><button onClick={() => view.current?.zoom(1.4)} aria-label="Zoom in">+</button><button onClick={() => view.current?.zoom(1 / 1.4)} aria-label="Zoom out">−</button></div>
      </footer>

      {state?.phase === 'over' && <div className="end">
        <h2>{state.winner === 0 ? 'Victory' : 'Defeat'}</h2>
        <p>{state.winner === null ? '' : `${state.nations[state.winner]!.name} dominates the world.`}</p>
        <button className="primary" onClick={exit}>Back to menu</button>
      </div>}
    </main>
  );
}

export function App() {
  const game = useGame();
  const [playing, setPlaying] = useState(false);
  return playing ? <Battle game={game} exit={() => setPlaying(false)} /> : <Menu game={game} start={() => setPlaying(true)} />;
}
