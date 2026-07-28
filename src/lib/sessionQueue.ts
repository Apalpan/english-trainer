// Cola de sesión: primero lo vencido del SRS (caja baja primero), luego palabras
// nuevas (nivel ascendente: A1 antes que B1, tope de nuevas por sesión), luego
// refresco de las más antiguas. Barajado evitando dos palabras seguidas del mismo
// tema (interleaving híbrido: Hwang 2025 — bloque corto de nuevas, mezcla después).

import type { CEFRLevel, WordEntry, WordTheme } from '../types';
import { isDue, loadWordProgress } from './srs';

const LEVEL_ORDER: Record<CEFRLevel, number> = { A1: 0, A2: 1, B1: 2, B2: 3 };

/** Tope de palabras nuevas por sesión: pocas nuevas + muchos repasos (Nakata 2013). */
export const MAX_NEW_PER_SESSION = 8;

export const filterPool = (words: WordEntry[], themes: WordTheme[], levels: CEFRLevel[]): WordEntry[] =>
  words.filter((word) => themes.includes(word.theme) && levels.includes(word.level));

export const buildWordQueue = (pool: WordEntry[], amount: number): WordEntry[] => {
  const progress = loadWordProgress();
  const now = Date.now();

  const fresh = pool
    .filter((word) => !progress[word.id])
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const due = pool
    .filter((word) => progress[word.id] && isDue(word.id, progress, now))
    .sort((a, b) => (progress[a.id]?.box ?? 0) - (progress[b.id]?.box ?? 0));
  const rest = pool
    .filter((word) => progress[word.id] && !isDue(word.id, progress, now))
    .sort((a, b) => (progress[a.id]?.lastSeen ?? 0) - (progress[b.id]?.lastSeen ?? 0));

  // si hay deuda de repasos, las nuevas entran con tope; el resto rellena
  const newAllowance = due.length >= amount ? 0 : Math.min(MAX_NEW_PER_SESSION, amount - Math.min(due.length, amount));
  const queue: WordEntry[] = [];
  for (const word of due) {
    if (queue.length >= amount) break;
    queue.push(word);
  }
  let newUsed = 0;
  for (const word of fresh) {
    if (queue.length >= amount || newUsed >= newAllowance) break;
    queue.push(word);
    newUsed += 1;
  }
  for (const word of rest) {
    if (queue.length >= amount) break;
    queue.push(word);
  }
  // si aún falta (pool chico), completa con nuevas por encima del tope
  for (const word of fresh.slice(newUsed)) {
    if (queue.length >= amount) break;
    queue.push(word);
  }
  return interleaveByTheme(queue);
};

/** Baraja evitando dos palabras seguidas del mismo tema cuando es posible. */
const interleaveByTheme = (words: WordEntry[]): WordEntry[] => {
  const shuffled = [...words].sort(() => Math.random() - 0.5);
  for (let index = 1; index < shuffled.length; index += 1) {
    if (shuffled[index].theme === shuffled[index - 1].theme) {
      const swap = shuffled.findIndex((word, cursor) => cursor > index && word.theme !== shuffled[index - 1].theme);
      if (swap > 0) [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
    }
  }
  return shuffled;
};

/** Reinserción intra-sesión al fallar: la palabra vuelve a +3 posiciones (re-test cercano). */
export const reinsertAfterFail = <T,>(queue: T[], item: T, currentIndex: number, offset = 3): T[] => {
  const next = [...queue];
  const insertAt = Math.min(next.length, currentIndex + 1 + offset);
  next.splice(insertAt, 0, item);
  return next;
};
