// Tipos del dominio Trainer English GEN+.
// El dataset (words.json / sentences.json) se genera con scripts/build-dataset.mjs.

export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2';

export type WordTheme =
  | 'daily-home'
  | 'food'
  | 'work'
  | 'travel'
  | 'people'
  | 'verbs-core'
  | 'adjectives'
  | 'aec-tech'
  | 'functional';

export type Pos = 'noun' | 'verb' | 'adjective' | 'adverb' | 'preposition' | 'phrase' | 'connector';

export interface WordEntry {
  id: string;
  en: string;
  es: string;
  ipa: string;
  pos: Pos;
  level: CEFRLevel;
  theme: WordTheme;
  exampleEn: string;
  exampleEs: string;
}

export type SentenceType = 'statement' | 'question' | 'response';

export interface SentenceEntry {
  id: string;
  en: string;
  es: string;
  level: CEFRLevel;
  type: SentenceType;
  /** reto fonético/rítmico de la frase, ej: "linking could_you" */
  focus: string;
}

export type DrillKind = 'vocabArena' | 'flashCards' | 'listening' | 'speakingLab' | 'pronunciation' | 'blitz';

export type ChoiceKey = '1' | '2' | '3' | '4';

export interface AnswerChoice {
  key: ChoiceKey;
  label: string;
  /** subtexto opcional (ej: IPA o traducción secundaria) */
  sub?: string;
  isCorrect: boolean;
}

export type ArenaDirection = 'enToEs' | 'esToEn' | 'mixed';

export interface VocabArenaConfig {
  themes: WordTheme[];
  levels: CEFRLevel[];
  direction: ArenaDirection;
  amount: number;
  /** pronunciar la palabra al mostrarla (dual coding) */
  audio: boolean;
}

export interface FlashCardsConfig {
  themes: WordTheme[];
  levels: CEFRLevel[];
  amount: number;
}

export type ListeningSource = 'word' | 'sentence' | 'mixed';

export interface ListeningConfig {
  themes: WordTheme[];
  levels: CEFRLevel[];
  amount: number;
  source: ListeningSource;
}

export interface SpeakingLabConfig {
  level: CEFRLevel | 'mixed';
  amount: number;
  /** velocidad del TTS objetivo */
  rate: number;
  /** score mínimo (0-100) para dar la frase por superada */
  passScore: number;
}

export type PronunciationMode = 'ear' | 'say' | 'mixed';

export interface PronunciationConfig {
  rounds: number;
  mode: PronunciationMode;
}

export interface BlitzConfig {
  themes: WordTheme[];
  levels: CEFRLevel[];
  durationSec: number;
  direction: ArenaDirection;
}

export interface UserAnswer {
  exerciseId: string;
  prompt: string;
  input: string;
  correctAnswer: string;
  isCorrect: boolean;
  responseTimeMs: number;
  wordId?: string;
  level?: CEFRLevel;
  theme?: WordTheme;
  /** score de pronunciación 0-100 cuando aplica */
  pronScore?: number;
}

export interface SessionMetrics {
  accuracy: number;
  totalTimeMs: number;
  averageTimeMs: number;
  /** número héroe de la sesión (aciertos, score blitz o pron promedio) */
  score: number;
  elo: number;
  generalElo: number;
  modeElo: number;
  eloDelta: number;
  modeEloDelta: number;
  xpEarned: number;
  bestCombo: number;
  levelTag: string;
  status: string;
  focus: string[];
  pronAvg?: number;
}

export interface TrainingSession {
  id: string;
  createdAt: string;
  kind: DrillKind;
  config: unknown;
  metrics: SessionMetrics;
  answers: UserAnswer[];
}

export const THEME_META: Record<WordTheme, { title: string; short: string }> = {
  'daily-home': { title: 'Vida diaria y casa', short: 'Diaria' },
  food: { title: 'Comida y restaurante', short: 'Comida' },
  work: { title: 'Trabajo y negocios', short: 'Trabajo' },
  travel: { title: 'Viajes y ciudad', short: 'Viajes' },
  people: { title: 'Personas y salud', short: 'Personas' },
  'verbs-core': { title: 'Verbos esenciales', short: 'Verbos' },
  adjectives: { title: 'Adjetivos y adverbios', short: 'Adjetivos' },
  'aec-tech': { title: 'Construcción, BIM e IA', short: 'AEC/Tech' },
  functional: { title: 'Frases para hablar', short: 'Frases' },
};

export const LEVEL_META: Record<CEFRLevel, { title: string; hue: number }> = {
  A1: { title: 'A1 · Básico', hue: 250 },
  A2: { title: 'A2 · Elemental', hue: 235 },
  B1: { title: 'B1 · Intermedio', hue: 220 },
  B2: { title: 'B2 · Intermedio alto', hue: 205 },
};
