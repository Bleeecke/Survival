import { create } from 'zustand';
import type { DiscoveryEntry } from './journalStore';

export interface SkillNotification {
  id: string;
  message: string;
  type: 'xp' | 'levelup';
  expiresAt: number;
}

export type DiscoveryNotice = { kind: 'material'; entry: DiscoveryEntry } | { kind: 'idea'; id: string };

interface NotificationStore {
  notifications: SkillNotification[];
  discoveryNotices: DiscoveryNotice[];

  addNotification: (message: string, type: SkillNotification['type']) => void;
  removeNotification: (id: string) => void;
  purgeExpired: () => void;

  queueDiscovery: (notice: DiscoveryNotice) => void;
  dismissDiscovery: (notice: DiscoveryNotice) => void;
}

export const useNotificationStore = create<NotificationStore>((set, get) => ({
  notifications: [],
  discoveryNotices: [],

  addNotification: (message, type) => {
    const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const expiresAt = Date.now() + (type === 'levelup' ? 4000 : 2500);
    set((s) => ({
      notifications: [...s.notifications.slice(-4), { id, message, type, expiresAt }],
    }));
    setTimeout(() => get().removeNotification(id), type === 'levelup' ? 4200 : 2700);
  },

  removeNotification: (id) => {
    set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) }));
  },

  purgeExpired: () => {
    const now = Date.now();
    set((s) => ({ notifications: s.notifications.filter((n) => n.expiresAt > now) }));
  },

  queueDiscovery: notice => set(s => ({ discoveryNotices: [...s.discoveryNotices, notice] })),
  dismissDiscovery: notice => set(s => s.discoveryNotices[0] === notice
    ? { discoveryNotices: s.discoveryNotices.slice(1) } : s),
}));
