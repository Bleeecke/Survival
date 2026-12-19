import { useEffect, useCallback } from 'react';
import GameCanvas from '../game/GameCanvas';
import GameHUD from '../game/GameHUD';
import InventoryPanel from '../game/InventoryPanel';
import CraftingModal from '../game/CraftingModal';
import TechbaumModal from '../game/TechbaumModal';
import BuildBar from '../game/BuildMenu';
import ConstructionPanel from '../game/ConstructionPanel';
import CampfireModal from '../game/CampfireModal';
import PalmShelterModal from '../game/PalmShelterModal';
import SleepModal from '../game/SleepModal';
import StorageBoxModal from '../game/StorageBoxModal';
import CharacterPanel from '../game/CharacterPanel';
import Awakening from '../game/Awakening';
import TutorialPanel from '../game/TutorialPanel';
import ToastStack from '../game/ToastStack';
import DiscoveryToast from '../game/DiscoveryToast';
import JournalModal from '../game/JournalModal';
import SkillsBar from '../game/SkillsBar';
import StatsOverlay from '../game/StatsOverlay';
import PauseMenu from './PauseMenu';
import DevPanel from '../game/DevPanel';
import HelpPanel from '../game/HelpPanel';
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Avoid key-repeat toggles (notably "C" opening and immediately closing modals)
      if (e.repeat) return;

      if (e.key === 'Escape') {
        if (useGameStore.getState().placementMode) { useGameStore.getState().exitPlacementMode(); return; }
        if (useGameStore.getState().palmShelterModalId) { useGameStore.getState().closePalmShelterModal(); return; }
        if (useGameStore.getState().pickupMenuOpen) { useGameStore.getState().closePickupMenu(); return; }
        if (useGameStore.getState().gatherMenuOpen) { closeGatherMenu(); return; }
        if (craftingOpen) { setCraftingOpen(false); return; }
        if (useGameStore.getState().techbaumOpen) { setTechbaumOpen(false); return; }
        if (useGameStore.getState().storageBoxId) { closeStorageBox(); return; }
        setPaused(!useGameStore.getState().isPaused);
      }
      if ((e.key === 't' || e.key === 'T') && !isPaused) {
        setTechbaumOpen(!useGameStore.getState().techbaumOpen);
      }

      // Belt quick-use: 1 / 2 / 3
      const beltIdx = e.key === '1' ? 0 : e.key === '2' ? 1 : e.key === '3' ? 2 : -1;
      if (beltIdx >= 0 && !isPaused) {
        const FOOD_IDS = new Set([
          'food', 'cooked_food', 'cooked_fish_meal', 'mushroom', 'cooked_mushroom',
          'exotic_fruit', 'turtle_meat', 'cooked_turtle', 'crab_meat', 'cooked_crab',
        ]);
        const currentStats = usePlayerStore.getState().player.stats;
        const peekId = usePlayerStore.getState().player.equipment.belt[beltIdx as 0|1|2]?.resourceId;
        if (peekId && FOOD_IDS.has(peekId) && currentStats.hunger <= 0) {
          // satt — nichts tun
        } else {
          const resourceId = activateBeltSlot(beltIdx as 0|1|2);
          if (resourceId) {
            const def = USABLE[resourceId];
            if (def) updateStats(def.effect(currentStats));
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPaused, isPaused, craftingOpen, closeGatherMenu, setCraftingOpen, setTechbaumOpen, storageBoxId, closeStorageBox, activateBeltSlot, updateStats]);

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
            <div className="flex items-start gap-1">
              <CharacterPanel />
              <HelpPanel />
            </div>
            <JournalButton />
          </div>

          {/* Day counter – top-right of canvas */}
          <div className="absolute top-3 right-3 z-10 pointer-events-none">
            <div className="bg-black/60 border border-amber-700/60 rounded-lg px-4 py-1 backdrop-blur-sm">
              <span className="text-amber-300 font-bold text-sm tracking-widest">Tag {currentDay}</span>
            </div>
          </div>

          {/* Stats overlay – top-center of canvas */}
          <StatsOverlay />
          <ToastStack />

          {/* RimWorld-style build bar – bottom of canvas */}
          <BuildBar />
          <ConstructionPanel />
        </div>
      </div>

      {/* Right Sidebar */}
      <div inert={isAwakening} className={`w-80 bg-slate-800 border-l border-slate-700 flex flex-col overflow-hidden ${isAwakening ? "invisible" : "hud-reveal"}`}>
        {/* Crafting + Menu buttons */}
        <div className="px-3 pt-3 pb-2 border-b border-slate-700 flex gap-2">
          <button
            onClick={() => setTechbaumOpen(true)}
            className="flex-1 py-1.5 bg-amber-700 hover:bg-amber-600 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5"
          >
            <span>📊</span>
            <span>Techbaum</span>
            <span className="text-amber-300 font-normal">(T)</span>
          </button>
          <button
            onClick={() => setPaused(true)}
            className="flex-1 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5"
            title="Pause (Esc)"
          >
            <span>⏸</span>
            <span>Menü</span>
          </button>
        </div>

        {/* Tutorial panel */}
        {!tutorialSkipped && tutorialStep > 0 && (
          <div className="px-3 pt-2">
            <TutorialPanel />
          </div>
        )}

        <JournalModal />

        {/* Skills panel — moved from canvas */}
        <div className="px-3 py-2 border-b border-slate-700">
          <SkillsBar />
        </div>

        <GameHUD />
        <div className="flex-1 overflow-y-auto min-h-0">
          <InventoryPanel />
        </div>
      </div>

      <DiscoveryToast blocked={isAwakening || isPaused || showSleepMenu} />

      {/* Placement mode overlay */}
      {placementMode && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="bg-black/70 border border-green-500/50 rounded-xl px-5 py-3 text-center backdrop-blur-sm">
              <div className="text-green-400 font-bold text-sm mb-0.5">{placementMode.sourceId ? 'Ziel zum Versetzen wählen' : 'Bauplan platzieren'}</div>
            <div className="text-slate-300 text-xs">Klicken zum Platzieren &nbsp;·&nbsp; <span className="text-slate-400">Esc = Abbrechen</span></div>
          </div>
        </div>
      )}

      {placementMode && (
        <button
          onClick={exitPlacement}
          className="absolute top-4 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 bg-red-800/80 hover:bg-red-700 text-white text-xs font-semibold rounded-lg border border-red-600 transition-colors pointer-events-auto"
        >
          ✕ Abbrechen
        </button>
      )}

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

function JournalButton() {
  const pendingCount = useJournalStore(s => s.pending.length);
  const openJournal  = useJournalStore(s => s.openJournal);
  return (
    <button
      onClick={openJournal}
      className="relative flex items-center gap-1.5 px-2.5 py-1 bg-amber-950/80 hover:bg-amber-900/80 border border-amber-700/50 rounded-lg text-amber-300 text-xs font-semibold shadow-lg transition-colors"
    >
      <span>📖</span>
      <span>Journal</span>
      {pendingCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-600 rounded-full text-[9px] text-white font-bold flex items-center justify-center animate-pulse">
          {pendingCount}
        </span>
      )}
    </button>
  );
}
