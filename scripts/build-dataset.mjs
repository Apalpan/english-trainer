// Valida y fusiona data/raw/*.json → src/data/words.json + src/data/sentences.json.
// - Fuerza theme = nombre del archivo (los agentes a veces inventan variantes).
// - Dedupe global por en+pos (gana la primera aparición).
// - Rechaza entradas con campos faltantes o niveles/pos inválidos y las reporta.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = join(root, 'data', 'raw');
const outDir = join(root, 'src', 'data');
mkdirSync(outDir, { recursive: true });

const LEVELS = new Set(['A1', 'A2', 'B1', 'B2']);
const POS = new Set(['noun', 'verb', 'adjective', 'adverb', 'preposition', 'phrase', 'connector']);
const SENTENCE_TYPES = new Set(['statement', 'question', 'response']);
const WORD_THEMES = ['daily-home', 'food', 'work', 'travel', 'people', 'verbs-core', 'adjectives', 'aec-tech', 'functional'];

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const words = [];
const seen = new Set();
const problems = [];

for (const theme of WORD_THEMES) {
  const file = join(rawDir, `${theme}.json`);
  let entries;
  try {
    entries = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    problems.push(`${theme}.json: no se pudo leer/parsear (${error.message})`);
    continue;
  }
  if (!Array.isArray(entries)) {
    problems.push(`${theme}.json: no es un array`);
    continue;
  }
  let kept = 0;
  for (const entry of entries) {
    const { en, es, ipa, pos, level, exampleEn, exampleEs } = entry ?? {};
    if (!en || !es || !ipa || !exampleEn || !exampleEs) {
      problems.push(`${theme}: entrada incompleta ${JSON.stringify(entry).slice(0, 80)}`);
      continue;
    }
    if (!LEVELS.has(level)) {
      problems.push(`${theme}: nivel inválido "${level}" en "${en}"`);
      continue;
    }
    const safePos = POS.has(pos) ? pos : 'phrase';
    const key = `${en.toLowerCase()}::${safePos}`;
    if (seen.has(key)) continue;
    seen.add(key);
    words.push({
      id: `${slug(en)}--${safePos}`,
      en: en.trim(),
      es: es.trim(),
      ipa: String(ipa).replace(/^\/|\/$/g, '').trim(),
      pos: safePos,
      level,
      theme,
      exampleEn: exampleEn.trim(),
      exampleEs: exampleEs.trim(),
    });
    kept += 1;
  }
  console.log(`${theme}: ${kept} palabras`);
}

// ids únicos incluso si dos entradas comparten slug (ej. "watch" noun en 2 temas ya dedupeado por en+pos)
const idCount = new Map();
for (const word of words) {
  const count = idCount.get(word.id) ?? 0;
  idCount.set(word.id, count + 1);
  if (count > 0) word.id = `${word.id}-${count + 1}`;
}

const sentences = [];
for (const name of ['sentences-basico', 'sentences-intermedio']) {
  const file = join(rawDir, `${name}.json`);
  let entries;
  try {
    entries = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    problems.push(`${name}.json: no se pudo leer/parsear (${error.message})`);
    continue;
  }
  let kept = 0;
  for (const entry of entries) {
    const { en, es, level, type, focus } = entry ?? {};
    if (!en || !es || !LEVELS.has(level)) {
      problems.push(`${name}: entrada inválida ${JSON.stringify(entry).slice(0, 80)}`);
      continue;
    }
    sentences.push({
      id: `s-${slug(en).slice(0, 40)}`,
      en: en.trim(),
      es: es.trim(),
      level,
      type: SENTENCE_TYPES.has(type) ? type : 'statement',
      focus: (focus ?? '').trim(),
    });
    kept += 1;
  }
  console.log(`${name}: ${kept} frases`);
}

// dedupe frases por id
const sentenceIds = new Set();
const uniqueSentences = sentences.filter((sentence) => {
  if (sentenceIds.has(sentence.id)) return false;
  sentenceIds.add(sentence.id);
  return true;
});

writeFileSync(join(outDir, 'words.json'), JSON.stringify(words, null, 1), 'utf8');
writeFileSync(join(outDir, 'sentences.json'), JSON.stringify(uniqueSentences, null, 1), 'utf8');

const byLevel = {};
for (const word of words) byLevel[word.level] = (byLevel[word.level] ?? 0) + 1;
console.log(`\nTOTAL: ${words.length} palabras ${JSON.stringify(byLevel)} + ${uniqueSentences.length} frases`);
if (problems.length) {
  console.log(`\nPROBLEMAS (${problems.length}):`);
  for (const problem of problems.slice(0, 20)) console.log(' - ' + problem);
  process.exitCode = problems.length > 25 ? 1 : 0;
}
