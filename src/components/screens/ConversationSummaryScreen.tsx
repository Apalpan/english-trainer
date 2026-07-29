// Resumen de la conversación: evidencia primero, diagnóstico después, acción al final.
// El guardado del progreso ocurre AQUÍ (una sola vez) y se confirma en pantalla:
// verde solo cuando el progreso está realmente persistido.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Home, MessageCircle } from 'lucide-react';
import { SCENARIOS } from '../../conversation/scenarios';
import { grammarRuleById } from '../../conversation/evaluator';
import {
  loadProfile,
  recommendScenario,
  recurringErrors,
  saveRecord,
  skillStates,
} from '../../conversation/progress';
import type { ConversationRecord, SkillKey } from '../../conversation/types';
import { SKILL_META, SKILL_ORDER } from '../../conversation/types';
import { useCountUp } from '../ui';

export default function ConversationSummaryScreen({
  record,
  onAnother,
  onRepeat,
  onHome,
}: {
  record: ConversationRecord;
  onAnother: () => void;
  onRepeat: () => void;
  onHome: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const savedOnce = useRef(false);
  const prevAvgs = useRef<Partial<Record<SkillKey, number>>>({});

  // guardar una sola vez (StrictMode-safe) capturando el "antes" para el delta
  useEffect(() => {
    if (savedOnce.current) return;
    savedOnce.current = true;
    const before = skillStates(loadProfile().records);
    prevAvgs.current = Object.fromEntries(
      before.filter((state) => state.current !== null).map((state) => [state.skill, state.current as number]),
    );
    saveRecord(record);
    setSaved(true);
  }, [record]);

  const animatedOverall = useCountUp(record.overall);
  const minutes = Math.max(1, Math.round(record.durationMs / 60000));
  const errors = useMemo(() => recurringErrors([record], 3), [record]);
  const nextScenario = useMemo(() => recommendScenario([record, ...loadProfile().records], SCENARIOS), [record]);

  const improvements = SKILL_ORDER
    .map((skill) => {
      const now = record.skillAvgs[skill];
      const before = prevAvgs.current[skill];
      if (now === undefined || before === undefined) return null;
      return { skill, delta: now - before };
    })
    .filter((item): item is { skill: SkillKey; delta: number } => item !== null && item.delta > 0)
    .sort((a, b) => b.delta - a.delta);

  return (
    <div className="te-screen mx-auto w-full max-w-2xl px-5 pb-14 pt-10 sm:px-8">
      <p className="te-eyebrow text-center">{record.scenarioTitle} · conversación completada</p>

      {/* héroe */}
      <div className="mt-3 text-center">
        <p className="te-display te-hero-size te-hero-glow font-bold" style={{ color: 'var(--te-blue-bright)' }}>
          {animatedOverall}
        </p>
        <p className="te-eyebrow mt-1">Comunicación global sobre 100</p>
        <p className="mt-2 text-sm" style={{ color: 'var(--te-fg-muted)' }}>
          {record.turnsDone} de {record.turnsTotal} turnos · {minutes} min · {record.voiceAnswers} respuestas habladas
        </p>
        <p className="te-saved mt-3 justify-center" role="status" aria-live="polite">
          {saved ? (<><Check size={15} aria-hidden="true" /> Progreso guardado</>) : 'Guardando progreso…'}
        </p>
      </div>

      {/* skills practicadas */}
      <section className="te-card mt-7 p-5" aria-label="Habilidades practicadas">
        <p className="te-eyebrow">Habilidades practicadas</p>
        <div className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {SKILL_ORDER.map((skill) => {
            const value = record.skillAvgs[skill];
            return (
              <div key={skill}>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold" style={{ color: 'var(--te-fg-mid)' }}>{SKILL_META[skill].label}</span>
                  <span className="text-sm font-bold">{value === undefined ? '—' : value}</span>
                </div>
                <div className="te-skillbar-track mt-1.5">
                  <div
                    className="te-skillbar-fill"
                    data-verified={value !== undefined && value >= 75 ? 'true' : undefined}
                    style={{ width: `${value ?? 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* mejora detectada */}
      <section className="te-card mt-4 p-5" aria-label="Mejora detectada">
        <p className="te-eyebrow">Mejora detectada</p>
        {improvements.length > 0 ? (
          <ul className="mt-2 space-y-1.5">
            {improvements.slice(0, 3).map((item) => (
              <li key={item.skill} className="flex items-center gap-2 text-sm" style={{ color: 'var(--te-fg-mid)' }}>
                <span style={{ color: 'var(--te-good)', fontWeight: 700 }}>▲ +{item.delta}</span>
                {SKILL_META[item.skill].label} respecto a tu promedio anterior
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm" style={{ color: 'var(--te-fg-muted)', textWrap: 'pretty' }}>
            {Object.keys(prevAvgs.current).length
              ? 'Sin subidas claras esta vez — la constancia gana: la próxima sesión compara contra este nuevo promedio.'
              : 'Primera sesión registrada: esta es tu línea base. Desde la próxima conversación verás tu mejora real aquí.'}
          </p>
        )}
      </section>

      {/* errores recurrentes */}
      <section className="te-card mt-4 p-5" aria-label="Errores a vigilar">
        <p className="te-eyebrow">Errores a vigilar</p>
        {errors.length > 0 ? (
          <ul className="mt-2 space-y-2.5">
            {errors.map(({ ruleId, count }) => {
              const rule = grammarRuleById(ruleId);
              if (!rule) return null;
              return (
                <li key={ruleId} className="text-sm" style={{ color: 'var(--te-fg-mid)' }}>
                  <span className="te-correction-right">{rule.right}</span>
                  {count > 1 && <span className="ml-1.5 text-xs" style={{ color: 'var(--te-fg-muted)' }}>×{count}</span>}
                  <span className="block text-xs" style={{ color: 'var(--te-fg-muted)' }}>{rule.explainEs}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-sm" style={{ color: 'var(--te-fg-muted)' }}>
            Ninguno de los errores clásicos ES→EN apareció en esta sesión.
          </p>
        )}
      </section>

      {/* próxima práctica */}
      <section className="te-card mt-4 flex flex-wrap items-center gap-4 p-5" aria-label="Próxima práctica recomendada">
        <div className="min-w-0 flex-1">
          <p className="te-eyebrow">Próxima práctica recomendada</p>
          <p className="te-display mt-1 text-base font-bold">{nextScenario.title} · {nextScenario.level}</p>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--te-fg-muted)', textWrap: 'pretty' }}>{nextScenario.situationEs}</p>
        </div>
        <ArrowRight size={18} style={{ color: 'var(--te-fg-muted)', flexShrink: 0 }} aria-hidden="true" />
      </section>

      {/* acciones */}
      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        <button type="button" className="te-btn-ghost flex items-center justify-center gap-2 px-4 py-3.5 text-sm" onClick={onHome}>
          <Home size={16} aria-hidden="true" /> Inicio
        </button>
        <button type="button" className="te-btn-ghost flex items-center justify-center gap-2 px-4 py-3.5 text-sm" onClick={onRepeat}>
          Repetir situación
        </button>
        <button type="button" className="te-btn-cta flex items-center justify-center gap-2 px-4 py-3.5 text-sm" onClick={onAnother}>
          <MessageCircle size={16} aria-hidden="true" /> Otra conversación
        </button>
      </div>
    </div>
  );
}
