import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface TutorialStep {
  id: number;
  title: string;
  description: string;
  hint: string;
  icon: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 1,
    icon: '💧',
    title: 'Pfütze finden & trinken',
    description: 'Du brauchst dringend Wasser. Suche eine Pfütze in der Nähe und trinke daraus.',
    hint: 'Gehe mit WASD oder den Pfeiltasten zur Wiese. Drücke an einer Pfütze die Leertaste, um zu trinken.',
  },
  {
    id: 2,
    icon: '🌿',
    title: 'Äste sammeln (×5)',
    description: 'Sammle mindestens 5 Äste für dein erstes Feuer.',
    hint: 'Äste liegen überall auf dem Boden – besonders am Waldrand. Geh ran und drücke LEERTASTE.',
  },
  {
    id: 3,
    icon: '🪨',
    title: 'Feuersteine & Kieselsteine sammeln',
    description: 'Du brauchst Feuersteine und Kieselsteine, um scharfe Steinklingen herzustellen.',
    hint: 'Feuersteine (glänzende Steine) und Kieselsteine findest du am Strand. Sammle je 2 davon.',
  },
  {
    id: 4,
    icon: '🔪',
    title: 'Feuersteinmesser herstellen',
    description: 'Am Arbeitsplatz kannst du einen Feuerstein bearbeiten und daraus ein Messer binden.',
    hint: 'Sammle 4 Kieselsteine und 4 Palmblätter für den Arbeitsplatz im Baumenü. Öffne ihn aus der Nähe mit F oder per Klick. Für das Messer brauchst du einen scharfen Abschlag, einen Ast und 3 Fasern. Fasern findest du draußen oder gewinnst sie aus Palmblättern.',
  },
  {
    id: 5,
    icon: '🔥',
    title: 'Lagerfeuer bauen',
    description: 'Ein Lagerfeuer hält dich warm und schützt in der Nacht.',
    hint: 'Unter Feuer im Baumenü findest du die Lagerfeuerstelle, sobald du Äste, Kiesel und Feuerstein kennst. Zum Bauen brauchst du 5 Äste, 3 Kieselsteine und 1 Feuerstein.',
  },
  {
    id: 6,
    icon: '😴',
    title: 'Schlafen',
    description: 'Du bist erschöpft von der Strandung. Du musst dich ausruhen.',
    hint: 'Drücke E um zu schlafen. Beim Lagerfeuer schläfst du geschützter.',
  },
];

interface TutorialStore {
  introDismissed: boolean;
  currentStep: number;       // 1–6, 0 = tutorial abgeschlossen
  skipped: boolean;

  dismissIntro: () => void;
  completeStep: (step: number) => void;
  skipTutorial: () => void;
  resetTutorial: () => void;
}

export const useTutorialStore = create<TutorialStore>()(
  persist(
    (set, get) => ({
      introDismissed: false,
      currentStep: 1,
      skipped: false,

      dismissIntro: () => set({ introDismissed: true }),

      completeStep: (step) => {
        const { currentStep, skipped } = get();
        if (skipped || step !== currentStep) return;
        const next = step + 1;
        set({ currentStep: next > TUTORIAL_STEPS.length ? 0 : next });
      },

      skipTutorial: () => set({ skipped: true, currentStep: 0 }),

      resetTutorial: () => set({ introDismissed: false, currentStep: 1, skipped: false }),
    }),
    { name: 'survival-tutorial-save' }
  )
);
