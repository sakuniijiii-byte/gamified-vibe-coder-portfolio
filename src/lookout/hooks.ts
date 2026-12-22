import {useCallback, useEffect, useRef, useState} from 'react';

export const storage = {
  read(key: string, session = false): string | null {
    try { return (session ? sessionStorage : localStorage).getItem(key); } catch { return null; }
  },
  write(key: string, value: string, session = false) {
    try { (session ? sessionStorage : localStorage).setItem(key, value); } catch { /* private mode */ }
  },
};

export function loadIds(key: string, valid: (n: number) => boolean): number[] {
  try {
    const value = JSON.parse(storage.read(key) || '[]');
    return Array.isArray(value) ? [...new Set<number>(value.filter(n => Number.isInteger(n) && valid(n)))] : [];
  } catch {
    return [];
  }
}

/**
 * State persisted to localStorage that can be updated synchronously from game loops:
 * the returned ref always holds the latest value, even before React re-renders.
 */
export function usePersisted<T>(key: string, load: () => T) {
  const [value, setValue] = useState<T>(load);
  const ref = useRef(value);
  const update = useCallback((next: T) => {
    ref.current = next;
    setValue(next);
    storage.write(key, JSON.stringify(next));
  }, [key]);
  return [value, update, ref] as const;
}

export function useReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const change = () => setReduced(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  return reduced;
}

/** Marks elements with data-in the first time they scroll into view, for CSS entrance animations. */
export function useReveal() {
  const observer = useRef<IntersectionObserver | null>(null);
  return useCallback((el: HTMLElement | null) => {
    if (!el) return;
    observer.current ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        (entry.target as HTMLElement).dataset.in = '';
        observer.current?.unobserve(entry.target);
      }
    }, {rootMargin: '0px 0px -6% 0px'});
    observer.current.observe(el);
    return () => observer.current?.unobserve(el);
  }, []);
}

export const isTouch = () => window.matchMedia('(hover: none)').matches;

export const plainClick = (e: {button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean}) =>
  e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;

/* Repeatable scatter for decorative particles: same layout on every render, without visible rows. */
export const scatter = (i: number, seed: number) => {
  const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
