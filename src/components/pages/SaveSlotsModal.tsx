import { useRef, useState } from 'react';
import { useSaveStore } from '../../store/saveStore';
import { deleteSlot, exportSlot, importSlot, loadSlot, renameSlot } from '../../services/saves/saveManager';

export default function SaveSlotsModal({ onClose }: { onClose: () => void }) {
  const slots = useSaveStore(s => s.slots);
  const activeId = useSaveStore(s => s.activeId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (error) { setError(error instanceof Error ? error.message : 'Aktion fehlgeschlagen.'); }
    finally { setBusy(false); }
  }

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-labelledby="save-title" onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); if (!busy) onClose(); }
    if (event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([type="file"])'));
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}>
    <div className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-600 bg-slate-900 p-5 text-left shadow-2xl">
      <div className="flex items-center justify-between gap-3">
        <h2 id="save-title" className="text-xl font-bold text-white">Spielstände</h2>
        <button autoFocus disabled={busy} onClick={onClose} className="rounded px-3 py-2 text-slate-300 hover:bg-slate-700">Schließen</button>
      </div>
      <p className="my-3 text-sm text-slate-400">Auf diesem Gerät und in diesem Browser gespeichert. Exportiere wichtige Spielstände als Datei zur Sicherung.</p>
      {error && <p role="alert" className="my-3 text-sm text-red-300">{error}</p>}
      <div className="space-y-3">
        {!slots.length && <p className="py-6 text-center text-slate-400">Noch keine Spielstände vorhanden.</p>}
        {slots.map(slot => <article key={slot.id} className="rounded-xl border border-slate-700 bg-slate-800 p-4">
          {editing === slot.id ? <form onSubmit={event => { event.preventDefault(); void run(async () => { await renameSlot(slot.id, name); setEditing(null); }); }} className="flex gap-2">
            <input aria-label="Name des Spielstands" value={name} maxLength={60} onChange={e => setName(e.target.value)} className="min-w-0 flex-1 rounded bg-slate-900 p-2 text-white" />
            <button disabled={busy || !name.trim()} className="rounded bg-blue-700 px-3 text-white">Speichern</button>
            <button type="button" onClick={() => setEditing(null)} className="text-slate-300">Abbrechen</button>
          </form> : <h3 className="font-bold text-white">{slot.name} {slot.id === activeId && <span className="ml-2 text-xs text-green-400">Aktiv</span>}</h3>}
          <p className="mt-1 text-xs text-slate-400">Tag {slot.day} · Insel {slot.seed}{slot.dead ? ' · Gestorben' : ''}</p>
          <p className="mt-1 text-xs text-slate-400">Gespeichert: {new Date(slot.updatedAt).toLocaleString('de-DE')}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <button disabled={busy} onClick={() => void run(() => loadSlot(slot.id))} className="rounded bg-blue-700 px-3 py-2 text-white disabled:opacity-50">Laden</button>
            <button disabled={busy} onClick={() => { setEditing(slot.id); setName(slot.name); }} className="rounded bg-slate-700 px-3 py-2 text-white">Umbenennen</button>
            <button disabled={busy} onClick={() => void run(() => exportSlot(slot.id))} className="rounded bg-slate-700 px-3 py-2 text-white">Exportieren</button>
            <button disabled={busy || slot.id === activeId} title={slot.id === activeId ? 'Zum Löschen zuerst einen anderen Spielstand laden.' : undefined} onClick={() => setDeleting(slot.id)} className="rounded px-3 py-2 text-red-300 disabled:opacity-40">Löschen</button>
          </div>
          {deleting === slot.id && <div className="mt-3 rounded border border-red-800 p-3 text-sm text-red-200">
            <p>„{slot.name}“ endgültig löschen?</p>
            <div className="mt-2 flex gap-4">
              <button disabled={busy} onClick={() => void run(async () => { await deleteSlot(slot.id); setDeleting(null); })}>Ja, löschen</button>
              <button disabled={busy} onClick={() => setDeleting(null)}>Abbrechen</button>
            </div>
          </div>}
        </article>)}
      </div>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Spielstanddatei importieren" onChange={event => {
        const file = event.target.files?.[0]; event.target.value = '';
        if (file) void run(() => importSlot(file));
      }} />
      <button disabled={busy} onClick={() => input.current?.click()} className="mt-4 w-full rounded-lg bg-slate-700 py-3 font-semibold text-white">Spielstand aus Datei importieren</button>
    </div>
  </div>;
}
