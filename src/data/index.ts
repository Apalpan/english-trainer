import type { SentenceEntry, WordEntry } from '../types';
import wordsJson from './words.json';
import sentencesJson from './sentences.json';

export const WORDS = wordsJson as WordEntry[];
export const SENTENCES = sentencesJson as SentenceEntry[];

export { MINIMAL_PAIRS } from './minimalPairs';
export type { MinimalPair } from './minimalPairs';
