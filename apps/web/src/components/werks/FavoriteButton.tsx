'use client';

import { useEffect, useState } from 'react';
import { readSaved, toggleSaved, SAVED_EVENT, type SavedCar } from '@/lib/favorites';

/* The heart on a catalogue card. It writes to this browser's saved list and
   reads its state back from there, so the same car shows the same heart on the
   catalogue and on the favourites page. */
export function FavoriteButton({
  car,
  labelSave,
  labelSaved,
}: {
  car: SavedCar;
  labelSave: string;
  labelSaved: string;
}) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const sync = () => setOn(readSaved().some((x) => x.id === car.id));
    sync();
    window.addEventListener(SAVED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SAVED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [car.id]);

  return (
    <button
      type="button"
      className="fav-btn"
      aria-pressed={on}
      aria-label={on ? labelSaved : labelSave}
      onClick={() => setOn(toggleSaved(car))}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 20.5s-7.5-4.6-7.5-9.6A4.4 4.4 0 0 1 12 8a4.4 4.4 0 0 1 7.5 2.9c0 5-7.5 9.6-7.5 9.6Z"
          fill={on ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
