import { create } from 'zustand';
import type { SaveSummary } from '../services/saves/saveDatabase';

export const useSaveStore = create<{
  ready: boolean;
  error: string;
  activeId: string | null;
  slots: SaveSummary[];
  lastSaved: number | null;
}>(() => ({ ready: false, error: '', activeId: null, slots: [], lastSaved: null }));
