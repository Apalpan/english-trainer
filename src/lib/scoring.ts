// ELO por sesión: rendimiento observado vs esperado contra la dificultad de lo
// practicado. General + por modo. El ELO es la única métrica de habilidad del sistema.

import type { CEFRLevel, DrillKind, SessionMetrics, TrainingSession, UserAnswer } from '../types';
import { getTargetTimeMs } from './gameSystem';

const clamp = (min: number, max: number, value: number) => Math.min(max, Math.max(min, value));

const LEVEL_RATING: Record<CEFRLevel, number> = { A1: 950, A2: 1300, B1: 1700, B2: 2100 };

const DRILL_RATING_OFFSET: Record<DrillKind, number> = {
  vocabArena: 0,
  blitz: 30,
  listening: 80,
  flashCards: -60,
  speakingLab: 180,
  pronunciation: 120,
};

const levelTagFromElo = (elo: number) => {
  if (elo >= 2600) return 'Inglés de alto rendimiento';
  if (elo >= 2100) return 'Intermedio sólido';
  if (elo >= 1600) return 'Intermedio en marcha';
  if (elo >= 1000) return 'Base en construcción';
  return 'Arrancando el sistema';
};

const eloFromHistory = (sessions: TrainingSession[], kind?: DrillKind) => {
  const source = kind ? sessions.find((session) => session.kind === kind) : sessions[0];
  if (!source) return 1000;
  return kind ? source.metrics.modeElo ?? 1000 : source.metrics.generalElo ?? 1000;
};

const difficultyRating = (answers: UserAnswer[], kind: DrillKind): number => {
  const levels = answers.map((answer) => answer.level).filter((level): level is CEFRLevel => Boolean(level));
  const base = levels.length
    ? levels.reduce((sum, level) => sum + LEVEL_RATING[level], 0) / levels.length
    : 1300;
  return base + DRILL_RATING_OFFSET[kind];
};

export interface SessionInput {
  answers: UserAnswer[];
  totalTimeMs: number;
  kind: DrillKind;
  sessions: TrainingSession[];
  /** score héroe alternativo (blitz: aciertos; speaking: pron promedio) */
  heroScore?: number;
}

export const calculateSessionMetrics = ({ answers, totalTimeMs, kind, sessions, heroScore }: SessionInput): SessionMetrics => {
  const total = answers.length;
  const correct = answers.filter((answer) => answer.isCorrect).length;
  const accuracy = total ? Math.round((correct / total) * 100) : 0;
  const averageTimeMs = total ? Math.round(totalTimeMs / total) : 0;

  const pronScores = answers.map((answer) => answer.pronScore).filter((score): score is number => score !== undefined);
  const pronAvg = pronScores.length ? Math.round(pronScores.reduce((sum, score) => sum + score, 0) / pronScores.length) : undefined;

  const targetTime = getTargetTimeMs(kind);
  const speedScore = total ? clamp(0, 1, targetTime / Math.max(1, averageTimeMs)) : 0;

  // rendimiento observado 0..1: precisión manda; velocidad afina; speaking usa pron
  const performance =
    kind === 'speakingLab' || kind === 'pronunciation'
      ? clamp(0, 1, ((pronAvg ?? accuracy) / 100) * 0.85 + (accuracy / 100) * 0.15)
      : clamp(0, 1, (accuracy / 100) * 0.75 + speedScore * 0.25);

  const difficulty = difficultyRating(answers, kind);
  const generalStart = eloFromHistory(sessions);
  const modeStart = eloFromHistory(sessions, kind);
  const kindPlayed = sessions.filter((session) => session.kind === kind).length;
  const kFactor = kindPlayed < 8 ? 40 : 24;

  const expectedGeneral = 1 / (1 + Math.pow(10, (difficulty - generalStart) / 400));
  const expectedMode = 1 / (1 + Math.pow(10, (difficulty - modeStart) / 400));
  const eloDelta = Math.round(kFactor * (performance - expectedGeneral));
  const modeEloDelta = Math.round(kFactor * (performance - expectedMode));
  const generalElo = clamp(500, 3500, Math.round(generalStart + eloDelta));
  const modeElo = clamp(500, 3500, Math.round(modeStart + modeEloDelta));

  return {
    accuracy,
    totalTimeMs,
    averageTimeMs,
    score: heroScore ?? correct,
    elo: generalElo,
    generalElo,
    modeElo,
    eloDelta,
    modeEloDelta,
    xpEarned: 0,
    bestCombo: 0,
    levelTag: levelTagFromElo(generalElo),
    status: statusText(kind, accuracy, pronAvg),
    focus: focusText(kind, answers, accuracy, pronAvg),
    pronAvg,
  };
};

const statusText = (kind: DrillKind, accuracy: number, pronAvg?: number): string => {
  if (kind === 'speakingLab' || kind === 'pronunciation') {
    const score = pronAvg ?? accuracy;
    if (score >= 85) return 'Hablas y te entienden';
    if (score >= 65) return 'Comprensible con detalles por pulir';
    return 'Fase de calibración vocal';
  }
  if (accuracy >= 92) return 'Vocabulario sólido';
  if (accuracy >= 75) return 'Buen avance con fugas puntuales';
  return 'Precisión en riesgo: baja la dificultad';
};

const focusText = (kind: DrillKind, answers: UserAnswer[], accuracy: number, pronAvg?: number): string[] => {
  const focus: string[] = [];
  const failed = answers.filter((answer) => !answer.isCorrect);

  const themeCount = new Map<string, number>();
  for (const answer of failed) {
    if (answer.theme) themeCount.set(answer.theme, (themeCount.get(answer.theme) ?? 0) + 1);
  }
  const worstTheme = [...themeCount.entries()].sort((a, b) => b[1] - a[1])[0];
  if (worstTheme && worstTheme[1] >= 2) focus.push(`Refuerza el tema con más fallos: ${worstTheme[0]} (${worstTheme[1]} errores).`);

  const failedWords = failed
    .filter((answer) => answer.wordId)
    .slice(0, 4)
    .map((answer) => answer.correctAnswer);
  if (failedWords.length) focus.push(`Palabras a repasar: ${failedWords.join(', ')}.`);

  if (kind === 'speakingLab' || kind === 'pronunciation') {
    if ((pronAvg ?? 0) < 70) focus.push('Escucha el modelo completo antes de hablar y baja la velocidad del audio a 0.75×.');
    else focus.push('Sube la velocidad del audio o pasa a frases más largas: tu inteligibilidad ya es funcional.');
  } else if (accuracy >= 90) {
    focus.push('Precisión alta: sube de nivel (A2→B1) o agrega un tema nuevo.');
  } else if (accuracy < 70) {
    focus.push('Reduce a un solo tema y repite la sesión: menos amplitud, más profundidad.');
  }

  if (!focus.length) focus.push('Sesión pareja: mantén la cadencia diaria para consolidar la memoria a largo plazo.');
  return focus.slice(0, 3);
};
