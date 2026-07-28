// Capa de juego GEN+ para inglés: combos, XP, rangos, meta diaria y récords.
// El ELO (scoring.ts) es la única métrica de habilidad; el XP es feedback,
// nunca gatea el rango. Todo vive en localStorage.

import type { CEFRLevel, DrillKind } from '../types';
import { readJson, writeJson } from './storage';

const XP_KEY = 'trainerenglish-v1:game:xp';
const DAILY_KEY = 'trainerenglish-v1:game:daily';
const STREAK_KEY = 'trainerenglish-v1:game:streak';
const RECORDS_KEY = 'trainerenglish-v1:game:records';

/* ---------- combo ---------- */

export interface ComboTier {
  min: number;
  multiplier: number;
  label: string;
  /** 0..4 — la UI mapea a la rampa de chroma azul→cyan */
  tier: 0 | 1 | 2 | 3 | 4;
}

export const COMBO_TIERS: ComboTier[] = [
  { min: 0, multiplier: 1.0, label: '', tier: 0 },
  { min: 3, multiplier: 1.2, label: 'On fire', tier: 1 },
  { min: 6, multiplier: 1.5, label: 'Fluent flow', tier: 2 },
  { min: 10, multiplier: 2.0, label: 'Unstoppable', tier: 3 },
  { min: 18, multiplier: 3.0, label: 'Native mode', tier: 4 },
];

export const getComboTier = (combo: number): ComboTier => {
  for (let index = COMBO_TIERS.length - 1; index >= 0; index -= 1) {
    if (combo >= COMBO_TIERS[index].min) return COMBO_TIERS[index];
  }
  return COMBO_TIERS[0];
};

/** Umbrales que disparan celebración (sonido + flare). */
export const isComboMilestone = (combo: number) => COMBO_TIERS.some((tier) => tier.min === combo && tier.tier > 0);

/**
 * Al fallar, el combo baja UN tier (no a cero): la estrategia dominante debe ser
 * acertar, no proteger la racha con ansiedad (anti-Duolingo, research de apps).
 */
export const comboAfterFail = (combo: number): number => {
  const tier = getComboTier(combo);
  if (tier.tier === 0) return 0;
  return COMBO_TIERS[tier.tier - 1].min;
};

/* ---------- XP ---------- */

const XP_BASE = 10;

const levelXpMultiplier: Record<CEFRLevel, number> = {
  A1: 1.0,
  A2: 1.3,
  B1: 1.7,
  B2: 2.2,
};

const baseTargetMs = 5500;

const drillTargetFactor: Record<DrillKind, number> = {
  vocabArena: 1.0,
  blitz: 0.7,
  listening: 1.2,
  flashCards: 0.9,
  speakingLab: 2.6,
  pronunciation: 1.1,
};

export const getTargetTimeMs = (drill: DrillKind) => baseTargetMs * drillTargetFactor[drill];

export const computeXp = (params: {
  isCorrect: boolean;
  level: CEFRLevel;
  responseTimeMs: number;
  targetTimeMs: number;
  comboAfterAnswer: number;
}): number => {
  if (!params.isCorrect) return 0;
  const base = XP_BASE * levelXpMultiplier[params.level];
  const ratio = params.responseTimeMs / params.targetTimeMs;
  const speedBonus = ratio >= 1 ? 0 : base * 0.5 * Math.min(1, (1 - ratio) / 0.6);
  const tier = getComboTier(params.comboAfterAnswer);
  return Math.round((base + speedBonus) * tier.multiplier);
};

interface XpState {
  lifetimeXp: number;
  todayXp: number;
  todayDateISO: string;
}

const todayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const isoDaysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export const loadXp = (): XpState => {
  const stored = readJson<XpState>(XP_KEY, { lifetimeXp: 0, todayXp: 0, todayDateISO: todayISO() });
  if (stored.todayDateISO !== todayISO()) return { ...stored, todayXp: 0, todayDateISO: todayISO() };
  return stored;
};

export const addXp = (amount: number): XpState => {
  const current = loadXp();
  const next = { lifetimeXp: current.lifetimeXp + amount, todayXp: current.todayXp + amount, todayDateISO: todayISO() };
  writeJson(XP_KEY, next);
  return next;
};

/* ---------- rangos GEN+ English (función pura del ELO) ---------- */

export interface RankDef {
  id: string;
  name: string;
  minElo: number;
  maxElo: number;
  tagline: string;
  /** 0..8 — chroma del badge sube con el rango */
  index: number;
}

export const RANKS: RankDef[] = [
  { id: 'contacto', name: 'Primer Contacto', minElo: 500, maxElo: 899, tagline: 'Tus primeras 100 palabras', index: 0 },
  { id: 'explorador', name: 'Explorador', minElo: 900, maxElo: 1199, tagline: 'Sobrevives en inglés básico', index: 1 },
  { id: 'constructor', name: 'Constructor', minElo: 1200, maxElo: 1499, tagline: 'Armas frases completas', index: 2 },
  { id: 'conversador', name: 'Conversador', minElo: 1500, maxElo: 1799, tagline: 'Sostienes una conversación real', index: 3 },
  { id: 'comunicador', name: 'Comunicador', minElo: 1800, maxElo: 2199, tagline: 'Te expresas con confianza', index: 4 },
  { id: 'fluido', name: 'Fluido Operativo', minElo: 2200, maxElo: 2599, tagline: 'Trabajas en inglés sin miedo', index: 5 },
  { id: 'orador', name: 'Orador', minElo: 2600, maxElo: 2999, tagline: 'Presentas y negocias en inglés', index: 6 },
  { id: 'bilingue', name: 'Bilingüe Funcional', minElo: 3000, maxElo: 3299, tagline: 'Piensas en dos idiomas', index: 7 },
  { id: 'singularidad', name: 'Singularidad GEN+', minElo: 3300, maxElo: 3500, tagline: 'El límite superior del sistema', index: 8 },
];

export const getRankForElo = (elo: number): RankDef =>
  RANKS.find((rank) => elo >= rank.minElo && elo <= rank.maxElo) ?? (elo < 500 ? RANKS[0] : RANKS[RANKS.length - 1]);

export const getNextRank = (rank: RankDef): RankDef | null => RANKS[rank.index + 1] ?? null;

export const getRankProgress = (elo: number): number => {
  const rank = getRankForElo(elo);
  const next = getNextRank(rank);
  if (!next) return 1;
  return Math.min(1, Math.max(0, (elo - rank.minElo) / (next.minElo - rank.minElo)));
};

/* ---------- meta diaria + racha de días ---------- */

export interface DailyGoalState {
  targetOps: number;
  completedOpsToday: number;
  dateISO: string;
}

export const DAILY_GOAL_PRESETS = [25, 50, 100] as const;

export const loadDailyGoal = (): DailyGoalState => {
  const stored = readJson<DailyGoalState>(DAILY_KEY, { targetOps: 50, completedOpsToday: 0, dateISO: todayISO() });
  if (stored.dateISO !== todayISO()) return { targetOps: stored.targetOps, completedOpsToday: 0, dateISO: todayISO() };
  return stored;
};

export const setDailyTarget = (targetOps: number): DailyGoalState => {
  const next = { ...loadDailyGoal(), targetOps };
  writeJson(DAILY_KEY, next);
  return next;
};

export interface StreakState {
  dayStreak: number;
  bestDayStreak: number;
  lastActiveDateISO: string | null;
}

export const loadDayStreak = (): StreakState =>
  readJson<StreakState>(STREAK_KEY, { dayStreak: 0, bestDayStreak: 0, lastActiveDateISO: null });

/** +1 palabra practicada hoy. Devuelve el estado y si la meta se acaba de cumplir. */
export const registerOperation = (): { daily: DailyGoalState; streak: StreakState; goalJustCompleted: boolean } => {
  const daily = loadDailyGoal();
  const wasComplete = daily.completedOpsToday >= daily.targetOps;
  const nextDaily = { ...daily, completedOpsToday: daily.completedOpsToday + 1 };
  writeJson(DAILY_KEY, nextDaily);

  let streak = loadDayStreak();
  const goalJustCompleted = !wasComplete && nextDaily.completedOpsToday >= nextDaily.targetOps;
  if (goalJustCompleted && streak.lastActiveDateISO !== todayISO()) {
    const continued = streak.lastActiveDateISO === isoDaysAgo(1);
    const dayStreak = continued ? streak.dayStreak + 1 : 1;
    streak = { dayStreak, bestDayStreak: Math.max(streak.bestDayStreak, dayStreak), lastActiveDateISO: todayISO() };
    writeJson(STREAK_KEY, streak);
  }
  return { daily: nextDaily, streak, goalJustCompleted };
};

/* ---------- récords ---------- */

export interface RecordsState {
  bestComboEver: number;
  bestComboDrill: DrillKind | null;
  bestAccuracyByDrill: Partial<Record<DrillKind, number>>;
  bestEloEver: number;
  bestPronScore: number;
}

export const loadRecords = (): RecordsState =>
  readJson<RecordsState>(RECORDS_KEY, {
    bestComboEver: 0,
    bestComboDrill: null,
    bestAccuracyByDrill: {},
    bestEloEver: 0,
    bestPronScore: 0,
  });

export interface SessionRecordResult {
  newBestCombo: boolean;
  newBestAccuracy: boolean;
  newBestElo: boolean;
  newBestPron: boolean;
}

export const registerSessionRecords = (params: {
  drill: DrillKind;
  bestComboSession: number;
  accuracy: number;
  generalElo: number;
  pronAvg?: number;
}): SessionRecordResult => {
  const records = loadRecords();
  const result: SessionRecordResult = { newBestCombo: false, newBestAccuracy: false, newBestElo: false, newBestPron: false };

  if (params.bestComboSession > records.bestComboEver && params.bestComboSession >= 5) {
    records.bestComboEver = params.bestComboSession;
    records.bestComboDrill = params.drill;
    result.newBestCombo = true;
  }
  const bestAccuracy = records.bestAccuracyByDrill[params.drill] ?? 0;
  if (params.accuracy > bestAccuracy && params.accuracy >= 80) {
    records.bestAccuracyByDrill[params.drill] = params.accuracy;
    result.newBestAccuracy = true;
  }
  if (params.generalElo > records.bestEloEver) {
    const previous = records.bestEloEver;
    records.bestEloEver = params.generalElo;
    result.newBestElo = previous > 0;
  }
  if (params.pronAvg !== undefined && params.pronAvg > records.bestPronScore && params.pronAvg >= 70) {
    records.bestPronScore = params.pronAvg;
    result.newBestPron = true;
  }
  writeJson(RECORDS_KEY, records);
  return result;
};

/* ---------- anti-frustración ---------- */

export const BREATHER_AFTER_FAILS = 3;
export const SOFT_EXIT_AFTER_FAILS = 5;
