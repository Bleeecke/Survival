import { useState } from 'react';
import { RESOURCE_ICONS } from '../../data/resourceIcons';

const sheets = {
  dock: ['inventory','stone_axe','journal','build','compass','equipment'],
  tools: ['flint_knife','stone_pickaxe','torch','fishing_rod','obsidian_blade','iron_axe','iron_pickaxe','stone_spear',
    'rope','plank','iron_bar','water','cooked_boar','cooked_fish_meal','bandage','herbal_remedy'],
  'flora/items': ['coconut','sticks','pebbles','flint','palm_leaf','wood','shells','fiber','fern','berry_bush',
    'mushroom','herbs','granite','iron_ore','obsidian','coconut_shell'],
  supplies: ['food','exotic_fruit','shells','wood','water','rope','shelter','pouch','boar_meat'],
  camp: ['palm_shelter','arbeitsplatz','campfire','sleeping_spot','storage_box','water_container','log_cabin','drying_rack','farm_plot'],
};
const aliases: Record<string,string> = {
  wooden_shelter:'log_cabin', bed:'sleeping_spot', smoking_rack:'drying_rack', furnace:'campfire', herb_drying_rack:'drying_rack', snare_trap:'rope',
  turtle_meat:'boar_meat', crab_meat:'boar_meat', dew_water:'water', water_container:'water',
  stone:'granite', improved_axe:'stone_axe', improved_pickaxe:'stone_pickaxe', sharp_flint:'flint',
  hardened_stick:'sticks', smoked_meat:'cooked_boar', dried_fish:'cooked_fish_meal', workbench:'arbeitsplatz',
  antiparasitic:'herbal_remedy', fever_tea:'herbal_remedy', coconut_water:'water', granite_campfire:'campfire',
};
const cells = new Map<string,{url:string;position:string;scale:string}>();
for (const [sheet,ids] of Object.entries(sheets)) {
  const count = ids.length>9 ? 4 : 3;
  ids.forEach((id,index) => cells.set(id,{
    url:'url(./island/'+sheet+'.webp)', scale:count*100+'%',
    position:(index%count)*100/(count-1)+'% '+Math.floor(index/count)*100/(count-1)+'%',
  }));
}

const ART_ICONS = new Set(['flint', 'pebbles', 'sticks', 'fiber', 'coconut', 'herbs']);
const PNG_ICONS = new Set(['palm_leaf', 'vine', 'arbeitsplatz', 'palm_shelter', 'campfire']);

/** Decorative: the adjacent item/recipe name supplies the accessible label. */
export default function ResourceIcon({ id, fallback, size = 24 }: { id: string; fallback?: string; size?: number }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const cell = cells.get(aliases[id] ?? id);
  if (cell) return <span aria-hidden="true" className="island-icon" style={{
    width:size, height:size, backgroundImage:cell.url, backgroundPosition:cell.position, backgroundSize:cell.scale,
  }} />;
  const src = `${import.meta.env.BASE_URL}art/${id}.${PNG_ICONS.has(id) ? 'png' : 'svg'}`;
  const symbol = fallback || RESOURCE_ICONS[id] || '📦';

  return (ART_ICONS.has(id) || PNG_ICONS.has(id)) && failedSrc !== src
    ? <img src={src} alt="" aria-hidden="true" width={size} height={size} className="inline-block shrink-0 object-contain align-middle" draggable={false} onError={() => setFailedSrc(src)} />
    : <span aria-hidden="true">{symbol}</span>;
}
