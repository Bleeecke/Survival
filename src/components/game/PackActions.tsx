import type { DragEvent } from 'react';
import { usePlayerStore } from '../../store/playerStore';
import type { EquipSlot, InventoryItem } from '../../types/player';
import { EQUIPPABLE } from './CharacterPanel';
import ResourceIcon from './ResourceIcon';
import { RESOURCE_NAMES } from '../../data/discoveries';

export const dragType = 'application/x-island-item';
export function equipDrop(e: DragEvent, slot: EquipSlot) {
  e.preventDefault();
  const store = usePlayerStore.getState();
  const item = store.player.inventory.items.find(i => i.id === e.dataTransfer.getData(dragType));
  if (item && EQUIPPABLE[item.resourceId]?.includes(slot)) store.equip(slot,item.resourceId,item.id);
}

// Keep the storage array dense for crafting, independent of the displayed cells.
export function grid(items: InventoryItem[], count: number) {
  const cells = Array<InventoryItem | null>(count).fill(null);
  const loose = [];
  for (const item of items) {
    if (item.cell !== undefined && cells[item.cell] === null) cells[item.cell] = item;
    else loose.push(item);
  }
  for (const item of loose) cells[cells.indexOf(null)] = item;
  return cells;
}

export function moveCell(e: DragEvent, target: number) {
  e.preventDefault();
  const id = e.dataTransfer.getData(dragType);
  usePlayerStore.setState(({player})=>{
    const inventory = player.inventory;
    const cells = grid(inventory.items,inventory.maxSlots);
    const from = cells.findIndex(i=>i?.id===id);
    if (from<0 || from===target) return {};
    [cells[from],cells[target]] = [cells[target],cells[from]];
    const items = inventory.items.map(i=>({...i,cell:cells.indexOf(i)}));
    return {player:{...player,inventory:{...inventory,items}}};
  });
}

export function QuickSlots({useSlot}:{useSlot:(i:number)=>void}) {
  const belt = usePlayerStore(s=>s.player.equipment.belt);
  const unequip = usePlayerStore(s=>s.unequip);
  return <div className="belt">
    {([0,1,2,3] as const).map(i=>{
      const item = belt[i];
      const label = item ? (RESOURCE_NAMES[item.resourceId] ?? item.resourceId)+' · Rechtsklick zum Ablegen' : 'Verbrauchsgegenstand hierher ziehen';
      return <button key={i} className="socket" aria-label={'Schnellplatz '+(i+1)} title={label}
        onClick={()=>useSlot(i)} onContextMenu={e=>{e.preventDefault();unequip(`belt${i}`)}}
        onDragOver={e=>e.preventDefault()} onDrop={e=>equipDrop(e,`belt${i}`)}>
        {item ? <><ResourceIcon id={item.resourceId} size={36}/><small>{i+1}</small></> : i+1}
      </button>
    })}
  </div>;
}
