import { useState } from 'react';

/** Undo and redo for a grid whose whole state is one value. */
export function useUndo<T>(current: T, set: (v: T) => void) {
  const [past, setPast] = useState<T[]>([]);
  const [future, setFuture] = useState<T[]>([]);
  return {
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    commit(next: T) {
      setPast((p) => [...p.slice(-199), current]);
      setFuture([]);
      set(next);
    },
    /** Returns false when there is nothing to take back. */
    undo(): boolean {
      if (!past.length) return false;
      setPast((p) => p.slice(0, -1));
      setFuture((f) => [...f, current]);
      set(past[past.length - 1]);
      return true;
    },
    redo(): boolean {
      if (!future.length) return false;
      setFuture((f) => f.slice(0, -1));
      setPast((p) => [...p, current]);
      set(future[future.length - 1]);
      return true;
    },
  };
}
