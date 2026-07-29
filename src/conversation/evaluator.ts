// Evaluador local de respuestas conversacionales: 5 señales honestas.
//
//  - claridad      → cobertura de las palabras clave del objetivo comunicativo
//  - pronunciación → alineamiento de voz vs respuesta modelo (motor existente)
//  - gramática     → reglas de errores clásicos del hispanohablante
//  - vocabulario   → uso del vocabulario objetivo del turno
//  - fluidez       → palabras por minuto de la respuesta hablada
//
// PUNTO DE CONEXIÓN FUTURO (LLM): sustituir/matizar `evaluateTurn` con una
// llamada a un modelo (Claude) que reciba {turn, transcript} y devuelva el mismo
// shape `TurnFeedback`. Las reglas locales quedan como fallback offline.

import { normalizeSpoken, scorePronunciation, wordSimilarity } from '../lib/pronunciation';
import type { ExpectedAnswer, GrammarHit, ScenarioTurn, SkillScore, TurnFeedback } from './types';

/* ---------- reglas de gramática: errores clásicos ES→EN ---------- */

interface GrammarRule {
  id: string;
  pattern: RegExp;
  right: string;
  explainEs: string;
}

// Solo patrones con bajísimo riesgo de falso positivo.
export const GRAMMAR_RULES: GrammarRule[] = [
  { id: 'have-years', pattern: /\bi have (\d+|twenty|thirty|forty|fifty) years?\b/, right: 'I am … years old', explainEs: 'La edad en inglés va con "be", no con "have".' },
  { id: 'people-is', pattern: /\bpeople (is|was|has)\b/, right: 'people are', explainEs: '"People" es plural en inglés: people are, people have.' },
  { id: 'am-agree', pattern: /\b(i am|i'm) agree\b/, right: 'I agree', explainEs: '"Agree" es verbo: I agree, sin "am".' },
  { id: 'depend-of', pattern: /\bdepends? of\b/, right: 'depend on', explainEs: 'En inglés se depende "on", no "of".' },
  { id: 'married-with', pattern: /\bmarried with\b/, right: 'married to', explainEs: 'Casado con alguien = "married to".' },
  { id: 'explain-me', pattern: /\bexplain (me|us)\b/, right: 'explain to me', explainEs: '"Explain" necesita "to": explain it to me.' },
  { id: 'make-question', pattern: /\bmake (a |one )?questions?\b/, right: 'ask a question', explainEs: 'Las preguntas se "ask", no se "make".' },
  { id: 'win-money', pattern: /\bwin money\b/, right: 'earn money', explainEs: 'El dinero del trabajo se "earn"; "win" es de premios.' },
  { id: 'assist-to', pattern: /\bassist(ed)? to (the |a )?(meeting|class|event|conference)\b/, right: 'attend the meeting', explainEs: '"Assist" es ayudar; asistir a un evento es "attend".' },
  { id: 'in-this-moment', pattern: /\bin this moment\b/, right: 'right now / at the moment', explainEs: 'Ahora mismo = "right now" o "at the moment".' },
  { id: 'more-better', pattern: /\bmore (better|worse|bigger|easier|cheaper)\b/, right: 'better', explainEs: 'El comparativo no lleva "more" extra: better, no "more better".' },
  { id: 'can-to', pattern: /\b(can|must|should|could) to\b/, right: 'can + verbo', explainEs: 'Tras "can/must/should" el verbo va sin "to".' },
  { id: 'for-to', pattern: /\bfor to\b/, right: 'to', explainEs: 'Para expresar propósito basta "to": I came to learn.' },
  { id: 'no-verb', pattern: /\b(i|we|they) no (have|like|want|need|work|know|speak|understand)\b/, right: "don't + verbo", explainEs: 'La negación usa "don\'t": I don\'t have, no "I no have".' },
  { id: 'much-people', pattern: /\b(much|too much) people\b/, right: 'many people', explainEs: '"People" es contable: many people.' },
  { id: 'is-depend', pattern: /\bis depend\b/, right: 'depends', explainEs: 'El verbo va directo: it depends.' },
];

export const checkGrammar = (transcript: string): GrammarHit[] => {
  const lower = ` ${transcript.toLowerCase()} `;
  const hits: GrammarHit[] = [];
  for (const rule of GRAMMAR_RULES) {
    const match = lower.match(rule.pattern);
    if (match) hits.push({ ruleId: rule.id, wrong: match[0].trim(), right: rule.right, explainEs: rule.explainEs });
  }
  return hits;
};

export const grammarRuleById = (ruleId: string): GrammarRule | undefined =>
  GRAMMAR_RULES.find((rule) => rule.id === ruleId);

/* ---------- coberturas léxicas ---------- */

/** ¿Qué proporción de `targets` aparece (con tolerancia fonética) en las palabras dichas? */
const coverage = (spokenWords: string[], targets: string[]): number => {
  if (!targets.length) return 1;
  let hits = 0;
  for (const target of targets) {
    const lower = target.toLowerCase();
    if (spokenWords.some((word) => wordSimilarity(word, lower) >= 0.8)) hits += 1;
  }
  return hits / targets.length;
};

/* ---------- fluidez ---------- */

/** Curva honesta de wpm hablado para aprendices: pico 90-140, piso 20. */
const fluencyFromWpm = (wordCount: number, durationMs: number): number => {
  if (durationMs <= 0 || wordCount === 0) return 0;
  const wpm = wordCount / (durationMs / 60000);
  if (wpm >= 90 && wpm <= 150) return 100;
  if (wpm < 90) return Math.max(20, Math.round((wpm / 90) * 100));
  // >150 suele ser ruido del ASR o respuesta de una sola palabra: no premiar
  return Math.max(60, Math.round(100 - (wpm - 150) / 3));
};

/* ---------- evaluación del turno ---------- */

const WEIGHTS: Record<string, number> = {
  clarity: 0.28,
  pronunciation: 0.24,
  grammar: 0.2,
  vocabulary: 0.14,
  fluency: 0.14,
};

export const PASS_THRESHOLD = 60;

export const evaluateTurn = (params: {
  turn: ScenarioTurn;
  /** alternativas del ASR, o [textoEscrito] en modo texto */
  transcripts: string[];
  durationMs: number;
  inputMode: 'voice' | 'text';
}): TurnFeedback => {
  const { turn, transcripts, durationMs, inputMode } = params;
  const primary = transcripts[0] ?? '';
  const spokenWords = transcripts.flatMap((transcript) => normalizeSpoken(transcript));

  // mejor respuesta modelo: la de mayor score de alineamiento
  let bestExpected: ExpectedAnswer = turn.expected[0];
  let bestAlign = scorePronunciation(bestExpected.text, transcripts);
  for (const candidate of turn.expected.slice(1)) {
    const align = scorePronunciation(candidate.text, transcripts);
    if (align.score > bestAlign.score) {
      bestAlign = align;
      bestExpected = candidate;
    }
  }

  const clarityScore = Math.round(coverage(spokenWords, bestExpected.keywords) * 100);
  const vocabCoverage = coverage(spokenWords, turn.targetVocab);
  const vocabScore = Math.round(vocabCoverage * 100);

  const corrections = checkGrammar(primary);
  const tooShort = spokenWords.length < 3;
  const grammarScore = Math.max(25, 100 - corrections.length * 18 - (tooShort ? 25 : 0));

  const pronunciationScore = inputMode === 'voice' ? bestAlign.score : null;
  const fluencyScore = inputMode === 'voice' ? fluencyFromWpm(spokenWords.length, durationMs) : null;

  const skills: SkillScore[] = [
    {
      skill: 'clarity',
      score: clarityScore,
      noteEs: clarityScore >= 80
        ? 'Cubriste la idea completa.'
        : `Faltó mencionar: ${bestExpected.keywords.filter((keyword) => !spokenWords.some((word) => wordSimilarity(word, keyword) >= 0.8)).join(', ') || 'detalles del objetivo'}.`,
    },
    {
      skill: 'pronunciation',
      score: pronunciationScore,
      noteEs: pronunciationScore === null
        ? 'Requiere micrófono: respondiste escribiendo.'
        : pronunciationScore >= 85
          ? 'El motor te entendió sin dudar.'
          : 'Revisa las palabras marcadas en rojo y repítelas.',
    },
    {
      skill: 'grammar',
      score: grammarScore,
      noteEs: corrections.length
        ? `${corrections.length} ${corrections.length === 1 ? 'error clásico detectado' : 'errores clásicos detectados'}.`
        : tooShort
          ? 'Respuesta muy corta para evaluar estructura.'
          : 'Sin errores de los clásicos ES→EN.',
    },
    {
      skill: 'vocabulary',
      score: vocabScore,
      noteEs: vocabCoverage >= 0.99
        ? 'Usaste todo el vocabulario objetivo.'
        : `Te faltó usar: ${turn.targetVocab.filter((target) => !spokenWords.some((word) => wordSimilarity(word, target) >= 0.8)).join(', ')}.`,
    },
    {
      skill: 'fluency',
      score: fluencyScore,
      noteEs: fluencyScore === null
        ? 'Se mide solo al hablar.'
        : fluencyScore >= 85
          ? 'Ritmo natural de conversación.'
          : 'Intenta responder de corrido, sin pausas largas.',
    },
  ];

  const available = skills.filter((skill) => skill.score !== null);
  const totalWeight = available.reduce((sum, skill) => sum + WEIGHTS[skill.skill], 0);
  const overall = Math.round(
    available.reduce((sum, skill) => sum + (skill.score ?? 0) * WEIGHTS[skill.skill], 0) / (totalWeight || 1),
  );

  return {
    transcript: bestAlign.bestTranscript || primary,
    inputMode,
    bestExpected,
    words: bestAlign.words,
    skills,
    corrections,
    overall,
    passed: overall >= PASS_THRESHOLD,
  };
};
