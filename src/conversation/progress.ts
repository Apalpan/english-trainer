// Progreso conversacional persistente: nivel estimado, objetivo semanal,
// skill activa, deltas y recomendación de próxima práctica.
//
// PUNTO DE CONEXIÓN FUTURO (backend): estos records viven en localStorage;
// para multi-dispositivo basta sincronizar `ConversationProfile` (clave
// 'trainerenglish-v1:conversation') contra una API con el mismo shape.

import { readJson, writeJson } from '../lib/storage';
import type {
  ConversationProfile,
  ConversationRecord,
  Scenario,
  ScenarioId,
  ScenarioLevel,
  SkillKey,
} from './types';
import { SKILL_META, SKILL_ORDER } from './types';

const PROFILE_KEY = 'trainerenglish-v1:conversation';
const MAX_RECORDS = 100;

export const loadProfile = (): ConversationProfile => {
  const profile = readJson<ConversationProfile>(PROFILE_KEY, { records: [], weeklyTarget: 3 });
  return { records: Array.isArray(profile.records) ? profile.records : [], weeklyTarget: profile.weeklyTarget || 3 };
};

export const saveRecord = (record: ConversationRecord): ConversationProfile => {
  const profile = loadProfile();
  const next: ConversationProfile = {
    ...profile,
    records: [record, ...profile.records].slice(0, MAX_RECORDS),
  };
  writeJson(PROFILE_KEY, next);
  return next;
};

export const setWeeklyTarget = (weeklyTarget: number): ConversationProfile => {
  const next = { ...loadProfile(), weeklyTarget };
  writeJson(PROFILE_KEY, next);
  return next;
};

/* ---------- derivados ---------- */

const LEVEL_ORDER: ScenarioLevel[] = ['A1', 'A2', 'B1'];

/** Nivel estimado: el nivel más alto donde el promedio de las últimas sesiones ≥ 70. */
export const estimateLevel = (records: ConversationRecord[]): { level: ScenarioLevel | null; label: string } => {
  if (!records.length) return { level: null, label: 'Sin diagnóstico' };
  let best: ScenarioLevel = 'A1';
  for (const level of LEVEL_ORDER) {
    const atLevel = records.filter((record) => record.level === level).slice(0, 3);
    if (atLevel.length && atLevel.reduce((sum, record) => sum + record.overall, 0) / atLevel.length >= 70) {
      best = level;
    }
  }
  return { level: best, label: `${best} estimado` };
};

const isoWeekKey = (date: Date): string => {
  // clave lunes-domingo: fecha del lunes de esa semana
  const monday = new Date(date);
  const day = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - day);
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
};

export const weeklyProgress = (profile: ConversationProfile): { done: number; target: number } => {
  const currentWeek = isoWeekKey(new Date());
  const done = profile.records.filter((record) => isoWeekKey(new Date(record.dateISO)) === currentWeek).length;
  return { done, target: profile.weeklyTarget };
};

export interface SkillState {
  skill: SkillKey;
  label: string;
  /** promedio de las últimas 3 sesiones con señal; null sin datos */
  current: number | null;
  /** vs las 3 sesiones anteriores; null sin base de comparación */
  delta: number | null;
}

export const skillStates = (records: ConversationRecord[]): SkillState[] => {
  return SKILL_ORDER.map((skill) => {
    const withSignal = records.filter((record) => record.skillAvgs[skill] !== undefined);
    const recent = withSignal.slice(0, 3);
    const previous = withSignal.slice(3, 6);
    const avg = (items: ConversationRecord[]) =>
      items.length ? Math.round(items.reduce((sum, record) => sum + (record.skillAvgs[skill] ?? 0), 0) / items.length) : null;
    const current = avg(recent);
    const before = avg(previous);
    return {
      skill,
      label: SKILL_META[skill].label,
      current,
      delta: current !== null && before !== null ? current - before : null,
    };
  });
};

/** La skill activa: la más débil con datos; sin datos, claridad (la base). */
export const activeSkill = (records: ConversationRecord[]): SkillState => {
  const states = skillStates(records);
  const withData = states.filter((state) => state.current !== null);
  if (!withData.length) return states[0];
  return withData.reduce((weakest, state) => ((state.current ?? 101) < (weakest.current ?? 101) ? state : weakest));
};

/** Próximo escenario: el menos practicado del nivel actual; si el último salió ≥80, sube de nivel. */
export const recommendScenario = (records: ConversationRecord[], scenarios: Scenario[]): Scenario => {
  if (!records.length) return scenarios.find((scenario) => scenario.id === 'daily') ?? scenarios[0];
  const { level } = estimateLevel(records);
  const lastOverall = records[0]?.overall ?? 0;
  const levelIndex = Math.min(
    LEVEL_ORDER.length - 1,
    Math.max(0, LEVEL_ORDER.indexOf(level ?? 'A1') + (lastOverall >= 80 ? 1 : 0)),
  );
  const targetLevel = LEVEL_ORDER[levelIndex];
  const candidates = scenarios.filter((scenario) => scenario.level === targetLevel);
  const pool = candidates.length ? candidates : scenarios;
  const countByScenario = new Map<ScenarioId, number>();
  for (const record of records) countByScenario.set(record.scenarioId, (countByScenario.get(record.scenarioId) ?? 0) + 1);
  return [...pool].sort((a, b) => (countByScenario.get(a.id) ?? 0) - (countByScenario.get(b.id) ?? 0))[0];
};

/** Errores recurrentes en las últimas 5 sesiones, ordenados por frecuencia. */
export const recurringErrors = (records: ConversationRecord[], limit = 3): Array<{ ruleId: string; count: number }> => {
  const counts = new Map<string, number>();
  for (const record of records.slice(0, 5)) {
    for (const ruleId of record.errorRuleIds) counts.set(ruleId, (counts.get(ruleId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([ruleId, count]) => ({ ruleId, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
};
