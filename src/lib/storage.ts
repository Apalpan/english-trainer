// Persistencia local. Claves versionadas 'trainerenglish-v1:*'.

import type { TrainingSession } from '../types';

const SESSIONS_KEY = 'trainerenglish-v1:sessions';
const MAX_SESSIONS = 200;

export const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
};

export const writeJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage puede fallar en contextos restringidos.
  }
};

export const loadSessions = (): TrainingSession[] => {
  const sessions = readJson<TrainingSession[]>(SESSIONS_KEY, []);
  return Array.isArray(sessions) ? sessions : [];
};

/** Inserta al inicio (la sesión más reciente es sessions[0]) y recorta el historial. */
export const saveSession = (session: TrainingSession): TrainingSession[] => {
  const next = [session, ...loadSessions()].slice(0, MAX_SESSIONS);
  writeJson(SESSIONS_KEY, next);
  return next;
};
