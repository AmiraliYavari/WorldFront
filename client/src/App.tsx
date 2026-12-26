import { Coins, Factory, Home, Minus, Mountain, Pause, Plus, Shield, Sprout, Swords, Users, Wheat, Wrench, X, Flag } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFENSE, FORT_BONUS, RECRUIT, UPGRADES, upgradeCost } from '../../shared/rules';
import type { Command, TaxRate, Upgrade } from '../../shared/types';
import { world } from './map';
import { MapView, type Overlay } from './MapView';
import { useGame } from './useGame';
import { I18n, LANGS, translator, useI18n, type Lang } from './i18n';
import { Menu } from './Menu';

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

function Battle({ game, exit }: { game: ReturnType<typeof useGame>; exit: () => void }) {
  const { state, speed, send } = game;
  const { t: tr, num, place, nation, msg, font } = useI18n();
  const signed = (v: number) => `${v >= 0 ? '+' : '−'}${num(Math.abs(Math.round(v * 10) / 10))}`;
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
        if (target.owner !== 0 && troops <= need) setToast(msg({ key: 'tooWeak', args: { n: Math.ceil(need) } }));
        else if (troops > 0) order({ type: 'send', from: selected!, to: id, troops });
      } else setSelected(id);
    };
    view.current.update(state, selected, overlay, speed, num, font);
  }, [state, selected, share, overlay, speed, send, order, num, font, msg]);
  useEffect(() => { if (game.error) setToast(msg(game.error, state?.nations)); }, [game.error]);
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

  const stats = me ? [
    ['gold', Coins, me.gold, me.income.gold], ['food', Wheat, me.food, me.income.food], ['supplies', Wrench, me.supplies, me.income.supplies],
    ['population', Users, me.population, null], ['industry', Factory, me.industry, null], ['army', Swords, me.troops, null],
  ] as const : [];
  const icons = { farm: Sprout, factory: Factory, fort: Shield };

  return (
    <main className="battle">
      <div className="map" ref={host} />
      <header>
        <button className="btn3d mini" onClick={() => { game.leave(); exit(); }}><Home size={16} />{tr('menu')}</button>
        <dl>
          {stats.map(([key, Icon, value, income]) => <div key={key}>
            <Icon size={18} />
            <dt>{tr(key)}</dt>
            <dd>{num(Math.floor(value))} {income !== null && <i className={income < 0 ? 'bad' : ''} dir="ltr">{signed(income)}</i>}</dd>
          </div>)}
        </dl>
        <div className="group" dir="ltr">
          {([0, 1, 2, 4] as const).map((v) => <button key={v} className="btn3d mini" aria-label={v ? `${v}×` : tr('pause')} aria-pressed={speed === v} onClick={() => send({ t: 'speed', speed: v })}>{v ? `${num(v)}×` : <Pause size={16} />}</button>)}
        </div>
      </header>

      {state?.phase === 'spawn' && <div className="banner"><Flag size={18} />{tr('choose')}</div>}
      {!game.online && <div className="banner warn">{tr('lost')}</div>}
      {toast && <div className="toast" role="alert">{toast}</div>}

      {state && state.phase !== 'spawn' && <aside className="board">
        <h2>{tr('standings')}</h2>
        <ol>{[...state.nations].sort((a, b) => b.land - a.land).map((n) => <li key={n.id} className={n.alive ? '' : 'dead'}>
          <span style={{ background: hex(n.color) }} /><bdi>{nation(n)}</bdi><b>{num(n.land * 100)}%</b></li>)}</ol>
        <ul>{state.log.slice(-3).reverse().map((l, i) => <li key={`${l.tick}-${i}`}>{msg(l, state.nations)}</li>)}</ul>
      </aside>}

      {t && info && state && <section className="panel">
        <button className="btn3d mini close" onClick={() => setSelected(null)} aria-label={tr('close')}><X size={14} /></button>
        <h2>{place(info.id)}</h2>
        <p><bdi>{t.owner === null ? tr('neutral') : nation(state.nations[t.owner]!)}</bdi> · <Mountain size={13} /> {tr(info.terrain)}</p>
        <p>{tr('troops')} <b>{num(Math.floor(t.troops))}</b> · {tr('people')} <b>{num(Math.floor(t.population))}</b> · {tr('fort')} <b>{num(t.fort)}</b></p>
        {t.owner !== 0 && <p><Shield size={13} /> {tr('defense')} <b>{num(Math.ceil(t.troops * DEFENSE[info.terrain] * (1 + t.fort * FORT_BONUS)))}</b></p>}
        {mine && me && <>
          <label>{tr('sendShare')}: {num(share)}<input type="range" min={10} max={100} step={5} value={share} onChange={(e) => setShare(+e.target.value)} /></label>
          <div className="row">
            {[10, 50].map((n) => <button key={n} className="btn3d action primary" disabled={me.gold < n * RECRUIT.gold || me.supplies < n * RECRUIT.supplies || t.population - n < 10}
              onClick={() => order({ type: 'recruit', territory: info.id, troops: n })}>
              <Swords size={18} />{tr('recruit')} {num(n)}<small><Coins size={11} /> {num(n * RECRUIT.gold)} · <Wrench size={11} /> {num(n * RECRUIT.supplies)}</small></button>)}
          </div>
          <div className="row">
            {(Object.keys(UPGRADES) as Upgrade[]).map((u) => {
              const max = t[u] >= UPGRADES[u].max, cost = upgradeCost(u, t[u]), Icon = icons[u];
              return <button key={u} className="btn3d action" disabled={max || me.gold < cost} onClick={() => order({ type: 'upgrade', territory: info.id, upgrade: u })}>
                <Icon size={18} />{tr(u === 'fort' ? 'fortify' : u)}<small>{num(t[u])}/{num(UPGRADES[u].max)}</small>
                <small>{max ? tr('maximum') : <><Coins size={11} /> {num(cost)}</>}</small></button>;
            })}
          </div>
          <label>{tr('taxes')}<select value={me.tax} onChange={(e) => order({ type: 'tax', rate: e.target.value as TaxRate })}>
            {(['low', 'normal', 'high'] as const).map((r) => <option key={r} value={r}>{tr(r)}</option>)}
          </select></label>
        </>}
      </section>}

      <footer>
        <div className="group">{(['political', 'military', 'terrain'] as const).map((o) => <button key={o} className="btn3d mini" aria-pressed={overlay === o} onClick={() => setOverlay(o)}>{tr(o)}</button>)}</div>
        <div className="group"><button className="btn3d mini" onClick={() => view.current?.zoom(1.4)} aria-label={tr('zoomIn')}><Plus size={16} /></button><button className="btn3d mini" onClick={() => view.current?.zoom(1 / 1.4)} aria-label={tr('zoomOut')}><Minus size={16} /></button></div>
      </footer>

      {state?.phase === 'over' && <div className="end">
        <h2>{tr(state.winner === 0 ? 'victory' : 'defeat')}</h2>
        <p>{state.winner === null ? '' : tr('dominates').replace('{a}', nation(state.nations[state.winner]!))}</p>
        <button className="btn3d primary" onClick={exit}>{tr('toMenu')}</button>
      </div>}
    </main>
  );
}

const readLang = (): Lang => {
  try { const v = localStorage.getItem('worldfront.lang'); if (v && v in LANGS) return v as Lang; } catch { /* storage blocked */ }
  return 'fa';
};

export function App() {
  const game = useGame();
  const [playing, setPlaying] = useState(false);
  const [lang, setLang] = useState(readLang);
  const i18n = useMemo(() => ({ ...translator(lang), setLang }), [lang]);
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang; root.dir = i18n.rtl ? 'rtl' : 'ltr';
    root.style.setProperty('--font', i18n.font);
    try { localStorage.setItem('worldfront.lang', lang); } catch { /* storage blocked */ }
  }, [lang, i18n]);
  return <I18n.Provider value={i18n}>
    {playing ? <Battle game={game} exit={() => setPlaying(false)} /> : <Menu game={game} start={() => setPlaying(true)} />}
  </I18n.Provider>;
}
