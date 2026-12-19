import { useEffect } from 'react';
import { useJournalStore } from '../../store/journalStore';
import { useNotificationStore } from '../../store/notificationStore';
import DiscoveryCard from './DiscoveryCard';

export default function DiscoveryToast({ blocked }: { blocked: boolean }) {
  const notice = useNotificationStore(s => s.discoveryNotices[0]);
  const queued = useNotificationStore(s => s.discoveryNotices.length - 1);
  const dismiss = useNotificationStore(s => s.dismissDiscovery);
  const journalOpen = useJournalStore(s => s.isOpen);
  const visible = !blocked && !journalOpen;

  useEffect(() => {
    if (!notice || !visible) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(() => dismiss(notice), notice.kind === 'idea' ? 6500 : 3600);
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', schedule); };
  }, [notice, visible, dismiss]);

  if (!visible || !notice) return null;
  return (
    <section aria-label="Neue Entdeckungen" className="pointer-events-none absolute right-3 top-32 z-[65] w-[min(23rem,calc(100%-1.5rem))] sm:right-[21rem] sm:max-w-[calc(100%-22rem)]">
      <div aria-live="polite">
        <DiscoveryCard notice={notice} onClose={() => dismiss(notice)} />
      </div>
      {queued > 0 && (
        <button type="button" onClick={() => dismiss(notice)} className="pointer-events-auto ml-auto mt-1 block rounded bg-slate-950/95 px-2 py-1 text-xs text-amber-200 hover:bg-slate-800">
          Weiter · {queued} {queued === 1 ? 'Entdeckung' : 'Entdeckungen'}
        </button>
      )}
    </section>
  );
}
