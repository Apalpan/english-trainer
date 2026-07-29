// Invariantes del motor Trainer English. Correr tras tocar motor o dataset:
//   npm run sanity
// Falla con exit 1 si cualquier invariante se rompe.

// shim de localStorage para Node: el motor debe funcionar sin persistencia
const memoryStore = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (key: string) => memoryStore.get(key) ?? null,
  setItem: (key: string, value: string) => void memoryStore.set(key, value),
  removeItem: (key: string) => void memoryStore.delete(key),
};

import { WORDS, SENTENCES, MINIMAL_PAIRS } from '../src/data';
import { buildWordChoices } from '../src/lib/distractors';
import { COMBO_TIERS, comboAfterFail, computeXp, getComboTier, getRankForElo, RANKS } from '../src/lib/gameSystem';
import { normalizeSpoken, scorePronunciation, wordSimilarity } from '../src/lib/pronunciation';
import { calculateSessionMetrics } from '../src/lib/scoring';
import { buildWordQueue, filterPool, reinsertAfterFail } from '../src/lib/sessionQueue';
import { gradeWord, loadWordProgress } from '../src/lib/srs';
import type { UserAnswer } from '../src/types';

let failures = 0;
const check = (name: string, condition: boolean, detail = '') => {
  if (condition) {
    console.log(`  ok  ${name}`);
  } else {
    failures += 1;
    console.error(`FALLA  ${name}${detail ? ` — ${detail}` : ''}`);
  }
};

/* ---------- dataset ---------- */
console.log('\n[dataset]');
check('≥800 palabras', WORDS.length >= 800, `hay ${WORDS.length}`);
check('≥120 frases', SENTENCES.length >= 120, `hay ${SENTENCES.length}`);
check('35 pares mínimos', MINIMAL_PAIRS.length === 35, `hay ${MINIMAL_PAIRS.length}`);

const ids = new Set(WORDS.map((word) => word.id));
check('ids únicos', ids.size === WORDS.length, `${WORDS.length - ids.size} duplicados`);

const validPos = new Set(['noun', 'verb', 'adjective', 'adverb', 'preposition', 'phrase', 'connector']);
const validLevel = new Set(['A1', 'A2', 'B1', 'B2']);
const badEntries = WORDS.filter(
  (word) => !validPos.has(word.pos) || !validLevel.has(word.level) || !word.en || !word.es || !word.ipa || !word.exampleEn || !word.exampleEs,
);
check('todas las entradas completas y válidas', badEntries.length === 0, badEntries.slice(0, 3).map((word) => word.en).join(', '));

const themes = new Set(WORDS.map((word) => word.theme));
check('9 temas presentes', themes.size === 9, [...themes].join(','));

/* ---------- normalización ---------- */
console.log('\n[normalización de habla]');
check(
  "contracciones: don't → do not",
  normalizeSpoken("I don't know").join(' ') === 'i do not know',
  normalizeSpoken("I don't know").join(' '),
);
check(
  "i'm → i am",
  normalizeSpoken("I'm late").join(' ') === 'i am late',
  normalizeSpoken("I'm late").join(' '),
);
check(
  'números: 9 → nine, 45 → forty five',
  normalizeSpoken('I have 9 of 45').join(' ') === 'i have nine of forty five',
  normalizeSpoken('I have 9 of 45').join(' '),
);
check('puntuación fuera', normalizeSpoken('Hello, world!').join(' ') === 'hello world');

/* ---------- similitud y homófonos ---------- */
console.log('\n[similitud]');
check('idénticas = 1', wordSimilarity('ship', 'ship') === 1);
check('homófonos = 1 (to/two)', wordSimilarity('to', 'two') === 1);
check('ship vs sheep < 0.85 (el par mínimo NO se regala)', wordSimilarity('ship', 'sheep') < 0.85, String(wordSimilarity('ship', 'sheep')));
check('cerca: meeting vs meting ≥ 0.6', wordSimilarity('meeting', 'meting') >= 0.6);

/* ---------- score de pronunciación ---------- */
console.log('\n[pronunciación]');
const perfect = scorePronunciation('I have a meeting at nine', ['i have a meeting at nine']);
check('frase perfecta = 100', perfect.score === 100, String(perfect.score));

const empty = scorePronunciation('I have a meeting', []);
check('sin transcript = 0 con todas miss', empty.score === 0 && empty.words.every((word) => word.status === 'miss'));

const homophone = scorePronunciation('I want to go', ['i want two go']);
check('homófono acreditado (to/two) = 100', homophone.score === 100, String(homophone.score));

const partial = scorePronunciation('The concrete pour is scheduled for Friday', ['the concrete pour is for friday']);
check('palabra omitida baja el score', partial.score < 100 && partial.score >= 60, String(partial.score));
check('la omitida marca miss', partial.words.some((word) => word.word === 'scheduled' && word.status === 'miss'));

const best = scorePronunciation('ship', ['sheep', 'ship', 'chip']);
check('elige la mejor alternativa', best.score === 100, String(best.score));

const contraction = scorePronunciation("I don't have time", ['i do not have time']);
check('contracción vs expandida = 100', contraction.score === 100, String(contraction.score));

const numberCase = scorePronunciation('I have a meeting at 9', ['i have a meeting at nine']);
check('dígito vs palabra = 100', numberCase.score === 100, String(numberCase.score));

/* ---------- distractores ---------- */
console.log('\n[distractores]');
const pool = filterPool(WORDS, ['work', 'daily-home', 'verbs-core'], ['A1', 'A2', 'B1']);
let choiceProblems = 0;
for (let i = 0; i < 200; i += 1) {
  const word = pool[Math.floor(Math.random() * pool.length)];
  const direction = Math.random() < 0.5 ? 'enToEs' : 'esToEn';
  const choices = buildWordChoices(word, pool, direction);
  const labels = new Set(choices.map((choice) => choice.label.toLowerCase()));
  const correct = choices.filter((choice) => choice.isCorrect);
  const expected = direction === 'enToEs' ? word.es : word.en;
  if (choices.length !== 4 || labels.size !== 4 || correct.length !== 1 || correct[0].label !== expected) {
    choiceProblems += 1;
  }
}
check('200 rondas: 4 opciones únicas, 1 correcta exacta', choiceProblems === 0, `${choiceProblems} rondas malas`);

const tinyPool = pool.slice(0, 4);
const tinyChoices = buildWordChoices(tinyPool[0], tinyPool, 'enToEs');
check('pool mínimo de 4 funciona', tinyChoices.length === 4 && tinyChoices.filter((choice) => choice.isCorrect).length === 1);

/* ---------- SRS ---------- */
console.log('\n[SRS]');
const testId = WORDS[0].id;
memoryStore.delete('trainerenglish-v1:words');
let progress = gradeWord(testId, 'good');
check('good: caja 0 → 1', progress.box === 1);
progress = gradeWord(testId, 'good');
progress = gradeWord(testId, 'good');
progress = gradeWord(testId, 'good');
progress = gradeWord(testId, 'good');
check('5 good: caja 5 (dominada)', progress.box === 5, `caja ${progress.box}`);
progress = gradeWord(testId, 'good');
check('caja no pasa de 5', progress.box === 5);
progress = gradeWord(testId, 'fail');
check('fail: vuelve a caja 0 y registra lapse', progress.box === 0 && progress.failCount === 1);
check('persistió en storage', loadWordProgress()[testId]?.failCount === 1);

/* ---------- cola de sesión ---------- */
console.log('\n[cola de sesión]');
memoryStore.delete('trainerenglish-v1:words');
const queue = buildWordQueue(pool, 25);
check('respeta amount', queue.length === 25, String(queue.length));
check('sin duplicados en cola', new Set(queue.map((word) => word.id)).size === 25);
const reinserted = reinsertAfterFail(queue, queue[0], 0);
check('reinserción a +3', reinserted.length === 26 && reinserted[4].id === queue[0].id, `en posición ${reinserted.findIndex((w, i) => i > 0 && w.id === queue[0].id)}`);

/* ---------- game system ---------- */
console.log('\n[game system]');
check('tiers de combo ordenados', COMBO_TIERS.every((tier, index) => index === 0 || tier.min > COMBO_TIERS[index - 1].min));
check('comboAfterFail baja UN tier (8 → 3)', comboAfterFail(8) === 3, String(comboAfterFail(8)));
check('comboAfterFail en tier 0 = 0', comboAfterFail(2) === 0);
check('comboAfterFail desde Flow (20 → 10)', comboAfterFail(20) === 10, String(comboAfterFail(20)));
const xpSlow = computeXp({ isCorrect: true, level: 'B1', responseTimeMs: 9000, targetTimeMs: 5500, comboAfterAnswer: 1 });
const xpFast = computeXp({ isCorrect: true, level: 'B1', responseTimeMs: 1000, targetTimeMs: 5500, comboAfterAnswer: 1 });
check('velocidad da bonus pero capado < 1.5×', xpFast > xpSlow && xpFast <= xpSlow * 1.6, `${xpSlow} vs ${xpFast}`);
check('fallo = 0 XP', computeXp({ isCorrect: false, level: 'A1', responseTimeMs: 1000, targetTimeMs: 5500, comboAfterAnswer: 0 }) === 0);
check('rangos cubren 500-3500 sin huecos', RANKS.every((rank, index) => index === 0 || rank.minElo === RANKS[index - 1].maxElo + 1));
check('getRankForElo bajo 500 = primero', getRankForElo(100).index === 0);
check('getComboTier(18) = Native mode', getComboTier(18).tier === 4);

/* ---------- scoring ELO ---------- */
console.log('\n[scoring]');
const makeAnswers = (correct: number, total: number): UserAnswer[] =>
  Array.from({ length: total }, (_, index) => ({
    exerciseId: `t-${index}`,
    prompt: 'test',
    input: 'x',
    correctAnswer: 'x',
    isCorrect: index < correct,
    responseTimeMs: 3000,
    level: 'A2' as const,
  }));

const goodSession = calculateSessionMetrics({ answers: makeAnswers(14, 15), totalTimeMs: 45000, kind: 'vocabArena', sessions: [] });
const badSession = calculateSessionMetrics({ answers: makeAnswers(4, 15), totalTimeMs: 45000, kind: 'vocabArena', sessions: [] });
check('mejor precisión → más ELO', goodSession.eloDelta > badSession.eloDelta, `${goodSession.eloDelta} vs ${badSession.eloDelta}`);
check('ELO en rango [500,3500]', goodSession.generalElo >= 500 && goodSession.generalElo <= 3500);
check('sesión vacía sin NaN', !Number.isNaN(calculateSessionMetrics({ answers: [], totalTimeMs: 0, kind: 'blitz', sessions: [] }).generalElo));

const speakingAnswers: UserAnswer[] = makeAnswers(6, 8).map((answer) => ({ ...answer, pronScore: 80 }));
const speakingSession = calculateSessionMetrics({ answers: speakingAnswers, totalTimeMs: 90000, kind: 'speakingLab', sessions: [], heroScore: 80 });
check('speaking usa pronAvg', speakingSession.pronAvg === 80 && speakingSession.score === 80);

/* ---------- pares mínimos ---------- */
console.log('\n[pares mínimos]');
check('sin pares duplicados', new Set(MINIMAL_PAIRS.map((pair) => `${pair.a}|${pair.b}`)).size === MINIMAL_PAIRS.length);
check('a ≠ b en todos', MINIMAL_PAIRS.every((pair) => pair.a !== pair.b));
check('todos con contraste y explicación', MINIMAL_PAIRS.every((pair) => pair.contrast && pair.why.length > 20));

/* ---------- conversación: escenarios ---------- */
console.log('\n[escenarios de conversación]');
const { SCENARIOS } = await import('../src/conversation/scenarios');
check('5 escenarios', SCENARIOS.length === 5);
check('ids únicos de escenario', new Set(SCENARIOS.map((scenario) => scenario.id)).size === 5);
check('6 turnos por escenario', SCENARIOS.every((scenario) => scenario.turns.length === 6));
const badTurns = SCENARIOS.flatMap((scenario) =>
  scenario.turns.filter(
    (turn) =>
      !turn.tutorEn || !turn.tutorEs || !turn.objectiveEs || !turn.hintEs ||
      turn.expected.length < 2 || turn.targetVocab.length < 2 ||
      turn.expected.some((answer) => !answer.text || answer.keywords.length < 2 || answer.keywords.some((keyword) => keyword.includes(' '))),
  ),
);
check('turnos completos (modelos, keywords 1-palabra, vocab)', badTurns.length === 0, `${badTurns.length} turnos malos`);
const vocabMiss = SCENARIOS.flatMap((scenario) =>
  scenario.turns.filter((turn) =>
    turn.targetVocab.some((target) =>
      !turn.expected.some((answer) => answer.text.toLowerCase().includes(target)),
    ),
  ),
);
check('targetVocab aparece en alguna respuesta modelo', vocabMiss.length === 0, `${vocabMiss.length} turnos con vocab huérfano`);

/* ---------- conversación: evaluador ---------- */
console.log('\n[evaluador conversacional]');
const { evaluateTurn, checkGrammar, GRAMMAR_RULES } = await import('../src/conversation/evaluator');
const sampleTurn = SCENARIOS[0].turns[0]; // "What's your name?" → nice to meet you

const perfectEval = evaluateTurn({
  turn: sampleTurn,
  transcripts: [sampleTurn.expected[0].text.toLowerCase()],
  durationMs: 3500,
  inputMode: 'voice',
});
check('respuesta modelo exacta → overall alto', perfectEval.overall >= 85, `overall ${perfectEval.overall}`);
check('5 skills evaluadas', perfectEval.skills.length === 5);
check('pasa el umbral', perfectEval.passed);

const emptyEval = evaluateTurn({ turn: sampleTurn, transcripts: [''], durationMs: 2000, inputMode: 'voice' });
check('respuesta vacía → overall bajo y no pasa', emptyEval.overall < 40 && !emptyEval.passed, `overall ${emptyEval.overall}`);

const textEval = evaluateTurn({
  turn: sampleTurn,
  transcripts: ['hello my name is carlos nice to meet you'],
  durationMs: 0,
  inputMode: 'text',
});
check('modo texto: pronunciación y fluidez = null', textEval.skills.filter((skill) => skill.score === null).length === 2);
check('modo texto: overall sigue calculando', textEval.overall > 60, String(textEval.overall));

const grammarEval = evaluateTurn({
  turn: sampleTurn,
  transcripts: ['i have thirty years and i am agree with you'],
  durationMs: 4000,
  inputMode: 'voice',
});
check('detecta "I have 30 years" + "I am agree"', grammarEval.corrections.length === 2, grammarEval.corrections.map((hit) => hit.ruleId).join(','));

check('reglas sin falsos positivos en frases correctas', [
  'i am thirty years old',
  'people are working on the site',
  'i agree with the proposal',
  'it depends on the schedule',
  'i do not have time today',
  'many people attend the meeting',
].every((sentence) => checkGrammar(sentence).length === 0));
check('≥14 reglas de gramática cargadas', GRAMMAR_RULES.length >= 14, String(GRAMMAR_RULES.length));

const fluencySlow = evaluateTurn({ turn: sampleTurn, transcripts: ['hello my name is ana nice to meet you'], durationMs: 30000, inputMode: 'voice' });
const fluencyGood = evaluateTurn({ turn: sampleTurn, transcripts: ['hello my name is ana nice to meet you'], durationMs: 4500, inputMode: 'voice' });
const slowScore = fluencySlow.skills.find((skill) => skill.skill === 'fluency')?.score ?? 0;
const goodScore = fluencyGood.skills.find((skill) => skill.skill === 'fluency')?.score ?? 0;
check('fluidez premia ritmo natural sobre lento', goodScore > slowScore, `${goodScore} vs ${slowScore}`);

/* ---------- conversación: progreso ---------- */
console.log('\n[progreso conversacional]');
const { saveRecord, loadProfile, estimateLevel, skillStates, recommendScenario, recurringErrors } = await import('../src/conversation/progress');
memoryStore.delete('trainerenglish-v1:conversation');
check('perfil vacío → sin diagnóstico', estimateLevel(loadProfile().records).level === null);
const fakeRecord = (overall: number, level: 'A1' | 'A2' | 'B1', daysAgo: number): Parameters<typeof saveRecord>[0] => ({
  id: `test-${Math.random()}`,
  scenarioId: 'daily',
  scenarioTitle: 'Test',
  level,
  dateISO: new Date(Date.now() - daysAgo * 86400000).toISOString(),
  durationMs: 300000,
  turnsDone: 6,
  turnsTotal: 6,
  skillAvgs: { clarity: overall, grammar: overall, pronunciation: overall },
  overall,
  errorRuleIds: overall < 70 ? ['am-agree', 'am-agree'] : [],
  voiceAnswers: 6,
});
saveRecord(fakeRecord(75, 'A1', 2));
saveRecord(fakeRecord(80, 'A1', 1));
check('A1 dominado → nivel A1', estimateLevel(loadProfile().records).level === 'A1');
saveRecord(fakeRecord(72, 'A2', 0));
check('A2 con ≥70 → nivel A2', estimateLevel(loadProfile().records).level === 'A2');
const states = skillStates(loadProfile().records);
check('skillStates devuelve 5 skills', states.length === 5);
check('claridad tiene promedio', states.find((state) => state.skill === 'clarity')?.current !== null);
const nextReco = recommendScenario(loadProfile().records, SCENARIOS);
check('recomienda un escenario válido', SCENARIOS.some((scenario) => scenario.id === nextReco.id));
saveRecord(fakeRecord(60, 'A2', 0));
check('errores recurrentes detectados', recurringErrors(loadProfile().records)[0]?.ruleId === 'am-agree');

console.log(failures ? `\n${failures} FALLAS` : '\nMOTOR SANO ✅');
process.exit(failures ? 1 : 0);
