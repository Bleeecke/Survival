import { useState } from 'react';
import type { InventoryItem } from '../../types/player';
import { dragType, grid, moveCell, equipDrop } from './PackActions';
import { RESOURCE_ICONS as ITEM_ICON } from '../../data/resourceIcons';
import ResourceIcon from './ResourceIcon';
import { itemCondition } from '../../services/game/inventory';
import { QUALITY_LABELS } from '../../data/craftingBalance';
import { usePlayerStore } from '../../store/playerStore';
import { useWorldStore } from '../../store/worldStore';
import { useGameStore } from '../../store/gameStore';
import type { PlayerStats } from '../../types';
import { calcWeight, MAX_CARRY_KG } from '../../data/weights';
import { getDefaultSlot } from './CharacterPanel';
import { FOOD_SPOIL_TIME } from '../../data/foodDecay';

// Items that can be used from the inventory
export const USABLE: Record<string, {
  label: string;
  color: string;
  effect: (s: PlayerStats) => Partial<PlayerStats>;
  tooltip: string;
}> = {
  food: {
    label: 'Essen',
    color: 'bg-green-700 hover:bg-green-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 25),
      thirst: Math.max(0, (s.thirst ?? 0) - 8),
    }),
    tooltip: 'Hunger -25, Durst -8',
  },
  cooked_food: {
    label: 'Essen',
    color: 'bg-green-700 hover:bg-green-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 55),
      health: Math.min(100, s.health + 15),
    }),
    tooltip: 'Hunger -55, Gesundheit +15',
  },
  water: {
    label: 'Trinken',
    color: 'bg-sky-700 hover:bg-sky-600',
    effect: s => ({
      thirst:  Math.max(0, (s.thirst ?? 0) - 30),
      stamina: Math.min(100, s.stamina + 10),
      temperature: (s.temperature ?? 50) > 55 ? Math.max(0, (s.temperature ?? 50) - 8) : s.temperature,
    }),
    tooltip: 'Durst -30, Ausdauer +10, Temperatur -8 (bei Hitze)',
  },
  coconut_water: {
    label: 'Trinken',
    color: 'bg-sky-700 hover:bg-sky-600',
    effect: s => ({
      thirst:  Math.max(0, (s.thirst ?? 0) - 20),
      stamina: Math.min(100, s.stamina + 8),
      temperature: (s.temperature ?? 50) > 55 ? Math.max(0, (s.temperature ?? 50) - 6) : s.temperature,
    }),
    tooltip: 'Durst -20, Ausdauer +8, Temperatur -6 (bei Hitze)',
  },
  cooked_fish_meal: {
    label: 'Essen',
    color: 'bg-green-700 hover:bg-green-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 70),
      health: Math.min(100, s.health + 20),
    }),
    tooltip: 'Hunger -70, Gesundheit +20',
  },
  mushroom: {
    label: 'Essen',
    color: 'bg-yellow-700 hover:bg-yellow-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 20),
      health: Math.min(100, s.health + 5),
    }),
    tooltip: 'Hunger -20, Gesundheit +5 (roh)',
  },
  cooked_mushroom: {
    label: 'Essen',
    color: 'bg-yellow-700 hover:bg-yellow-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 40),
      health: Math.min(100, s.health + 12),
    }),
    tooltip: 'Hunger -40, Gesundheit +12',
  },
  exotic_fruit: {
    label: 'Essen',
    color: 'bg-orange-700 hover:bg-orange-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 50),
      thirst: Math.max(0, (s.thirst ?? 0) - 15),
      stamina: Math.min(100, s.stamina + 20),
      health: Math.min(100, s.health + 8),
    }),
    tooltip: 'Hunger -50, Durst -15, Ausdauer +20, Gesundheit +8',
  },
  dew_water: {
    label: 'Trinken',
    color: 'bg-sky-700 hover:bg-sky-600',
    effect: s => ({
      thirst:  Math.max(0, (s.thirst ?? 0) - 10),
      stamina: Math.min(100, s.stamina + 3),
      temperature: (s.temperature ?? 50) > 55 ? Math.max(0, (s.temperature ?? 50) - 12) : s.temperature,
    }),
    tooltip: 'Durst -10, Ausdauer +3, Temperatur -12 (bei Hitze — frischer Morgentau)',
  },
  herbal_remedy: {
    label: 'Heilen',
    color: 'bg-emerald-700 hover:bg-emerald-600',
    effect: s => ({
      health: Math.min(100, s.health + 35),
      fatigue: Math.max(0, (s.fatigue ?? 0) - 10),
      poisonedUntil: 0,
      woundedUntil: 0,
    }),
    tooltip: 'Gesundheit +35, Müdigkeit -10, heilt Vergiftung & Wunde',
  },
  turtle_meat: {
    label: '⚠️ Roh essen',
    color: 'bg-red-800 hover:bg-red-700',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 30),
      poisonedUntil: Date.now() + 3 * 60_000,
      parasitesUntil: Math.random() < 0.35 ? Date.now() + 20 * 60_000 : s.parasitesUntil,
    }),
    tooltip: '⚠️ Hunger -30, Vergiftung + 35% Parasitenrisiko!',
  },
  cooked_turtle: {
    label: 'Essen',
    color: 'bg-green-700 hover:bg-green-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 65),
      health: Math.min(100, s.health + 20),
    }),
    tooltip: 'Hunger -65, Gesundheit +20',
  },
  crab_meat: {
    label: 'Essen',
    color: 'bg-orange-700 hover:bg-orange-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 20),
      health: Math.min(100, s.health + 3),
    }),
    tooltip: 'Hunger -20, Gesundheit +3 (roh)',
  },
  cooked_crab: {
    label: 'Essen',
    color: 'bg-orange-700 hover:bg-orange-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 55),
      health: Math.min(100, s.health + 18),
      stamina: Math.min(100, s.stamina + 15),
    }),
    tooltip: 'Hunger -55, Gesundheit +18, Ausdauer +15',
  },
  boar_meat: {
    label: '⚠️ Roh essen',
    color: 'bg-red-800 hover:bg-red-700',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 30),
      poisonedUntil: Date.now() + 3 * 60_000,
      parasitesUntil: Math.random() < 0.35 ? Date.now() + 20 * 60_000 : s.parasitesUntil,
    }),
    tooltip: '⚠️ Hunger -30, Vergiftung + 35% Parasitenrisiko!',
  },
  bandage: {
    label: '🩹 Anlegen',
    color: 'bg-rose-700 hover:bg-rose-600',
    effect: s => ({
      bleedingUntil: 0,
      woundedUntil:  0,
      health: Math.min(100, s.health + 5),
    }),
    tooltip: 'Stoppt Blutung & heilt Wunde',
  },
  fever_tea: {
    label: 'Trinken',
    color: 'bg-teal-700 hover:bg-teal-600',
    effect: s => ({
      health: Math.min(100, s.health + 10),
      coldUntil:  0,
      feverUntil: 0,
    }),
    tooltip: 'Heilt Erkältung & Fieber',
  },
  antiparasitic: {
    label: 'Einnehmen',
    color: 'bg-purple-700 hover:bg-purple-600',
    effect: s => ({
      parasitesUntil: 0,
      health: Math.min(100, s.health + 5),
    }),
    tooltip: 'Heilt Parasiten',
  },
  cooked_boar: {
    label: 'Essen',
    color: 'bg-red-700 hover:bg-red-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 55),
      health: Math.min(100, s.health + 15),
      stamina: Math.min(100, s.stamina + 20),
    }),
    tooltip: 'Hunger -55, Gesundheit +15, Ausdauer +20',
  },
  smoked_meat: {
    label: 'Essen',
    color: 'bg-amber-800 hover:bg-amber-700',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 45),
      health: Math.min(100, s.health + 10),
      stamina: Math.min(100, s.stamina + 15),
    }),
    tooltip: 'Hunger -45, Gesundheit +10, Ausdauer +15',
  },
  dried_fish: {
    label: 'Essen',
    color: 'bg-blue-700 hover:bg-blue-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 35),
      health: Math.min(100, s.health + 8),
      stamina: Math.min(100, s.stamina + 10),
    }),
    tooltip: 'Hunger -35, Gesundheit +8, Ausdauer +10',
  },
  dried_fruit: {
    label: 'Essen',
    color: 'bg-orange-700 hover:bg-orange-600',
    effect: s => ({
      hunger: Math.max(0, s.hunger - 25),
      health: Math.min(100, s.health + 5),
    }),
    tooltip: 'Hunger -25, Gesundheit +5',
  },
};

const ITEM_NAMES: Record<string, string> = {
  wood: 'Holz', stone: 'Stein', food: 'Beeren', water: 'Wasser',
  sticks: 'Äste', pebbles: 'Bruchstein', spring: 'Quelle',
  rope: 'Seil', plank: 'Holzbretter', iron_ore: 'Eisenerz', iron_bar: 'Eisenbarren',
  // New resources
  flint: 'Feuerstein', driftwood: 'Treibholz', shells: 'Muscheln',
  palm_leaf: 'Palmenblatt', herbs: 'Kräuter', fiber: 'Fasern',
  coconut: 'Kokosnuss', coconut_shell: 'Kokosschale',
  mushroom: 'Pilze', exotic_fruit: 'Exotische Frucht', vine: 'Lianen',
  // Tools
  flint_knife: 'Feuersteinmesser',
  stone_axe: 'Steinaxt', stone_pickaxe: 'Steinspitzhacke', stone_spear: 'Steinspeer',
  improved_axe: 'Verbesserte Axt', improved_pickaxe: 'Verbesserte Spitzhacke',
  fishing_rod: 'Angelrute', torch: 'Fackel',
  iron_axe: 'Eisenaxt', iron_pickaxe: 'Eisenspitzhacke',
  // Consumables
  turtle_meat: 'Schildkrötenfleisch', turtle_shell: 'Schildkrötenpanzer', cooked_turtle: 'Gek. Schildkröte',
  crab_meat: 'Krabbenfleisch', cooked_crab: 'Gek. Krabbe',
  boar_meat: 'Wildschweinfleisch', cooked_boar: 'Gek. Wildschwein',
  cooked_food: 'Gekochtes Essen', water_container: 'Wassercontainer', coconut_water: 'Kokoswasser',
  fever_tea: 'Fiebertee', antiparasitic: 'Parasitenmedizin', bandage: 'Verband',
  bone: 'Knochen', hide: 'Tierhaut', fat: 'Tierfett',
  obsidian: 'Obsidian', granite: 'Granit',
  sharp_flint: 'Gesp. Feuerstein', hardened_stick: 'Gehärt. Ast', dew_water: 'Tauschale',
  smoked_meat: 'Geräuch. Fleisch', dried_fish: 'Getr. Fisch', dried_fruit: 'Getr. Frucht',
  cooked_fish_meal: 'Gebratener Fisch', herbal_remedy: 'Kräutermittel',
  cooked_mushroom: 'Geb. Pilze', fish: 'Fisch',
  // Structures
  palm_tree: 'Palme', campfire: 'Lagerfeuer', palm_shelter: 'Palmendach',
  wooden_shelter: 'Holzunterkunft', workbench: 'Werkbank',
  log_cabin: 'Blockhütte', bed: 'Bett', farm_plot: 'Ackerbeet', furnace: 'Schmelzofen',
  storage_box: 'Lagerbox',
};

const PASSIVE_DESC: Record<string, string> = {
  // Tools
  flint_knife:      'Werkzeug – Fasern sammeln & bessere Erträge',
  stone_axe:        'Werkzeug – schnelleres Holzfällen',
  stone_pickaxe:    'Werkzeug – schnellerer Steinabbau',
  stone_spear:      'Waffe – Jagd und Verteidigung',
  improved_axe:     'Werkzeug – 4× Holz-Ertrag',
  improved_pickaxe: 'Werkzeug – 4× Stein-Ertrag',
  iron_axe:         'Werkzeug – 5× Holz-Ertrag',
  iron_pickaxe:     'Werkzeug – 5× Stein-Ertrag',
  fishing_rod:      'Werkzeug – Fischen an Gewässern',
  torch:            'Erhöht Sichtweite in der Nacht',
  storage_box:      'Struktur – lagert bis 150 kg; mit F öffnen',
  // Materials
  turtle_shell: 'Material – Wasserbehälter & Crafting',
  bone: 'Material – Werkzeuge & Nadeln',
  hide: 'Material – Kleidung & Leder',
  fat: 'Material – Fackel & Schmiermittel',
  wood: 'Material', stone: 'Material', sticks: 'Material', pebbles: 'Material',
  rope: 'Material', plank: 'Material', iron_ore: 'Erz',
  iron_bar: 'Material', flint: 'Material', driftwood: 'Material',
  shells: 'Material', palm_leaf: 'Material', herbs: 'Heilkraut – roh nutzbar',
  fiber: 'Material', vine: 'Material', mushroom: 'Nahrung – roh nutzbar',
};

export default function InventoryPanel({close}:{close:()=>void}) {
  const inventory      = usePlayerStore(s => s.player.inventory);
  const equipment      = usePlayerStore(s => s.player.equipment);
  const stats          = usePlayerStore(s => s.player.stats);
  const updateStats    = usePlayerStore(s => s.updateStats);
  const equip          = usePlayerStore(s => s.equip);

  const elapsedTime = useGameStore(s => s.elapsedTime);
  const dropItem   = useWorldStore(s => s.dropItem);

  const currentWeight = calcWeight(inventory.items);
  const weightPct     = Math.min(100, (currentWeight / MAX_CARRY_KG) * 100);
  const weightFull    = currentWeight >= MAX_CARRY_KG * 0.95;
  const weightWarn    = currentWeight >= MAX_CARRY_KG * 0.80;

  function handleDrop(item: typeof inventory.items[number]) {
    const current = usePlayerStore.getState().player;
    const index = current.inventory.items.findIndex(i => i.id === item.id);
    const selected = current.inventory.items[index];
    if (!selected) return;
    const placed = dropItem(selected.resourceId, selected.quantity, current.x, current.y, itemCondition(selected));
    if (placed) usePlayerStore.getState().removeFromInventory(index, selected.quantity);
  }

  const FOOD_IDS = new Set([
    'food', 'cooked_food', 'cooked_fish_meal', 'mushroom', 'cooked_mushroom',
    'exotic_fruit', 'turtle_meat', 'cooked_turtle', 'crab_meat', 'cooked_crab',
    'boar_meat', 'cooked_boar',
  ]);

  function useItem(item:InventoryItem) {
    const {resourceId} = item;
    const def = USABLE[resourceId];
    if (!def) return;
    if (FOOD_IDS.has(resourceId) && stats.hunger <= 0) return; // satt
    const newStats = def.effect(stats);
    updateStats(newStats);
    usePlayerStore.getState().removeFromInventory(inventory.items.indexOf(item), 1);
  }

  const [selected, select] = useState('');
  const [hover, setHover] = useState('');
  const item = inventory.items.find(i=>i.id===selected) ?? inventory.items.find(i=>i.id===hover);
  const usable = item && USABLE[item.resourceId];
  const target = item && getDefaultSlot(item.resourceId,equipment);
  const age = item?.addedAt === undefined ? 0 : (elapsedTime-item.addedAt)/(FOOD_SPOIL_TIME[item.resourceId] || Infinity);
  function primary(i: InventoryItem) {
    if (USABLE[i.resourceId]) useItem(i);
    else {
      const slot = getDefaultSlot(i.resourceId,equipment);
      if (slot) equip(slot,i.resourceId,i.id);
    }
    select('');
  }
  const slots = [['rightHand','Rechte Hand'],['leftHand','Linke Hand'],['feet','Füße'],['head','Kopf'],['chest','Oberkörper'],['legs','Beine']] as const;
  const name = (id:string)=>ITEM_NAMES[id] ?? id.replaceAll('_',' ');
  return <section className="island-pack" aria-label="Inventar" onMouseLeave={()=>setHover('')}>
    <button className="close-pack" onClick={close} aria-label="Inventar schließen">×</button>
    <h2>Inventar</h2>
    <div className="gear">
      {slots.map(([slot,label])=>{
        const held = equipment[slot];
        const takeOff = ()=>usePlayerStore.getState().unequip(slot);
        return <button key={slot} className="socket" aria-label={label}
          title={label+(held ? ' · '+name(held.resourceId)+' · Abnehmen' : '')}
          onClick={takeOff} onContextMenu={e=>{e.preventDefault();takeOff()}}
          onDragOver={e=>e.preventDefault()} onDrop={e=>equipDrop(e,slot)}>
          {held ? <ResourceIcon id={held.resourceId} size={64}/> : <span className="rose">✧</span>}
        </button>
      })}
    </div>
    {equipment.rightHand && <div className="hand-tool"><ResourceIcon id={equipment.rightHand.resourceId} size={64}/></div>}
    <h3>Rucksack</h3>
    <div className="pack-grid" onMouseLeave={()=>setHover('')}>
      {grid(inventory.items,inventory.maxSlots).map((i,n)=>
        <button key={n} className="socket" aria-label={i ? name(i.resourceId)+' ×'+i.quantity : 'Platz '+(n+1)}
          aria-pressed={!!i && selected===i.id} draggable={!!i}
          onDragStart={e=>{if(i)e.dataTransfer.setData(dragType,i.id);select('');setHover('')}}
          onDragOver={e=>e.preventDefault()} onDrop={e=>moveCell(e,n)}
          onMouseEnter={()=>setHover(i?.id ?? '')} onFocus={()=>setHover(i?.id ?? '')}
          onClick={()=>select(i && selected!==i.id ? i.id : '')}
          onContextMenu={e=>{e.preventDefault();if(i)primary(i)}}>
          {i && <><ResourceIcon id={i.resourceId} size={68} fallback={ITEM_ICON[i.resourceId]} />
            <small>{i.quantity}</small></>}
        </button>)}
    </div>
    <footer style={{color:weightFull?'#ff785f':weightWarn?'#ffb25d':undefined}}>
      <span>Traglast</span><span>{currentWeight.toFixed(1).replace('.',',')} / {MAX_CARRY_KG} kg</span>
      <div><i style={{width:weightPct+'%'}}/></div>
    </footer>
    {item && <div className="item-note" style={{pointerEvents:selected?'auto':'none'}}>
      <strong>{name(item.resourceId)} ×{item.quantity}</strong>
      <p>{usable?.tooltip ?? PASSIVE_DESC[item.resourceId] ?? 'Material'}</p>
      {item.quality && <p>{QUALITY_LABELS[item.quality]} · {item.durability}/{item.maxDurability}</p>}
      {item.addedAt!==undefined && FOOD_SPOIL_TIME[item.resourceId] && <p>{age>.75?'Fast verdorben':age>.4?'Alt':'Frisch'}</p>}
      {selected ? <div>
        {usable && <button onClick={()=>{useItem(item);select('')}}>{usable.label}</button>}
        {target && <button onClick={()=>{equip(target,item.resourceId,item.id);select('')}}>Anlegen</button>}
        <button onClick={()=>{handleDrop(item);select('')}}>Ablegen</button>
        <button onClick={()=>select('')}>×</button>
      </div> : <p>{usable || target ? 'Rechtsklick · '+(usable?.label ?? 'Anlegen') : 'Klick · Aktionen'}</p>}
    </div>}
  </section>;
}
