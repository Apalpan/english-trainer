// Dominio de la conversación guiada: escenarios, turnos, feedback y progreso.
// Los escenarios son datos tipados (mock estructurado); el evaluador es local y
// basado en reglas + alineamiento de voz. Puntos de conexión futuros marcados
// en evaluator.ts y progress.ts.

import type { WordFeedback } from '../lib/pronunciation';

export type SkillKey = 'pronunciation' | 'fluency' | 'grammar' | 'vocabulary' | 'clarity';

export const SKILL_META: Record<SkillKey, { label: string; short: string }> = {
  pronunciation: { label: 'Pronunciación', short: 'Pron' },
  fluency: { label: 'Fluidez', short: 'Fluidez' },
  grammar: { label: 'Gramática', short: 'Gram' },
  vocabulary: { label: 'Vocabulario', short: 'Vocab' },
  clarity: { label: 'Claridad', short: 'Claridad' },
};

export const SKILL_ORDER: SkillKey[] = ['clarity', 'pronunciation', 'grammar', 'vocabulary', 'fluency'];

export type ScenarioId = 'daily' | 'travel' | 'meeting' | 'interview' | 'presentation';
export type ScenarioLevel = 'A1' | 'A2' | 'B1';

export interface ExpectedAnswer {
  /** respuesta modelo completa, hablable */
  text: string;
  /** palabras de contenido que cualquier respuesta válida debería cubrir */
  keywords: string[];
}

export interface ScenarioTurn {
  tutorEn: string;
  tutorEs: string;
  objectiveEs: string;
  hintEs: string;
  expected: ExpectedAnswer[];
  targetVocab: string[];
}

export interface Scenario {
  id: ScenarioId;
  title: string;
  situationEs: string;
  level: ScenarioLevel;
  turns: ScenarioTurn[];
}

/* ---------- evaluación de un turno ---------- */

export interface SkillScore {
  skill: SkillKey;
  /** 0-100; null cuando la señal no existe (ej: pronunciación sin voz) */
  score: number | null;
  noteEs: string;
}

export interface GrammarHit {
  ruleId: string;
  wrong: string;
  right: string;
  explainEs: string;
}

export type AnswerInputMode = 'voice' | 'text';

export interface TurnFeedback {
  /** lo que se entendió (mejor transcript) o lo que se escribió */
  transcript: string;
  inputMode: AnswerInputMode;
  /** respuesta modelo más cercana a lo dicho */
  bestExpected: ExpectedAnswer;
  /** diff palabra a palabra vs la respuesta modelo */
  words: WordFeedback[];
  skills: SkillScore[];
  corrections: GrammarHit[];
  /** promedio ponderado de las señales disponibles, 0-100 */
  overall: number;
  passed: boolean;
}

/* ---------- registro persistente ---------- */

export interface ConversationRecord {
  id: string;
  scenarioId: ScenarioId;
  scenarioTitle: string;
  level: ScenarioLevel;
  dateISO: string;
  durationMs: number;
  turnsDone: number;
  turnsTotal: number;
  /** promedio por skill de la sesión (solo señales disponibles) */
  skillAvgs: Partial<Record<SkillKey, number>>;
  overall: number;
  /** ids de reglas de gramática disparadas, con repetición */
  errorRuleIds: string[];
  /** cuántas respuestas fueron por voz (vs escritas) */
  voiceAnswers: number;
}

export interface ConversationProfile {
  records: ConversationRecord[];
  /** sesiones de conversación objetivo por semana */
  weeklyTarget: number;
}
