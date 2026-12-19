import { useState } from 'react';
import { RESOURCE_ICONS } from '../../data/resourceIcons';

const ART_ICONS = new Set(['flint', 'pebbles', 'sticks', 'fiber', 'coconut', 'herbs']);
const PNG_ICONS = new Set(['palm_leaf', 'vine', 'arbeitsplatz', 'palm_shelter', 'campfire']);

/** Decorative: the adjacent item/recipe name supplies the accessible label. */
export default function ResourceIcon({ id, fallback, size = 24 }: { id: string; fallback?: string; size?: number }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const src = `${import.meta.env.BASE_URL}art/${id}.${PNG_ICONS.has(id) ? 'png' : 'svg'}`;
  const symbol = fallback || RESOURCE_ICONS[id] || '📦';

  return (ART_ICONS.has(id) || PNG_ICONS.has(id)) && failedSrc !== src
    ? <img src={src} alt="" aria-hidden="true" width={size} height={size} className="inline-block shrink-0 object-contain align-middle" draggable={false} onError={() => setFailedSrc(src)} />
    : <span aria-hidden="true">{symbol}</span>;
}
