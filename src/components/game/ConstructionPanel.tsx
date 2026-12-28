import { useState } from 'react';
import { useWorldStore } from '../../store/worldStore';
import { usePlayerStore } from '../../store/playerStore';
import { useGameStore } from '../../store/gameStore';
import { useCraftingStore } from '../../store/craftingStore';
import { getBuildDefinition } from '../../data/buildDefinitions';
import { MOVABLE_BUILDS, UPGRADES } from '../../data/construction';
import { abandonSite, expansionTarget, knownBuild, planConstruction, SITE_OUT_OF_REACH, supplySite, toggleReservation, withinBuildReach } from '../../services/game/ConstructionSystem';
import resources from '../../data/json/resources.json';
import { SKILL_LABELS } from '../../types/skills';
import type { ConstructionSite } from '../../types/world';
import ResourceIcon from './ResourceIcon';

const names = Object.fromEntries(resources.map(r => [r.id, r.name]));
const button = 'rounded bg-slate-700 px-2.5 py-1.5 hover:bg-slate-600 disabled:opacity-40';
export default function ConstructionPanel() {
  const [open, setOpen] = useState(false);
  const world = useWorldStore(s => s.world);
  const x = usePlayerStore(s => s.player.x);
  const y = usePlayerStore(s => s.player.y);
  usePlayerStore(s => s.knowledge);
  const selected = useGameStore(s => s.constructionSelected);
  const message = useCraftingStore(s => s.message);
  if (!world) return null;
  const sites = world.constructionSites ?? [];
  const site = sites.find(s => s.id === selected);
  const structure = world.structures.find(s => s.id === selected);
  const nearby = world.structures.filter(s => s.id === selected || (Math.abs(s.x - x) <= 4 && Math.abs(s.y - y) <= 4));
  const report = (reason: string | null, success: string) => useCraftingStore.setState({ message: reason ?? success });
  const upgrade = structure ? UPGRADES[structure.type] : undefined;
  const close = () => { setOpen(false); useGameStore.setState({ constructionSelected: null }); };
  return <aside className="absolute right-2 top-28 z-30 w-72 text-xs text-slate-100 pointer-events-auto">
    <button className={`${button} float-right`} onClick={() => (open || selected) ? close() : setOpen(true)}>Bauen & Lager ({sites.length})</button>
    {(open || selected) && <div className="clear-both mt-9 max-h-[60vh] overflow-y-auto rounded-lg border border-slate-600 bg-slate-900/95 p-3 space-y-2">
      {!site && <div className="flex justify-between gap-2"><strong>{structure ? getBuildDefinition(structure.type)?.name ?? structure.type : 'Baustellen & Lager'}</strong><button aria-label="Baufenster schließen" onClick={close}>×</button></div>}
      {!site && !structure && <div className="flex flex-wrap gap-1">
        {[...sites.map(s => ({ id:s.id, name:getBuildDefinition(s.target)?.name })), ...nearby.map(s => ({ id:s.id, name:getBuildDefinition(s.type)?.name }))].map(s => <button key={s.id} className={button} onClick={() => useGameStore.setState({ constructionSelected:s.id })}>{s.name}</button>)}
        {sites.length === 0 && nearby.length === 0 && <p className="text-slate-300">Keine Baustelle oder Einrichtung in der Auswahl.</p>}
      </div>}
      {site && <SiteActions key={site.id} site={site} reserved={world.buildReservations?.some(r => r.ownerId === site.id) ?? false} onClose={close} />}
      {structure && <>
        {upgrade && knownBuild(upgrade.target) && <div className="group relative inline-block">
          <button className={button} aria-describedby="expansion-details" onClick={() => {
            const reason = planConstruction(upgrade.target, structure.x, structure.y, structure.id);
            report(reason, 'Ausbau geplant.');
            if (!reason) useGameStore.setState({ constructionSelected: useWorldStore.getState().world?.constructionSites?.at(-1)?.id ?? null });
          }}>Ausbauen</button>
          <div id="expansion-details" role="tooltip" className="hidden group-hover:block group-focus-within:block rounded border border-slate-500 bg-slate-800 p-2 mt-1 space-y-1">
            <strong>{getBuildDefinition(upgrade.target)?.name}</strong>
            <p>Benötigt: {upgrade.materials.map(m => String(m.amount)+' '+(names[m.item] ?? m.item)).join(', ')}</p>
            <p>{getBuildDefinition(upgrade.target)?.requiredTools.map(t => t === 'any_axe' ? 'Eine Axt' : names[t] ?? t).join(', ') || 'Kein Werkzeug erforderlich'}</p>
            <p>{getBuildDefinition(upgrade.target)?.requiredSkills.map(s => SKILL_LABELS[s.skill]+' Stufe '+s.level).join(', ')}</p>
          </div>
        </div>}
        {MOVABLE_BUILDS.has(structure.type) && <button className={button} onClick={() => { useGameStore.getState().enterPlacementMode(structure.type, structure.id); setOpen(false); useGameStore.setState({ constructionSelected: null }); }}>Versetzen: Ziel auswählen</button>}
        {structure.type === 'campfire' && (structure.fuel ?? 0) > 0 && <button className={button} onClick={() => {
          useWorldStore.getState().updateStructure(structure.id, { fuel: 0, coldFuel: (structure.coldFuel ?? 0) + (structure.fuel ?? 0), coolingUntil: useGameStore.getState().elapsedTime + 5000 });
          report(null, 'Feuer gelöscht. Fünf Sekunden abkühlen lassen; Restbrennstoff bleibt erhalten.');
        }}>Feuer löschen</button>}
        {structure.type === 'campfire' && (structure.coldFuel ?? 0) > 0 && <button className={button} onClick={() => useWorldStore.getState().updateStructure(structure.id, { fuel: (structure.fuel ?? 0) + structure.coldFuel!, coldFuel: 0 })}>Restbrennstoff wieder entzünden</button>}
      </>}
      {structure && (world.buildReservations?.some(r => r.ownerId === structure.id) || expansionTarget(structure.type)) && <button className={button} onClick={() => report(toggleReservation(structure.id), 'Ausbaureservierung geändert.')}>{world.buildReservations?.some(r => r.ownerId === structure.id) ? 'Ausbaufläche freigeben' : 'Ausbaufläche reservieren'}</button>}
      {structure && message && <p role="status" className="text-amber-200">{message}</p>}
    </div>}
  </aside>;
}

function SiteActions({ site, reserved, onClose }: { site: ConstructionSite; reserved: boolean; onClose: () => void }) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const job = useCraftingStore(s => s.job);
  const active = job?.building?.siteId === site.id;
  const inReach = withinBuildReach(site.x, site.y, site.width);
  const visibleFeedback = feedback === SITE_OUT_OF_REACH && inReach && site.phase === 'build' ? null : feedback;
  const canReserve = reserved || !!expansionTarget(site.target);
  const buildLabel = active ? (site.phase === 'carry' ? 'Ablegen' : 'Pausieren')
    : site.phase === 'carry' ? 'Tragen' : site.phase === 'pack' ? 'Abbauen' : 'Bauen';

  function work() {
    const craft = useCraftingStore.getState();
    if (active) { craft.cancel(); setFeedback(null); }
    else setFeedback(craft.resumeBuild(site.id) ? null : useCraftingStore.getState().message);
  }

  function abandon() {
    const question = site.completed > 0 ? 'Baustelle abbrechen? Die Hälfte des zugewiesenen Materials bleibt am Bauplatz.'
      : 'Baustelle abbrechen? Zugewiesenes Material bleibt am Bauplatz.';
    if (!window.confirm(question)) return;
    if (active) useCraftingStore.getState().cancel();
    const reason = abandonSite(site.id);
    if (reason) setFeedback(reason);
    else onClose();
  }

  return <section aria-label="Baustelle" className="space-y-2">
    <div className="flex items-start gap-2">
      <strong className="flex-1 text-sm">{getBuildDefinition(site.target)?.name ?? site.target}</strong>
      {canReserve && <details className="relative">
        <summary aria-label="Weitere Bauoptionen" className="cursor-pointer list-none px-1 text-slate-300 hover:text-white">⋯</summary>
        <button className={`${button} absolute right-0 z-10 mt-1 whitespace-nowrap shadow-lg`} onClick={() => setFeedback(toggleReservation(site.id))}>
          {reserved ? 'Ausbaufläche freigeben' : 'Ausbaufläche reservieren'}
        </button>
      </details>}
      <button aria-label="Baufenster schließen" className="px-1 text-slate-300 hover:text-white" onClick={onClose}>×</button>
    </div>

    {!site.supplied && <ul aria-label="Benötigtes Material" className="flex flex-wrap gap-x-3 gap-y-1 text-slate-300">
      {site.materials.map(m => <li key={m.item} className="inline-flex items-center gap-1">
        <ResourceIcon id={m.item} size={16} /> {names[m.item] ?? m.item} <span className="tabular-nums">{site.delivered?.[m.item] ?? 0}/{m.amount}</span>
      </li>)}
    </ul>}
    {site.phase === 'carry' && <p className="text-slate-300">{active ? 'Zum Bauplatz tragen.' : 'Transportgut aufnehmen.'}</p>}
    {site.phase !== 'carry' && (active || site.completed > 0) && <progress className="block h-1.5 w-full accent-amber-400" aria-label="Baufortschritt" value={site.completed} max={site.work} />}

    <div className="flex flex-wrap gap-1.5">
      {site.materials.length > 0 && <button className={button} disabled={site.supplied || active} onClick={() => setFeedback(supplySite(site.id))}>Zuweisen</button>}
      <button className="rounded bg-amber-700 px-2.5 py-1.5 font-semibold hover:bg-amber-600 disabled:opacity-40" disabled={!!job && !active} onClick={work}>{buildLabel}</button>
      {!site.cargo && <button className="rounded px-2 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white" onClick={abandon}>Abbrechen</button>}
    </div>
    {visibleFeedback && <p role="status" className="text-amber-200">{visibleFeedback}</p>}
  </section>;
}
