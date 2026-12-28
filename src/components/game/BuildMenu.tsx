import { buildBlockReason, buildDuration, buildMaterialQuantity } from '../../services/game/BuildingSystem';
import { useWorldStore } from '../../store/worldStore';
import { craftingSystem } from '../../services/game/CraftingSystem';
import { useState } from 'react';
import {
  BUILD_DEFINITIONS, BUILD_CATEGORY_LABELS,
  type BuildDefinition, type BuildCategory,
} from '../../data/buildDefinitions';
import { KNOWLEDGE_LABELS } from '../../data/knowledge';
import { SKILL_LABELS } from '../../types/skills';
import { usePlayerStore } from '../../store/playerStore';
import { useGameStore } from '../../store/gameStore';
import { isBuildDiscovered, RESOURCE_NAMES } from '../../data/discoveries';
import { useJournalStore } from '../../store/journalStore';
import ConstructionPanel from './ConstructionPanel';
import { buildWidth } from '../../data/construction';
import './BuildMenu.css';
import ResourceIcon from './ResourceIcon';

// ── item name lookup ────────────────────────────────────────────────
const ITEM_NAMES: Record<string, string> = {
  sticks: 'Äste', pebbles: 'Bruchstein', wood: 'Holz', stone: 'Stein',
  rope: 'Seil', plank: 'Holzbretter', vine: 'Lianen', palm_leaf: 'Palmblatt',
  fiber: 'Fasern', coconut_shell: 'Kokosschale', coconut: 'Kokosnuss',
  tree_resin: 'Baumharz', granite: 'Granit', iron_ore: 'Eisenerz',
  fish: 'Fisch', boar_meat: 'Wildschweinfleisch',
  exotic_fruit: 'Exotische Frucht', herbs: 'Kräuter',
  stone_axe: 'Steinaxt', stone_pickaxe: 'Steinspitzhacke',
};

const TOOL_LABELS: Record<string, string> = {
  stone_axe: 'Steinaxt', stone_pickaxe: 'Steinspitzhacke', any_axe: 'Eine Axt',
};

const CATEGORY_ORDER: BuildCategory[] = [
  'survival', 'fire', 'shelter', 'storage', 'water', 'food', 'workstation', 'hunting', 'medicine',
];

export default function BuildMenu({close,keepOpen}:{close:()=>void;keepOpen:()=>void}) {
  const [category,setCategory]=useState<BuildCategory | 'all'>('all');
  const [choice,setChoice]=useState('');
  const [camp,setCamp]=useState(false);
  const selected=useGameStore(s=>s.constructionSelected);
  const sites=useWorldStore(s=>s.world?.constructionSites?.length ?? 0);
  const materials=usePlayerStore(s=>s.knownMaterials);
  const knowledge=usePlayerStore(s=>s.knowledge);
  const progress=useJournalStore(s=>s.discoveryProgress);
  const free=useGameStore(s=>s.freeCraft);
  const plans=BUILD_DEFINITIONS.filter(d=>free || isBuildDiscovered(d,materials,knowledge,progress));
  const groups=CATEGORY_ORDER.filter(c=>plans.some(d=>d.category===c));
  const visible=plans.filter(d=>category==='all'||d.category===category);
  const plan=visible.find(d=>d.id===choice) ?? visible[0];
  const managing=camp || !!selected;
  function switchTab(value:boolean){
    keepOpen();
    useGameStore.setState({constructionSelected:null});
    setCamp(value);
  }
  return <aside className="build-book" aria-label="Bauen">
    <header><ResourceIcon id="build" size={44}/><h2>Bauen</h2>
      <button aria-label="Baufenster schließen" onClick={close}>×</button></header>
    <nav>
      <button aria-pressed={!managing} onClick={()=>switchTab(false)}>Baupläne</button>
      <button aria-pressed={managing} onClick={()=>switchTab(true)}>Lager & Baustellen{sites>0?' · '+sites:''}</button>
    </nav>
    <div className="build-scroll">
      {managing ? <ConstructionPanel back={()=>switchTab(true)}/> : !plans.length ?
        <p>Sammle Äste, Steine und Palmblätter, um erste Baupläne zu entdecken.</p> : <>
        <div className="build-filters">
          <button aria-pressed={category==='all'} onClick={()=>setCategory('all')}>Alle</button>
          {groups.map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{BUILD_CATEGORY_LABELS[c].label}</button>)}
        </div>
        <div className="build-grid">
          {visible.map(d=><button key={d.id} title={d.name} aria-label={d.name} aria-pressed={d===plan} onClick={()=>setChoice(d.id)}>
            <ResourceIcon id={d.id} size={49} fallback={d.icon}/>
          </button>)}
        </div>
        {plan && <Blueprint def={plan}/>}
      </>}
    </div>
  </aside>;
}

function Blueprint({def}:{def:BuildDefinition}){
  const inventory=usePlayerStore(s=>s.player.inventory);
  const knowledge=usePlayerStore(s=>s.knowledge);
  const skills=usePlayerStore(s=>s.player.skills);
  const free=useGameStore(s=>s.freeCraft);
  usePlayerStore(s=>s.player.equipment);
  usePlayerStore(s=>s.player.x);
  usePlayerStore(s=>s.player.y);
  useWorldStore(s=>s.world?.structures);
  useWorldStore(s=>s.world?.droppedItems);
  const ready=free || !buildBlockReason(def.id);
  return <article>
    <div className="build-title"><ResourceIcon id={def.id} size={76} fallback={def.icon}/>
      <div><h3>{def.name}</h3><small>{Math.ceil(buildDuration(def.id)/1000)} s · {buildWidth(def.id)} {buildWidth(def.id)===1?'Feld':'Felder'}</small></div>
    </div>
    <p>{def.description}</p>
    {!free && <>
      <h4>Baumaterial</h4>
      {def.requiredMaterials.map(m=>{
        const have=buildMaterialQuantity(m.item);
        return <div key={m.item} className="build-line"><ResourceIcon id={m.item} size={28}/>
          {RESOURCE_NAMES[m.item] ?? ITEM_NAMES[m.item] ?? m.item}
          <b className={have>=m.amount?'enough':'needed'}>{have} / {m.amount}</b></div>;
      })}
      <small>Rucksack und Vorräte im Umkreis von drei Feldern</small>
      {def.requiredTools.map(t=><p key={t} className={craftingSystem.hasRequiredTool({requiresTool:t},inventory)?'enough':'needed'}>{TOOL_LABELS[t] ?? RESOURCE_NAMES[t] ?? t}</p>)}
      {def.requiredSkills.filter(r=>skills[r.skill].level<r.level).map(r=><p className="needed" key={r.skill}>{SKILL_LABELS[r.skill]} Stufe {r.level} fehlt</p>)}
      {def.requiredKnowledge.filter(k=>!knowledge[k]).map(k=><p className="needed" key={k}>{KNOWLEDGE_LABELS[k]} fehlt</p>)}
    </>}
    {def.placementRules?.requiresNearbyFire && <p>Benötigt ein brennendes Feuer in der Nähe.</p>}
    {def.placementRules?.requiresOpenSky && <p>Nur unter freiem Himmel.</p>}
    <button className="build-primary" onClick={()=>useGameStore.getState().enterPlacementMode(def.id)}>Bauplatz wählen</button>
    <small>{ready?'Baubeginn möglich.':'Du kannst schon planen und Fehlendes später ergänzen.'}</small>
  </article>;
}
