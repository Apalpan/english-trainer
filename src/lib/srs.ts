// Repetición espaciada por palabra: Leitner extendido a 6 cajas (SM-2 simplificado).
// Caja 0: nueva/fallada → reaparece en la misma sesión.
// Caja 1: +1 día · Caja 2: +3 días · Caja 3: +7 días · Caja 4: +21 días · Caja 5 (dominada): +60 días.
// Escalera respaldada por Cepeda 2006/2008 y Kim & Webb 2022: espaciar entre días
// gana en retención diferida; la expansión exacta importa menos que espaciar.
// Fallar retrocede a la caja 0: el costo de olvidar es re-aprender, no un castigo de puntos.

import type { WordEntry, WordTheme } from '../types';
import { readJson, writeJson } from './storage';

const PROGRESS_KEY = 'trainerenglish-v1:words';
const DAY_MS = 24 * 60 * 60 * 1000;

export type SrsBox = 0 | 1 | 2 | 3 | 4 | 5;

export const MASTERED_BOX: SrsBox = 5;

const BOX_DELAY_MS: Record<SrsBox, number> = {
  0: 0,
  1: DAY_MS,
  2: 3 * DAY_MS,
  3: 7 * DAY_MS,
  4: 21 * DAY_MS,
  5: 60 * DAY_MS,
};

export interface WordProgress {
  box: SrsBox;
  lastSeen: number;
  streak: number;
  seenCount: number;
  failCount: number;
}

type ProgressMap = Record<string, WordProgress>;

export const loadWordProgress = (): ProgressMap => readJson<ProgressMap>(PROGRESS_KEY, {});

const saveWordProgress = (progress: ProgressMap) => writeJson(PROGRESS_KEY, progress);

export type WordGrade = 'good' | 'fail';

export const gradeWord = (wordId: string, grade: WordGrade): WordProgress => {
  const progress = loadWordProgress();
  const current = progress[wordId] ?? { box: 0 as SrsBox, lastSeen: 0, streak: 0, seenCount: 0, failCount: 0 };
  const next: WordProgress =
    grade === 'good'
      ? {
          box: Math.min(MASTERED_BOX, current.box + 1) as SrsBox,
          lastSeen: Date.now(),
          streak: current.streak + 1,
          seenCount: current.seenCount + 1,
          failCount: current.failCount,
        }
      : {
          box: 0,
          lastSeen: Date.now(),
          streak: 0,
          seenCount: current.seenCount + 1,
          failCount: current.failCount + 1,
        };
  progress[wordId] = next;
  saveWordProgress(progress);
  return next;
};

export const isDue = (wordId: string, progress: ProgressMap, now: number): boolean => {
  const state = progress[wordId];
  if (!state) return true;
  return now - state.lastSeen >= BOX_DELAY_MS[state.box];
};

export interface PoolStats {
  total: number;
  mastered: number;
  learning: number;
  fresh: number;
  dueNow: number;
}

export const getPoolStats = (words: WordEntry[]): PoolStats => {
  const progress = loadWordProgress();
  const now = Date.now();
  let mastered = 0;
  let learning = 0;
  let fresh = 0;
  let dueNow = 0;
  for (const word of words) {
    const state = progress[word.id];
    if (!state) fresh += 1;
    else if (state.box >= 4) mastered += 1;
    else learning += 1;
    if (state && isDue(word.id, progress, now)) dueNow += 1;
  }
  return { total: words.length, mastered, learning, fresh, dueNow };
};

export const getThemeStats = (words: WordEntry[]): Partial<Record<WordTheme, PoolStats>> => {
  const byTheme = new Map<WordTheme, WordEntry[]>();
  for (const word of words) {
    const bucket = byTheme.get(word.theme) ?? [];
    bucket.push(word);
    byTheme.set(word.theme, bucket);
  }
  const result: Partial<Record<WordTheme, PoolStats>> = {};
  for (const [theme, bucket] of byTheme) result[theme] = getPoolStats(bucket);
  return result;
};

/** Palabras con más fallos acumulados: alimenta el foco de resultados. */
export const getWeakestWords = (words: WordEntry[], limit = 5): WordEntry[] => {
  const progress = loadWordProgress();
  return words
    .filter((word) => (progress[word.id]?.failCount ?? 0) > 0)
    .sort((a, b) => (progress[b.id]?.failCount ?? 0) - (progress[a.id]?.failCount ?? 0))
    .slice(0, limit);
};
