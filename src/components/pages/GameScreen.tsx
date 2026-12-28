import ResourceIcon from '../game/ResourceIcon';
import './IslandPack.css';
import { QuickSlots } from '../game/PackActions';
import { Fragment, useEffect, useCallback, useState } from 'react';
import GameCanvas from '../game/GameCanvas';
import { DiseasePanel } from '../game/GameHUD';
import InventoryPanel from '../game/InventoryPanel';
import CraftingModal from '../game/CraftingModal';
import TechbaumModal from '../game/TechbaumModal';
import BuildMenu from '../game/BuildMenu';
import {getBuildDefinition} from '../../data/buildDefinitions';
import CampfireModal from '../game/CampfireModal';
import PalmShelterModal from '../game/PalmShelterModal';
import SleepModal from '../game/SleepModal';
import StorageBoxModal from '../game/StorageBoxModal';
import Awakening from '../game/Awakening';
import TutorialPanel from '../game/TutorialPanel';
import ToastStack from '../game/ToastStack';
import DiscoveryToast from '../game/DiscoveryToast';
import StatsOverlay from '../game/StatsOverlay';
import PauseMenu from './PauseMenu';
import DevPanel from '../game/DevPanel';
import PickupMenu from '../game/PickupMenu';
import { useGameStore } from '../../store/gameStore';
import { usePlayerStore } from '../../store/playerStore';
import { DAY_DURATION_MS } from '../../data/worldConfig';
import { useTutorialStore } from '../../store/tutorialStore';
import { useWorldStore } from '../../store/worldStore';
import { useJournalStore } from '../../store/journalStore';
import { USABLE } from '../game/InventoryPanel';
import { watchDiscoveries } from '../../services/game/discoveryProgress';

export default function GameScreen() {
  const [inventory, setInventory] = useState(()=>new URLSearchParams(location.search).has('inventar') || !useTutorialStore.getState().skipped);
  useEffect(()=>{
    if(new URLSearchParams(location.search).has('inventar')) history.replaceState(null,'',location.pathname);
  },[]);
  const [building, setBuilding] = useState(false);
  const [details, setDetails] = useState(false);
  const selected = useGameStore(s => s.constructionSelected);
  const bookOpen=building || !!selected;
  const closeBook=useCallback(()=>{
    setBuilding(false);
    useGameStore.setState({constructionSelected:null});
  },[]);
  const togglePack=useCallback(()=>{
    if(useGameStore.getState().placementMode)return;
    closeBook();
    setInventory(v=>bookOpen || !v);
  },[bookOpen,closeBook]);
  const toggleBook=useCallback(()=>{
    if(useGameStore.getState().placementMode)return;
    if(bookOpen)closeBook();
    else {setInventory(false);setBuilding(true);}
  },[bookOpen,closeBook]);
  const stats = usePlayerStore(s => s.player.stats);
  const fatigue         = usePlayerStore(s => s.player.stats.fatigue ?? 0);
  const placementMode   = useGameStore(s => s.placementMode);
  const exitPlacement   = useGameStore(s => s.exitPlacementMode);
  const isPaused        = useGameStore(s => s.isPaused);
  const setPaused       = useGameStore(s => s.setPaused);
  const showSleepMenu   = useGameStore(s => s.showSleepMenu);
  const closeGatherMenu = useGameStore(s => s.closeGatherMenu);
  const craftingOpen    = useGameStore(s => s.craftingOpen);
  const setCraftingOpen = useGameStore(s => s.setCraftingOpen);
  const techbaumOpen    = useGameStore(s => s.techbaumOpen);
  const setTechbaumOpen = useGameStore(s => s.setTechbaumOpen);
  const storageBoxId    = useGameStore(s => s.storageBoxId);
  const closeStorageBox = useGameStore(s => s.closeStorageBox);
  const activateBeltSlot = usePlayerStore(s => s.useBeltSlot);
  const updateStats     = usePlayerStore(s => s.updateStats);

  const devMode         = useGameStore(s => s.devMode);
  const elapsedTime     = useGameStore(s => s.elapsedTime);
  const currentDay      = Math.floor(elapsedTime / DAY_DURATION_MS) + 1;
  const isAwakening = useGameStore(s => s.isAwakening || s.isNewGame);
  const tutorialStep    = useTutorialStore(s => s.currentStep);
  const completeStep    = useTutorialStore(s => s.completeStep);
  const tutorialSkipped = useTutorialStore(s => s.skipped);
  const closeCrafting = useCallback(() => setCraftingOpen(false), [setCraftingOpen]);

  useEffect(watchDiscoveries, []);

  // ── Tutorial step detection ──────────────────────────────────────
  // Step 1: Wasserquelle finden → wenn Wasser im Inventar (gesammelt an Quelle)
  useEffect(() => {
    if (tutorialSkipped || tutorialStep !== 1) return;
    const check = () => {
      const items = usePlayerStore.getState().player.inventory.items;
      if (items.some(i => i.resourceId === 'water' && i.quantity > 0)) completeStep(1);
    };
    return usePlayerStore.subscribe(check);
  }, [tutorialStep, tutorialSkipped, completeStep]);

  // Step 2: Äste ×5
  useEffect(() => {
    if (tutorialSkipped || tutorialStep !== 2) return;
    const check = () => {
      const items = usePlayerStore.getState().player.inventory.items;
      const count = items.find(i => i.resourceId === 'sticks')?.quantity ?? 0;
      if (count >= 5) completeStep(2);
    };
    return usePlayerStore.subscribe(check);
  }, [tutorialStep, tutorialSkipped, completeStep]);

  // Step 3: Feuersteine und Kieselsteine
  useEffect(() => {
    if (tutorialSkipped || tutorialStep !== 3) return;
    const check = () => {
      const items = usePlayerStore.getState().player.inventory.items;
      const count = (id: string) => items.filter(i => i.resourceId === id).reduce((sum, i) => sum + i.quantity, 0);
      if (count('flint') >= 2 && count('pebbles') >= 2) completeStep(3);
    };
    check();
    return usePlayerStore.subscribe(check);
  }, [tutorialStep, tutorialSkipped, completeStep]);

  // Step 4: Feuersteinmesser gecraftet
  useEffect(() => {
    if (tutorialSkipped || tutorialStep !== 4) return;
    const check = () => {
      const player = usePlayerStore.getState().player;
      const inInv = player.inventory.items.some(
        i => i.resourceId === 'flint_knife' && i.quantity > 0
      );
      const eq = player.equipment;
      const inHand = eq?.leftHand?.resourceId === 'flint_knife' || eq?.rightHand?.resourceId === 'flint_knife';
      if (inInv || inHand) completeStep(4);
    };
    check();
    return usePlayerStore.subscribe(check);
  }, [tutorialStep, tutorialSkipped, completeStep]);

  // Step 5: Lagerfeuer gebaut
  useEffect(() => {
    if (tutorialSkipped || tutorialStep !== 5) return;
    const check = () => {
      if (useWorldStore.getState().world?.structures.some(s => s.type === 'campfire')) completeStep(5);
    };
    check();
    return useWorldStore.subscribe(check);
  }, [tutorialStep, tutorialSkipped, completeStep]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = 'auto'; };
  }, []);

  const activateQuickSlot = useCallback((index:number)=>{
    if (isPaused || index<0 || index>3) return;
    const {stats,equipment} = usePlayerStore.getState().player;
    const id = equipment.belt[index]?.resourceId;
    if (!id || !USABLE[id]) return;
    if (USABLE[id].label==='Essen' && stats.hunger<=0) return;
    if (activateBeltSlot(index as 0|1|2|3)) updateStats(USABLE[id].effect(stats));
  },[activateBeltSlot,updateStats,isPaused]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Avoid key-repeat toggles (notably "C" opening and immediately closing modals)
      if (e.repeat) return;
      if (e.key !== 'Escape' && e.target instanceof HTMLElement && e.target.matches('input,textarea,select')) return;
      if (e.key.toLowerCase() === 'i' && !isPaused) togglePack();
      if(e.key.toLowerCase()==='b' && !isPaused)toggleBook();

      if (e.key === 'Escape') {
        if (useJournalStore.getState().isOpen) { useJournalStore.getState().closeJournal(); return; }
        if (useGameStore.getState().placementMode) { useGameStore.getState().exitPlacementMode(); return; }
        if (useGameStore.getState().palmShelterModalId) { useGameStore.getState().closePalmShelterModal(); return; }
        if (useGameStore.getState().pickupMenuOpen) { useGameStore.getState().closePickupMenu(); return; }
        if (useGameStore.getState().gatherMenuOpen) { closeGatherMenu(); return; }
        if (craftingOpen) { setCraftingOpen(false); return; }
        if (useGameStore.getState().techbaumOpen) { setTechbaumOpen(false); return; }
        if (useGameStore.getState().storageBoxId) { closeStorageBox(); return; }
        if(bookOpen){closeBook();return;}
        setPaused(!useGameStore.getState().isPaused);
      }
      if ((e.key === 't' || e.key === 'T') && !isPaused) {
        setTechbaumOpen(!useGameStore.getState().techbaumOpen);
      }

      if (/^[1-4]$/.test(e.key)) activateQuickSlot(Number(e.key)-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPaused, isPaused, craftingOpen, closeGatherMenu, setCraftingOpen, setTechbaumOpen, storageBoxId, closeStorageBox, activateQuickSlot, bookOpen, closeBook, togglePack, toggleBook]);

  return (
    <div className="flex w-full h-screen bg-black relative overflow-hidden">
      {/* Game Canvas — blur increases with fatigue stage */}
      <div
        className="flex-1 relative"
        style={{
          minWidth: 0,
          filter: fatigue >= 80 ? 'blur(2.5px)' : fatigue >= 65 ? 'blur(1.2px)' : fatigue >= 45 ? 'blur(0.4px)' : 'none',
          transition: 'filter 2s ease',
        }}
      >
        <Awakening active={isAwakening}><GameCanvas /></Awakening>
        <div inert={isAwakening} className={isAwakening ? "invisible" : "hud-reveal"}>
          {/* Character panel + action buttons – top-left of canvas */}
          <div className="absolute top-3 left-3 z-10 pointer-events-auto flex flex-col items-start gap-1">
            <button type="button" title="Alle Werte" onClick={() => setDetails(!details)}
              className="island-vitals bg-[#1b1a12e8] border border-[#dcc79276] shadow-lg rounded-xl px-3 py-2 grid gap-1">
              {([['❤️',stats.health,'#ff5849'],['💧',100-stats.thirst,'#26c4f6'],['🍗',100-stats.hunger,'#ffbe37'],
                ...([['⚡',stats.stamina,'#afdc56']])] as [string,number,string][]).map(([icon,value,color]) =>
                <span key={icon} className="flex items-center gap-2 text-sm leading-4">
                  {icon}<span className="w-[clamp(72px,10vw,160px)] h-2.5 bg-white/15 rounded-full overflow-hidden">
                    <span className="block h-full rounded-full" style={{width: value+'%',background:color}} />
                  </span>
                </span>)}
            </button>
            <DiseasePanel stats={stats} />

          </div>

          {/* Day counter – top-right of canvas */}
          <div className="absolute top-3 right-3 z-10 pointer-events-none">
            <div className="island-time px-4 py-1">
              <span className="text-amber-300 font-bold text-sm tracking-widest">{elapsedTime % DAY_DURATION_MS < DAY_DURATION_MS*.25 || elapsedTime % DAY_DURATION_MS > DAY_DURATION_MS*.8 ? '🌙' : '☀️'} Tag {currentDay}　{new Date(elapsedTime % DAY_DURATION_MS / DAY_DURATION_MS * 86400000).toISOString().slice(11,16)}</span>
            </div>
          </div>

          {/* Stats overlay – top-center of canvas */}
          {(details || (stats.temperature ?? 50) < 30 || (stats.temperature ?? 50) > 70 || fatigue > 75) && <StatsOverlay />}
          <ToastStack />

          {/* The dock toggles the detailed panels without covering the world. */}

          {!placementMode && <nav aria-label="Inselaktionen" className="island-dock absolute z-20 left-1/2 -translate-x-1/2" style={{bottom:14}}>
            {([
              ['Inventar (I)',0,inventory && !bookOpen,togglePack],
              ['Techbaum (T)',1,techbaumOpen,()=>setTechbaumOpen(true)],
              ['Bauen',3,bookOpen,toggleBook],
              ['Spielmenü (Esc)',4,isPaused,()=>setPaused(true)],
            ] as const).map(([label,index,active,action]) => (
              <Fragment key={label}>
                {index===3 && <QuickSlots useSlot={activateQuickSlot}/>}
                <button title={index===3?'Bauen (B)':label} aria-label={label} onClick={action} aria-pressed={active} className="socket">
                  {index===3 ? <ResourceIcon id="shelter" size={60}/> : <span style={{backgroundImage:'url(./island/dock.webp)',backgroundSize:'300% 300%',backgroundPosition:(index%3*50)+'% '+Math.floor(index/3)*50+'%'}} />}
                </button>
              </Fragment>
            ))}
          </nav>}
          {bookOpen && !placementMode && <BuildMenu close={closeBook} keepOpen={()=>setBuilding(true)}/>}
        </div>
      </div>

      {/* Right Sidebar */}
      {inventory && !bookOpen && !placementMode && !isAwakening && <aside className="pack-window">
        <InventoryPanel close={()=>setInventory(false)}/>
      </aside>}
      {!tutorialSkipped && tutorialStep > 0 && !isAwakening &&
        <div className="absolute left-3 top-32 z-20 max-w-xs"><TutorialPanel /></div>}

      <DiscoveryToast blocked={isAwakening || isPaused || showSleepMenu} />

      {placementMode && <div className="build-placement">
        <ResourceIcon id={placementMode.recipeId} size={48}/>
        <div><strong>{getBuildDefinition(placementMode.recipeId)?.name} · {placementMode.sourceId?'Versetzen':'Platzieren'}</strong>
          <p>Auf eine grüne Fläche klicken</p></div>
        <button onClick={exitPlacement}>Abbrechen · Esc</button>
      </div>}

      {/* Crafting modal (Arbeitsplatz) */}
      {craftingOpen && <CraftingModal onClose={closeCrafting} />}

      {/* Techbaum modal */}
      {techbaumOpen && <TechbaumModal onClose={() => setTechbaumOpen(false)} />}

      {/* Storage box modal */}
      <StorageBoxModal />
      <CampfireModal />
      <PalmShelterModal />

      {/* Sleep modal */}
      {showSleepMenu && <SleepModal />}

      {/* Pickup menu (dropped items) */}
      <PickupMenu />

      {/* Dev panel */}
      {devMode && <DevPanel />}

      {/* Pause overlay */}
      {isPaused && <PauseMenu />}
    </div>
  );
}
