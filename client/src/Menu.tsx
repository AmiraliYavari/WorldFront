import { BarChart3, BookOpen, ChevronLeft, ChevronRight, Globe2, Lock, Play, RotateCcw, SlidersHorizontal, Swords, Trophy, UserRound, Users } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { LANGS, useI18n, type Lang } from './i18n';
import { MapView } from './MapView';
import type { useGame } from './useGame';

function Backdrop() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => { const view = new MapView(host.current!, true); return () => view.destroy(); }, []);
  return <div className="backdrop" aria-hidden><div ref={host} /><div className="radar" /></div>;
}

/** Leans the panel toward the mouse. */
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = e.currentTarget, r = el.getBoundingClientRect();
  el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 5}deg`);
  el.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 4}deg`);
}
const level = (e: PointerEvent<HTMLElement>) => { e.currentTarget.style.setProperty('--rx', '0deg'); e.currentTarget.style.setProperty('--ry', '0deg'); };

export function Menu({ game, start }: { game: ReturnType<typeof useGame>; start: () => void }) {
  const { t, num, lang, setLang, rtl } = useI18n();
  const [panel, setPanel] = useState<'main' | 'custom' | 'help'>('main');
  const [name, setName] = useState('');
  const [bots, setBots] = useState(6);
  const play = (count: number) => { game.send({ t: 'create', name: name.trim() || t('commander'), bots: count }); start(); };
  const Next = rtl ? ChevronLeft : ChevronRight;
  const locked = [['multiplayer', Users], ['leaderboards', Trophy], ['statistics', BarChart3], ['profile', UserRound]] as const;

  return (
    <main className="menu">
      <Backdrop />
      <div className="stage">
        <div className="menu-card" onPointerMove={tilt} onPointerLeave={level}>
          <div className="brand">
            <div className="emblem"><Globe2 size={34} /><Swords size={18} /></div>
            <h1 dir="ltr">WORLD<span>FRONT</span></h1>
            <p>{t('tagline')}</p>
          </div>

          {panel === 'main' && <nav>
            <button className="btn3d primary hero" onClick={() => play(6)}>
              <span className="ico"><Play size={26} fill="currentColor" /></span>
              <span className="txt">{t('play')}<small>{t('playSub')}</small></span>
              <Next size={22} />
            </button>
            {game.canResume && <button className="btn3d gold" onClick={() => { game.resume(); start(); }}>
              <span className="ico"><RotateCcw size={20} /></span><span className="txt">{t('resume')}</span><Next size={18} />
            </button>}
            <div className="pair">
              <button className="btn3d tile" onClick={() => setPanel('custom')}><SlidersHorizontal size={24} />{t('custom')}</button>
              <button className="btn3d tile" onClick={() => setPanel('help')}><BookOpen size={24} />{t('howTo')}</button>
            </div>
            <div className="pair">
              {locked.map(([key, Icon]) => <button key={key} className="btn3d small" disabled>
                <Icon size={18} /><span className="txt">{t(key)}<small><Lock size={10} /> {t('soon')}</small></span>
              </button>)}
            </div>
          </nav>}

          {panel === 'custom' && <form onSubmit={(e) => { e.preventDefault(); play(bots); }}>
            <label>{t('nationName')}<input value={name} placeholder={t('commander')} maxLength={24} onChange={(e) => setName(e.target.value)} /></label>
            <label>{t('rivals')}: {num(bots)}<input type="range" min={1} max={11} value={bots} onChange={(e) => setBots(+e.target.value)} /></label>
            <button className="btn3d primary"><span className="ico"><Swords size={20} /></span><span className="txt">{t('start')}</span></button>
            <button className="btn3d" type="button" onClick={() => setPanel('main')}>{t('back')}</button>
          </form>}

          {panel === 'help' && <div className="help">
            {(['help1', 'help2', 'help3'] as const).map((k) => <p key={k}>{t(k)}</p>)}
            <button className="btn3d" onClick={() => setPanel('main')}>{t('back')}</button>
          </div>}

          <div className="langs" role="group" aria-label={t('language')}>
            {(Object.keys(LANGS) as Lang[]).map((l) => <button key={l} lang={l} className="btn3d chip" aria-pressed={lang === l} onClick={() => setLang(l)}>{LANGS[l]}</button>)}
          </div>
          <p className={game.online ? 'status' : 'status off'}>{t(game.online ? 'online' : 'connecting')}</p>
        </div>
      </div>
    </main>
  );
}
