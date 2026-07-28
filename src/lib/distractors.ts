// Distractores que modelan confusiones humanas reales, no ruido aleatorio:
// 1) vecinos semánticos (mismo tema + misma clase gramatical),
// 2) parecidos de forma en el idioma de respuesta (la trampa del "casi"),
// 3) relleno de la misma clase gramatical.
// Regla anti-atajo: las 4 opciones comparten idioma y ninguna se repite.

import type { AnswerChoice, ChoiceKey, WordEntry } from '../types';

const KEYS: ChoiceKey[] = ['1', '2', '3', '4'];

const shuffle = <T,>(items: T[]): T[] => {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
};

const levenshtein = (a: string, b: string): number => {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const distance = new Array<number>(cols).fill(0).map((_, index) => index);
  for (let row = 1; row < rows; row += 1) {
    let previousDiagonal = distance[0];
    distance[0] = row;
    for (let col = 1; col < cols; col += 1) {
      const temp = distance[col];
      distance[col] = Math.min(distance[col] + 1, distance[col - 1] + 1, previousDiagonal + (a[row - 1] === b[col - 1] ? 0 : 1));
      previousDiagonal = temp;
    }
  }
  return distance[cols - 1];
};

export type PromptDirection = 'enToEs' | 'esToEn';

/** El texto que se muestra como opción según la dirección. */
const answerText = (word: WordEntry, direction: PromptDirection) => (direction === 'enToEs' ? word.es : word.en);

/**
 * Elige 3 distractores para `word` desde `pool` y devuelve 4 opciones barajadas.
 * `mode: 'sound'` prioriza parecido de forma en inglés (para listening).
 */
export const buildWordChoices = (
  word: WordEntry,
  pool: WordEntry[],
  direction: PromptDirection,
  mode: 'meaning' | 'sound' = 'meaning',
): AnswerChoice[] => {
  const correctLabel = answerText(word, direction);
  const normalizedCorrect = correctLabel.toLowerCase();
  const candidates = pool.filter(
    (candidate) => candidate.id !== word.id && answerText(candidate, direction).toLowerCase() !== normalizedCorrect,
  );

  const semantic = shuffle(candidates.filter((candidate) => candidate.theme === word.theme && candidate.pos === word.pos));
  const similar = shuffle(
    candidates.filter((candidate) => {
      const reference = mode === 'sound' ? word.en.toLowerCase() : normalizedCorrect;
      const compared = mode === 'sound' ? candidate.en.toLowerCase() : answerText(candidate, direction).toLowerCase();
      const threshold = Math.max(2, Math.floor(reference.length / 3));
      return levenshtein(reference, compared) <= threshold;
    }),
  );
  const samePos = shuffle(candidates.filter((candidate) => candidate.pos === word.pos));
  const rest = shuffle(candidates);

  const pools = mode === 'sound' ? [similar, semantic, samePos, rest] : [semantic, similar, samePos, rest];
  const chosen: WordEntry[] = [];
  const usedLabels = new Set<string>([normalizedCorrect]);
  for (const bucket of pools) {
    for (const candidate of bucket) {
      if (chosen.length >= 3) break;
      const label = answerText(candidate, direction).toLowerCase();
      if (usedLabels.has(label)) continue;
      usedLabels.add(label);
      chosen.push(candidate);
    }
    if (chosen.length >= 3) break;
  }

  const options = shuffle([
    { label: correctLabel, isCorrect: true },
    ...chosen.map((candidate) => ({ label: answerText(candidate, direction), isCorrect: false })),
  ]);
  return options.map((option, index) => ({ key: KEYS[index], label: option.label, isCorrect: option.isCorrect }));
};
