// Evaluador de pronunciación sobre ASR: alinea la frase objetivo con lo transcrito
// (programación dinámica, Needleman-Wunsch simplificado) y puntúa palabra a palabra.
// El ASR "corrige" en silencio — un 100 aquí significa "un motor entrenado en inglés
// nativo te entendió", que es exactamente la meta funcional del speaking.

export type WordStatus = 'hit' | 'close' | 'miss';

export interface WordFeedback {
  word: string;
  status: WordStatus;
  /** lo que el motor escuchó en su lugar (si difiere) */
  heard?: string;
}

export interface PronScore {
  /** 0-100 */
  score: number;
  words: WordFeedback[];
  /** transcript que mejor alineó */
  bestTranscript: string;
}

/* ---------- normalización ---------- */

const CONTRACTIONS: Array<[RegExp, string]> = [
  [/\bwon't\b/g, 'will not'],
  [/\bcan't\b/g, 'cannot'],
  [/\bshan't\b/g, 'shall not'],
  // sin \b inicial: dentro de "don't" no hay frontera entre la o y la n
  [/n't\b/g, ' not'],
  [/\b(i)'m\b/g, '$1 am'],
  [/\b(\w+)'re\b/g, '$1 are'],
  [/\b(\w+)'ll\b/g, '$1 will'],
  [/\b(\w+)'ve\b/g, '$1 have'],
  [/\b(let)'s\b/g, '$1 us'],
  // 's ambiguo (is/has/posesivo): se elimina el apóstrofo y se compara por similitud
  [/\b(\w+)'s\b/g, '$1s'],
  [/\b(\w+)'d\b/g, '$1 would'],
];

const NUMBER_WORDS: Record<string, string> = {
  '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five',
  '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten',
  '11': 'eleven', '12': 'twelve', '13': 'thirteen', '14': 'fourteen', '15': 'fifteen',
  '16': 'sixteen', '17': 'seventeen', '18': 'eighteen', '19': 'nineteen', '20': 'twenty',
  '30': 'thirty', '40': 'forty', '50': 'fifty', '60': 'sixty', '70': 'seventy',
  '80': 'eighty', '90': 'ninety', '100': 'one hundred', '1000': 'one thousand',
};

const numberToWords = (token: string): string => {
  if (NUMBER_WORDS[token]) return NUMBER_WORDS[token];
  const value = Number(token);
  if (!Number.isInteger(value) || value < 21 || value > 99) return token;
  const tens = Math.floor(value / 10) * 10;
  const units = value % 10;
  return `${NUMBER_WORDS[String(tens)]} ${NUMBER_WORDS[String(units)]}`;
};

/** Canonicaliza texto hablado: minúsculas, contracciones expandidas, números en palabras. */
export const normalizeSpoken = (text: string): string[] => {
  let normalized = text.toLowerCase().replace(/[’‘]/g, "'").replace(/%/g, ' percent ');
  for (const [pattern, replacement] of CONTRACTIONS) normalized = normalized.replace(pattern, replacement);
  normalized = normalized.replace(/[^a-z0-9' ]+/g, ' ');
  return normalized
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((token) => (/^\d+$/.test(token) ? numberToWords(token).split(' ') : [token.replace(/'/g, '')]))
    .filter(Boolean);
};

/* ---------- homófonos: mismo sonido = mismo crédito ---------- */

const HOMOPHONE_GROUPS: string[][] = [
  ['to', 'two', 'too'], ['there', 'their'], ['right', 'write'], ['for', 'four'],
  ['know', 'no'], ['hear', 'here'], ['by', 'buy', 'bye'], ['wear', 'where'],
  ['one', 'won'], ['see', 'sea'], ['our', 'hour'], ['whole', 'hole'],
  ['week', 'weak'], ['meet', 'meat'], ['wait', 'weight'], ['son', 'sun'],
  ['red', 'read'], ['eight', 'ate'], ['would', 'wood'], ['new', 'knew'],
  ['through', 'threw'], ['piece', 'peace'], ['break', 'brake'], ['plane', 'plain'],
];

const homophoneOf = new Map<string, number>();
HOMOPHONE_GROUPS.forEach((group, index) => group.forEach((word) => homophoneOf.set(word, index)));

/* ---------- similitud ---------- */

const levenshtein = (a: string, b: string): number => {
  if (a === b) return 0;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const distance = new Array<number>(cols).fill(0).map((_, index) => index);
  for (let row = 1; row < rows; row += 1) {
    let previousDiagonal = distance[0];
    distance[0] = row;
    for (let col = 1; col < cols; col += 1) {
      const temp = distance[col];
      distance[col] = Math.min(
        distance[col] + 1,
        distance[col - 1] + 1,
        previousDiagonal + (a[row - 1] === b[col - 1] ? 0 : 1),
      );
      previousDiagonal = temp;
    }
  }
  return distance[cols - 1];
};

export const wordSimilarity = (a: string, b: string): number => {
  if (a === b) return 1;
  if (homophoneOf.has(a) && homophoneOf.get(a) === homophoneOf.get(b)) return 1;
  const maxLength = Math.max(a.length, b.length);
  if (!maxLength) return 0;
  return 1 - levenshtein(a, b) / maxLength;
};

/* ---------- alineamiento ---------- */

const GAP_PENALTY = 0.45;
const HIT_THRESHOLD = 0.85;
const CLOSE_THRESHOLD = 0.6;

interface Alignment {
  /** por cada palabra objetivo: la palabra oída alineada o null (omitida) */
  pairs: Array<{ target: string; heard: string | null; similarity: number }>;
  totalScore: number;
}

const alignWords = (target: string[], spoken: string[]): Alignment => {
  const rows = target.length + 1;
  const cols = spoken.length + 1;
  const score: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let row = 1; row < rows; row += 1) score[row][0] = score[row - 1][0] - GAP_PENALTY;
  for (let col = 1; col < cols; col += 1) score[0][col] = score[0][col - 1] - GAP_PENALTY;
  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const similarity = wordSimilarity(target[row - 1], spoken[col - 1]);
      score[row][col] = Math.max(
        score[row - 1][col - 1] + similarity,
        score[row - 1][col] - GAP_PENALTY,
        score[row][col - 1] - GAP_PENALTY,
      );
    }
  }
  // backtrack
  const pairs: Alignment['pairs'] = [];
  let row = rows - 1;
  let col = cols - 1;
  while (row > 0 || col > 0) {
    if (row > 0 && col > 0) {
      const similarity = wordSimilarity(target[row - 1], spoken[col - 1]);
      if (Math.abs(score[row][col] - (score[row - 1][col - 1] + similarity)) < 1e-9) {
        pairs.push({ target: target[row - 1], heard: spoken[col - 1], similarity });
        row -= 1;
        col -= 1;
        continue;
      }
    }
    if (row > 0 && (col === 0 || Math.abs(score[row][col] - (score[row - 1][col] - GAP_PENALTY)) < 1e-9)) {
      pairs.push({ target: target[row - 1], heard: null, similarity: 0 });
      row -= 1;
      continue;
    }
    col -= 1; // palabra extra del hablante: no penaliza a la palabra objetivo
  }
  pairs.reverse();
  return { pairs, totalScore: score[rows - 1][cols - 1] };
};

/* ---------- score ---------- */

const scoreOne = (targetWords: string[], transcript: string): PronScore => {
  const spoken = normalizeSpoken(transcript);
  if (!spoken.length) {
    return {
      score: 0,
      words: targetWords.map((word) => ({ word, status: 'miss' as const })),
      bestTranscript: transcript,
    };
  }
  const { pairs } = alignWords(targetWords, spoken);
  const words: WordFeedback[] = pairs.map((pair) => {
    if (pair.heard && pair.similarity >= HIT_THRESHOLD) return { word: pair.target, status: 'hit' };
    if (pair.heard && pair.similarity >= CLOSE_THRESHOLD) return { word: pair.target, status: 'close', heard: pair.heard };
    return { word: pair.target, status: 'miss', heard: pair.heard ?? undefined };
  });
  const points = words.reduce((sum, word) => sum + (word.status === 'hit' ? 1 : word.status === 'close' ? 0.55 : 0), 0);
  return {
    score: Math.round((points / Math.max(1, targetWords.length)) * 100),
    words,
    bestTranscript: transcript,
  };
};

/** Evalúa contra todas las alternativas del ASR y se queda con la mejor lectura. */
export const scorePronunciation = (targetText: string, transcripts: string[]): PronScore => {
  const targetWords = normalizeSpoken(targetText);
  if (!transcripts.length) {
    return { score: 0, words: targetWords.map((word) => ({ word, status: 'miss' as const })), bestTranscript: '' };
  }
  let best: PronScore | null = null;
  for (const transcript of transcripts) {
    const candidate = scoreOne(targetWords, transcript);
    if (!best || candidate.score > best.score) best = candidate;
  }
  return best!;
};

/** Feedback humano según score — celebra lo funcional, no exige perfección. */
export const pronVerdict = (score: number): { label: string; tone: 'good' | 'mid' | 'bad' } => {
  if (score >= 90) return { label: 'Excelente — te entendería cualquier nativo', tone: 'good' };
  if (score >= 75) return { label: 'Muy bien — totalmente comprensible', tone: 'good' };
  if (score >= 55) return { label: 'Se entiende — pulamos las palabras marcadas', tone: 'mid' };
  if (score >= 30) return { label: 'Vamos a medias — escucha y repite otra vez', tone: 'mid' };
  return { label: 'Reintenta — escucha el modelo y habla más despacio', tone: 'bad' };
};
