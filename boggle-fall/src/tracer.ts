/* Picking letters with a finger or mouse, for solo and head-to-head alike:
   drag through them and let go, or tap them one at a time. */
import { writable } from "svelte/store";

type Options<T> = {
  /* The letter under the pointer, if it's within `reach` cells of the middle */
  letterAt: (e: PointerEvent, reach: number) => T | null;
  touching: (a: T, b: T) => boolean;
  get: () => T[];
  set: (path: T[]) => void;
  /* A drag through two letters or more was let go */
  release: () => void;
};

export function createTracer<T>({ letterAt, touching, get, set, release }: Options<T>) {
  // Partway through a drag, as opposed to tapping
  const sweeping = writable(false);
  let dragging = false;
  let moved = false;
  let tappedLast = false;
  let before: T[] = [];

  const canFollow = (letter: T) => {
    let last = get().at(-1);
    return last === undefined || touching(last, letter);
  };
  function stop() {
    dragging = moved = false;
    sweeping.set(false);
  }
  /* Going back to a letter drops the ones after it */
  function backTo(letter: T) {
    let at = get().indexOf(letter);
    if (at < 0) return false;
    set(get().slice(0, at + 1));
    return true;
  }

  function down(e: PointerEvent) {
    if (!e.isPrimary) return;
    let letter = letterAt(e, 0.7);
    if (letter === null) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    dragging = true;
    moved = false;
    before = get();
    tappedLast = get().at(-1) === letter;
    if (!backTo(letter)) set(canFollow(letter) ? [...get(), letter] : [letter]);
  }
  function move(e: PointerEvent) {
    if (!dragging || !e.isPrimary) return;
    // A tighter circle, so diagonal drags don't clip the neighbours
    let letter = letterAt(e, 0.38);
    if (letter === null || letter === get().at(-1)) return;
    if (!backTo(letter)) {
      if (!canFollow(letter)) return;
      set([...get(), letter]);
    }
    moved = true;
    sweeping.set(true);
  }
  function up(e: PointerEvent) {
    if (!dragging || !e.isPrimary) return;
    let dragged = moved;
    stop();
    if (dragged) {
      if (get().length > 1) release();
    } else if (tappedLast) {
      // Tapping the last letter again takes it back
      set(get().slice(0, -1));
    }
  }
  /* The browser took over, as when a second finger starts a pinch. Undo what the
     first finger did, but keep letters tapped earlier. */
  function cancel(e: PointerEvent) {
    if (!dragging || !e.isPrimary) return;
    stop();
    set(before);
  }
  /* Two fingers zoom, but not when the second one lands by accident mid-drag */
  function touch(e: TouchEvent) {
    if (moved && e.cancelable) e.preventDefault();
  }
  return { down, move, up, cancel, touch, stop, sweeping };
}
