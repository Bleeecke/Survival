import ResourceIcon from '../game/ResourceIcon';
import { saveCurrent, copyCurrent, exportSlot } from '../../services/saves/saveManager';
import { useSaveStore } from '../../store/saveStore';
import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { musicManager } from '../../services/MusicManager';


export default function PauseMenu() {
  const setPaused      = useGameStore(s => s.setPaused);
  const setPhase       = useGameStore(s => s.setPhase);
  const devMode        = useGameStore(s => s.devMode);
  const toggleDevMode  = useGameStore(s => s.toggleDevMode);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'done'>('idle');
  const activeName = useSaveStore(s => s.slots.find(slot => slot.id === s.activeId)?.name);
  const [copyName, setCopyName] = useState('Sicherung');
  const [error, setError] = useState('');
  const [volume, setVolume] = useState(() => musicManager.volume);

  function handleResume() {
    setPaused(false);
  }

  async function handleSave(copy = false) {
    setSaveState('saving'); setError('');
    try {
      if (copy) await copyCurrent(copyName); else await saveCurrent();
      setSaveState('done');
      setTimeout(() => setSaveState('idle'), 2200);
    } catch (error) {
      setSaveState('idle');
      setError(error instanceof Error ? error.message : 'Speichern fehlgeschlagen.');
    }
  }

  async function handleMainMenu() {
    setSaveState('saving'); setError('');
    try {
      await saveCurrent();
      setPhase('menu');
      setPaused(false);
    } catch (error) {
      setSaveState('idle');
      setError(error instanceof Error ? error.message : 'Speichern fehlgeschlagen.');
    }
  }

  return (
    <div className="absolute inset-0 flex items-center justify-center z-50"
         style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(2px)' }}>
      <div className="pause-window bg-slate-800 border border-slate-600 rounded-2xl shadow-2xl w-80 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="bg-slate-900 px-6 py-5 text-center border-b border-slate-700">
          <ResourceIcon id="compass" size={60} />
          <h2 className="text-2xl font-bold text-white tracking-wide">Pause</h2>
          <p className="text-slate-400 text-xs mt-1">{activeName ?? 'Aktueller Spielstand'}</p>
        </div>

        {/* Buttons */}
        <div className="p-5 space-y-3">
          <button
            disabled={saveState === 'saving'}
            onClick={handleResume}
            className="w-full py-3 bg-green-700 hover:bg-green-600 active:bg-green-800 text-white font-bold rounded-xl transition-colors text-sm tracking-wide"
          >
            ▶  Weiterspielen
          </button>

          <button
            onClick={() => void handleSave()}
            disabled={saveState !== 'idle'}
            className={`w-full py-3 font-bold rounded-xl transition-all text-sm tracking-wide ${
              saveState === 'done'
                ? 'bg-blue-900 text-blue-300 cursor-default'
                : saveState === 'saving'
                ? 'bg-blue-800 text-blue-200 cursor-wait'
                : 'bg-blue-700 hover:bg-blue-600 active:bg-blue-800 text-white'
            }`}
          >
            {saveState === 'saving' && '💾  Speichere …'}
            {saveState === 'done'   && '✓  Gespeichert'}
            {saveState === 'idle'   && '💾  Spiel speichern'}
          </button>

          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <label className="block text-xs text-slate-300">
            Name der Sicherungskopie
            <input value={copyName} maxLength={60} onChange={e => setCopyName(e.target.value)} className="mt-1 w-full rounded bg-slate-900 p-2 text-sm text-white" />
          </label>
          <button disabled={saveState === 'saving' || !copyName.trim()} onClick={() => void handleSave(true)} className="w-full rounded-lg bg-slate-700 py-2 text-sm font-semibold text-white">Als Kopie speichern</button>
          <button disabled={saveState === 'saving'} onClick={() => { void exportSlot().catch(error => setError(String(error))); }} className="w-full rounded-lg bg-slate-700 py-2 text-sm font-semibold text-white">Als Datei exportieren</button>
          <div className="border-t border-slate-700 pt-3 space-y-3">
            {/* Volume slider */}
            <div className="flex items-center gap-3 px-1">
              <span className="text-slate-400 text-sm">🎵</span>
              <input
                aria-label="Musik und Geräusche" type="range" min={0} max={1} step={0.05}
                value={volume}
                onChange={e => {
                  const v = parseFloat(e.target.value);
                  setVolume(v);
                  musicManager.setVolume(v);
                }}
                className="flex-1 accent-amber-500"
              />
              <span className="text-slate-400 text-xs w-8 text-right">{Math.round(volume * 100)}%</span>
            </div>

            <button
              onClick={toggleDevMode}
              className={`w-full py-2.5 font-semibold rounded-xl transition-colors text-sm ${
                devMode
                  ? 'bg-purple-700 hover:bg-purple-600 text-white'
                  : 'bg-slate-700 hover:bg-slate-600 text-slate-400 hover:text-white'
              }`}
            >
              🛠 Dev Modus {devMode ? 'AN' : 'AUS'}
            </button>

            <button
              disabled={saveState === 'saving'}
              onClick={() => void handleMainMenu()}
              className="w-full py-2.5 bg-slate-700 hover:bg-slate-600 active:bg-slate-900 text-slate-300 hover:text-white font-semibold rounded-xl transition-colors text-sm"
            >
              ← Hauptmenü
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
