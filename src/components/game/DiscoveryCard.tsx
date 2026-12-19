import type { DiscoveryNotice } from '../../store/notificationStore';
import { getDiscoveryDetails, getDiscoveryRule, RESOURCE_NAMES } from '../../data/discoveries';
import ResourceIcon from './ResourceIcon';

export default function DiscoveryCard({ notice, archived = false, onClose }: {
  notice: DiscoveryNotice;
  archived?: boolean;
  onClose?: () => void;
}) {
  const rule = notice.kind === 'idea' ? getDiscoveryRule(notice.id) : undefined;
  const idea = rule ? getDiscoveryDetails(rule) : undefined;
  const material = notice.kind === 'material' ? notice.entry : undefined;
  if (!idea && !material) return null;

  const result = idea?.result ?? material!.resourceId;
  const label = idea
    ? `${archived ? '' : rule?.kind === 'build' ? 'Neuer ' : 'Neues '}${rule?.kind === 'build' ? 'Bauplan' : 'Rezept'}`
    : material?.source === 'crafted' ? 'Zum ersten Mal hergestellt' : 'Erster Fund';
  const parts = idea ? idea.materials.map(id => ({ id, label: RESOURCE_NAMES[id] ?? id })) : [];
  if (idea?.needsCuttingTool) parts.push({ id: 'flint_knife', label: 'Schneidwerkzeug' });
  if (rule?.station === 'workplace') parts.push({ id: 'arbeitsplatz', label: 'Arbeitsplatz' });
  if (rule?.station === 'fire') parts.push({ id: 'campfire', label: 'Brennendes Feuer' });

  return (
    <article className={`rounded-lg border border-l-[3px] bg-slate-950/95 p-3 ${idea ? 'border-amber-700/70 border-l-amber-400' : 'border-emerald-800/80 border-l-emerald-400'} ${archived ? '' : 'shadow-xl'}`}>
      <div className="flex items-start gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-slate-800 text-2xl">
          <ResourceIcon id={result} fallback={idea?.icon} size={36} />
        </div>
        <div className="min-w-0 flex-1">
          <div className={`text-xs font-semibold ${idea ? 'text-amber-300' : 'text-emerald-300'}`}>{label}</div>
          <h3 className="text-base font-semibold leading-snug text-slate-100">{idea?.name ?? RESOURCE_NAMES[result] ?? result}</h3>
          {(rule?.text || material?.text) && <p className="mt-1 text-xs leading-relaxed text-slate-300">{rule?.text ?? material?.text}</p>}
        </div>
        {onClose && <button type="button" className="pointer-events-auto -mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded text-slate-300 hover:bg-slate-800 hover:text-white" onClick={onClose} aria-label="Entdeckung schließen">×</button>}
      </div>
      {idea && (
        <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-slate-700/80 pt-2 text-[11px] text-slate-300">
          {parts.map(({ id, label }, index) => (
            <span key={id} className="inline-flex items-center gap-1">
              {index > 0 && <span aria-hidden="true" className="text-slate-400">+</span>}
              <ResourceIcon id={id} size={17} /> {label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1 font-semibold text-amber-200"><span aria-hidden="true">→</span>{idea.destination}</span>
        </div>
      )}
    </article>
  );
}
