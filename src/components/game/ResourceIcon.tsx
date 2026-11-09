import { useState } from 'react';
import { RESOURCE_ICONS } from '../../data/resourceIcons';

const ART_ICONS = new Set(['flint', 'pebbles', 'sticks', 'fiber', 'coconut', 'herbs']);

/** Decorative: the adjacent item/recipe name supplies the accessible label. */
export default function ResourceIcon({ id, fallback }: { id: string; fallback?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const src = `${import.meta.env.BASE_URL}art/${id}.svg`;
  const symbol = fallback || RESOURCE_ICONS[id] || '📦';

  return ART_ICONS.has(id) && failedSrc !== src
    ? <img src={src} alt="" aria-hidden="true" width={24} height={24} className="inline-block h-6 w-6 shrink-0 align-middle" draggable={false} onError={() => setFailedSrc(src)} />
    : <span aria-hidden="true">{symbol}</span>;
}
