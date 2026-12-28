import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore';
import { musicManager } from '../services/MusicManager';

import { DAY_DURATION_MS } from '../data/worldConfig';

function soundtrack(elapsed: number) {
  const hour = (elapsed % DAY_DURATION_MS) / DAY_DURATION_MS * 24;
  return hour < 6 || hour >= 20 ? 'night' : 'day';
}

export function useMusic() {
  const phase      = useGameStore(s => s.phase);
  const track      = useGameStore(s => soundtrack(s.elapsedTime));
  const isNewGame  = useGameStore(s => s.isNewGame);
  const introPlayed = useRef(false);

  useEffect(() => {
    if (phase === 'menu') {
      introPlayed.current = false;
      musicManager.stopIntro();
      musicManager.crossfadeTo('menu');
      return;
    }
    if (phase === 'playing' || phase === 'paused') {
      if (isNewGame && !introPlayed.current) {
        introPlayed.current = true;
        musicManager.playIntro(() => {
          musicManager.crossfadeTo(soundtrack(useGameStore.getState().elapsedTime));
        });
        return;
      }
      musicManager.crossfadeTo(track);
      return;
    }
    if (phase === 'dead') {
      musicManager.stopIntro();
      musicManager.stop();
    }
  }, [phase, isNewGame, track]);
}
