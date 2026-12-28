import ResourceIcon from './ResourceIcon';
import { usePlayerStore } from '../../store/playerStore';
import { SKILL_IDS, SKILL_LABELS, SKILL_DESCRIPTIONS, DEFAULT_SKILLS } from '../../types/skills';

const SKILL_ICONS: Record<string, string> = {
  survival:'campfire', crafting:'build', building:'palm_shelter', naturelore:'herbs',
  hunting:'stone_spear', cooking:'cooked_boar', medicine:'bandage', body:'equipment',
};

function levelLabel(level: number): string {
  if (level <= 2) return 'Anfänger';
  if (level <= 4) return 'Lehrling';
  if (level <= 6) return 'Geübt';
  if (level <= 8) return 'Erfahren';
  if (level <= 9) return 'Experte';
  return 'Meister';
}

function levelColor(level: number): string {
  if (level <= 2) return 'text-slate-400';
  if (level <= 4) return 'text-green-400';
  if (level <= 6) return 'text-blue-400';
  if (level <= 8) return 'text-purple-400';
  return 'text-amber-400';
}

function barColor(level: number): string {
  if (level <= 2) return 'bg-slate-400';
  if (level <= 4) return 'bg-green-500';
  if (level <= 6) return 'bg-blue-500';
  if (level <= 8) return 'bg-purple-500';
  return 'bg-amber-500';
}

export default function SkillsBar() {
  const skills = usePlayerStore(s => s.player.skills ?? DEFAULT_SKILLS);

  const rows = [SKILL_IDS];

  return (
    <details className="space-y-1.5 select-none">
      <summary className="cursor-pointer text-amber-100 text-xs uppercase tracking-widest">Fähigkeiten</summary>
      {rows.map((row, ri) => (
        <div key={ri} className="grid grid-cols-2 gap-x-4 gap-y-2">
          {row.map(id => {
            const skill = skills[id];
            const xpNeeded = skill.level * 20;
            const pct = Math.min(100, (skill.xp / xpNeeded) * 100);
            return (
              <div key={id} title={`${SKILL_DESCRIPTIONS[id]} · ${skill.xp}/${xpNeeded} XP · ${["crafting", "building", "survival", "cooking", "medicine", "hunting"].includes(id) ? Math.min(45, (skill.level - 1) * 5) + "% kürzere zugeordnete Herstellungszeit" : "Erfahrung durch passende Tätigkeiten"}`} className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1">
                  <ResourceIcon id={SKILL_ICONS[id]} size={18} />
                  <span className="text-slate-300 truncate leading-none" style={{ fontSize: 11 }}>
                    {SKILL_LABELS[id].split(' ')[0]}
                  </span>
                  <span className={`ml-auto font-bold leading-none ${levelColor(skill.level)}`} style={{ fontSize: 11 }}>
                    {skill.level}
                  </span>
                </div>
                <span className={`leading-none ${levelColor(skill.level)}`} style={{ fontSize: 10 }}>
                  {levelLabel(skill.level)}
                </span>
                <div className="w-full bg-slate-700 rounded-full overflow-hidden" style={{ height: 3 }}>
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barColor(skill.level)}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </details>
  );
}
