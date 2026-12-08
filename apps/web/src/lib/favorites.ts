/** Saved cars, kept in this browser only.
 *
 * The site has no user accounts and no server-side profile, so a favourites
 * list can only live in localStorage. Nothing here is invented: the list holds
 * the same fields the catalogue card shows, and the heart on the card writes to
 * it. Clearing browser storage clears the list, which the page says out loud. */
export type SavedCar = {
  id: string;
  make: string;
  model: string;
  year: number;
  trim: string;
  photo?: string;
};

const KEY = 'yc.favorites.v1';
export const SAVED_EVENT = 'yc:favorites';

export function readSaved(): SavedCar[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is SavedCar =>
        !!x && typeof (x as SavedCar).id === 'string' && typeof (x as SavedCar).make === 'string',
    );
  } catch {
    return [];
  }
}

function writeSaved(items: SavedCar[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // Private mode or a full quota: the list stays as it was rather than
    // pretending the save worked.
  }
  window.dispatchEvent(new Event(SAVED_EVENT));
}

export function isSaved(id: string): boolean {
  return readSaved().some((x) => x.id === id);
}

export function toggleSaved(car: SavedCar): boolean {
  const items = readSaved();
  const i = items.findIndex((x) => x.id === car.id);
  if (i >= 0) {
    items.splice(i, 1);
    writeSaved(items);
    return false;
  }
  items.unshift(car);
  writeSaved(items);
  return true;
}

export function removeSaved(id: string) {
  writeSaved(readSaved().filter((x) => x.id !== id));
}
