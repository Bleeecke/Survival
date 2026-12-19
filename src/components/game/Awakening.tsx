import { useLayoutEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { awakeningFrame, INTRO_MS, useIntroClock } from '../../services/game/awakening';
import { musicManager } from '../../services/MusicManager';

function skip() {
  useIntroClock.setState({ ms: INTRO_MS });
  musicManager.stopIntro();
  musicManager.crossfadeTo('day');
}

export default function Awakening({ active, children }: { active: boolean; children: ReactNode }) {
  const ms = useIntroClock(s => s.ms);
  useLayoutEffect(() => {
    if (!active) return;
    const intercept = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.key === 'Tab') return;
      event.stopImmediatePropagation();
      if (event.key === 'Escape' || event.key === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) skip();
      }
    };
    window.addEventListener('keydown', intercept, true);
    return () => window.removeEventListener('keydown', intercept, true);
  }, [active]);

  const frame = awakeningFrame(ms);
  const reduced = active && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const zoom = reduced ? 0 : frame.closeup;
  return (
    <>
      <div className="absolute inset-0" inert={active} style={active ? {
        transform: `translateX(${160 * zoom}px) scale(${1 + 1.65 * zoom})`,
        filter: reduced || !frame.blur ? 'none' : `blur(${frame.blur}px)`,
      } : undefined}>
        {children}
      </div>
      {active && createPortal(
        <div className="fixed inset-0 z-[900000] overflow-hidden">
          <div className="absolute inset-0 bg-cover bg-center" style={{
            backgroundImage: 'url("/Intro Bild.png")', backgroundColor: '#163638', opacity: frame.cover,
          }} />
          <div className="absolute inset-0" style={{
            background: 'radial-gradient(ellipse at center, transparent 22%, #04171f77 72%, #02101ad9), linear-gradient(transparent 48%, #04171fbf 80%, #04171ff5)',
            opacity: frame.vignette,
          }} />
          <div className="absolute inset-x-0 bottom-[13%] px-6 text-center drop-shadow-lg">
            <div className="mb-3 text-xs tracking-[0.36em] uppercase text-amber-200" style={{ opacity: frame.vignette }}>
              Kapitel I · Gestrandet
            </div>
            <div className="grid font-serif text-[clamp(20px,3vw,42px)] text-amber-50 leading-tight">
              <p className="col-start-1 row-start-1" style={{ opacity: frame.first }}>Salz auf den Lippen. Sand unter den Händen.</p>
              <p className="col-start-1 row-start-1" style={{ opacity: frame.second }}>Du rufst nach der Crew. Nur die Brandung antwortet.</p>
            </div>
          </div>
          <button onClick={skip} className="absolute bottom-5 right-6 rounded-full bg-black/50 px-4 py-2 text-sm text-white/90 hover:bg-black/80">
            Intro überspringen <kbd className="ml-2 text-xs text-amber-200">Esc</kbd>
          </button>
        </div>, document.body)}
    </>
  );
}
