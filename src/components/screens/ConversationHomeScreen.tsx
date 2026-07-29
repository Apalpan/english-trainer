// Home conversacional: en cinco segundos se lee nivel actual, objetivo semanal,
// skill activa, siguiente práctica recomendada y progreso verificable.
// UN solo CTA protagonista: Iniciar conversación.
// El entrenamiento dirigido (drills) queda como capa secundaria, no compite.

import { useMemo } from 'react';
import { ArrowRight, ArrowUpRight, Dumbbell, MessageCircle, Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { SCENARIOS } from '../../conversation/scenarios';
import {
  activeSkill,
  estimateLevel,
  loadProfile,
  recommendScenario,
  skillStates,
  weeklyProgress,
} from '../../conversation/progress';
import { ProgressRing } from '../ui';

export default function ConversationHomeScreen({
  theme,
  soundOn,
  onStartConversation,
  onPickScenario,
  onOpenDrills,
  onToggleTheme,
  onToggleSound,
}: {
  theme: 'dark' | 'light';
  soundOn: boolean;
  onStartConversation: (scenarioId: string) => void;
  onPickScenario: () => void;
  onOpenDrills: () => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
}) {
  const profile = useMemo(loadProfile, []);
  const records = profile.records;
  const hasHistory = records.length > 0;
  const level = useMemo(() => estimateLevel(records), [records]);
  const weekly = useMemo(() => weeklyProgress(profile), [profile]);
  const skills = useMemo(() => skillStates(records), [records]);
  const weakest = useMemo(() => activeSkill(records), [records]);
  const recommended = useMemo(() => recommendScenario(records, SCENARIOS), [records]);

  return (
    <div className="te-screen mx-auto w-full max-w-4xl px-5 pb-14 pt-8 sm:px-8">
      {/* header */}
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="te-eyebrow">AECODE · English Trainer</p>
          <h1 className="te-display mt-1 text-2xl font-bold sm:text-3xl">Trainer English</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" className="te-btn-ghost p-2.5" onClick={onToggleSound} aria-label={soundOn ? 'Silenciar sonidos' : 'Activar sonidos'}>
            {soundOn ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />}
          </button>
          <button type="button" className="te-btn-ghost p-2.5" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}>
            {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </button>
        </div>
      </header>

      {/* héroe: nivel + objetivo semanal + skill activa + CTA */}
      <section className="te-card mt-6 p-5 sm:p-6" aria-label="Tu estado actual">
        <div className="flex flex-wrap items-center gap-5">
          <div className="te-level-badge" role="img" aria-label={`Nivel ${level.level ?? 'sin diagnóstico'}`}>
            {level.level ?? '—'}
          </div>
          {/* min-w fuerza el wrap en móvil: sin él, flex-1 aplasta el texto a una palabra por línea */}
          <div className="min-w-[13rem] flex-1">
            <p className="te-display text-xl font-bold">
              {hasHistory ? level.label : 'Crea tu línea base'}
            </p>
            <p className="mt-0.5 text-sm" style={{ color: 'var(--te-fg-muted)', textWrap: 'pretty' }}>
              {hasHistory
                ? <>Skill activa: <strong style={{ color: 'var(--te-fg-mid)' }}>{weakest.label}</strong> — tu punto más débil, el foco de esta semana.</>
                : 'Tu primera conversación diagnostica tu nivel real y crea tu línea base de habilidades.'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ProgressRing
              value={weekly.target ? weekly.done / weekly.target : 0}
              size={62}
              stroke={6}
              color={weekly.done >= weekly.target ? 'var(--te-good)' : 'var(--te-blue)'}
              label={`Objetivo semanal: ${weekly.done} de ${weekly.target} conversaciones`}
            >
              <span className="text-sm font-bold">{weekly.done}/{weekly.target}</span>
            </ProgressRing>
            <div>
              <p className="te-eyebrow">Semana</p>
              <p className="text-sm font-semibold" style={{ color: weekly.done >= weekly.target ? 'var(--te-good)' : 'var(--te-fg-mid)' }}>
                {weekly.done >= weekly.target ? 'Objetivo cumplido' : `${weekly.target - weekly.done} por hacer`}
              </p>
            </div>
          </div>
        </div>

        {/* siguiente práctica recomendada + CTA */}
        <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border p-4" style={{ borderColor: 'var(--te-border)' }}>
          <div className="min-w-0 flex-1">
            <p className="te-eyebrow">Siguiente práctica recomendada</p>
            <p className="te-display mt-1 text-lg font-bold">{recommended.title} · {recommended.level}</p>
            <p className="mt-0.5 text-sm" style={{ color: 'var(--te-fg-muted)', textWrap: 'pretty' }}>{recommended.situationEs}</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto">
            <button
              type="button"
              className="te-btn-cta te-btn-hero w-full sm:w-auto"
              onClick={() => onStartConversation(recommended.id)}
            >
              <MessageCircle size={19} aria-hidden="true" /> Iniciar conversación
            </button>
            <button type="button" className="te-btn-ghost px-4 py-2.5 text-xs" onClick={onPickScenario}>
              Elegir otra situación
            </button>
          </div>
        </div>
      </section>

      {/* progreso verificable por habilidad */}
      <section className="te-card mt-5 p-5 sm:p-6" aria-label="Progreso por habilidad">
        <div className="flex items-baseline justify-between gap-3">
          <p className="te-eyebrow">Progreso por habilidad</p>
          {hasHistory && (
            <p className="text-xs" style={{ color: 'var(--te-fg-muted)' }}>
              Últimas 3 conversaciones vs las 3 anteriores
            </p>
          )}
        </div>
        {hasHistory ? (
          <div className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {skills.map((skill) => (
              <div key={skill.skill}>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold" style={{ color: 'var(--te-fg-mid)' }}>{skill.label}</span>
                  <span className="text-sm font-bold">
                    {skill.current === null ? 'sin datos' : skill.current}
                    {skill.delta !== null && skill.delta !== 0 && (
                      <span className="ml-1.5 text-xs font-bold" style={{ color: skill.delta > 0 ? 'var(--te-good)' : 'var(--te-bad)' }}>
                        {skill.delta > 0 ? `▲ +${skill.delta}` : `▼ ${skill.delta}`}
                      </span>
                    )}
                  </span>
                </div>
                <div className="te-skillbar-track mt-1.5">
                  <div
                    className="te-skillbar-fill"
                    data-verified={skill.delta !== null && skill.delta > 0 ? 'true' : undefined}
                    style={{ width: `${skill.current ?? 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm" style={{ color: 'var(--te-fg-muted)', textWrap: 'pretty' }}>
            Todavía no hay datos. Completa tu primera conversación y aquí verás tus cinco habilidades — claridad,
            pronunciación, gramática, vocabulario y fluidez — con su evolución real, sesión a sesión.
          </p>
        )}
      </section>

      {/* última sesión */}
      {hasHistory && (
        <section className="te-card mt-5 flex flex-wrap items-center justify-between gap-3 px-5 py-4" aria-label="Última sesión">
          <div>
            <p className="te-eyebrow">Última conversación</p>
            <p className="mt-0.5 text-sm font-semibold">
              {records[0].scenarioTitle} · {records[0].overall}/100 · {records[0].turnsDone}/{records[0].turnsTotal} turnos
            </p>
          </div>
          <p className="text-xs" style={{ color: 'var(--te-fg-muted)' }}>
            {new Date(records[0].dateISO).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })}
          </p>
        </section>
      )}

      {/* entrenamiento dirigido: capa secundaria */}
      <section className="mt-7" aria-label="Entrenamiento dirigido">
        <button
          type="button"
          className="te-card te-scenario flex w-full items-center gap-4 px-5 py-4"
          onClick={onOpenDrills}
        >
          <span className="te-drill-icon" style={{ width: 44, height: 44 }} aria-hidden="true">
            <Dumbbell size={20} />
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="te-display block text-base font-bold">Entrenamiento dirigido</span>
            <span className="block text-sm" style={{ color: 'var(--te-fg-muted)' }}>
              Vocabulario, listening, pronunciación y pares mínimos — los músculos detrás de la conversación
            </span>
          </span>
          <ArrowUpRight size={18} style={{ color: 'var(--te-fg-muted)', flexShrink: 0 }} aria-hidden="true" />
        </button>
      </section>

      {/* sin historial: refuerzo del primer paso */}
      {!hasHistory && (
        <div className="mt-6 flex justify-center">
          <button type="button" className="te-btn-ghost flex items-center gap-2 px-5 py-3 text-sm" onClick={onPickScenario}>
            Ver las 5 situaciones disponibles <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
