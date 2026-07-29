// Selección de situación: 5 escenarios reales, uno recomendado.
// Una sola familia de acento: el recomendado se marca con borde índigo, no con otro color.

import { useMemo } from 'react';
import { ArrowLeft, Briefcase, Building2, Coffee, Plane, Presentation as PresentationIcon, Sparkles } from 'lucide-react';
import type { ReactElement } from 'react';
import { SCENARIOS } from '../../conversation/scenarios';
import { loadProfile, recommendScenario } from '../../conversation/progress';
import type { ScenarioId } from '../../conversation/types';

const SCENARIO_ICONS: Record<ScenarioId, ReactElement> = {
  daily: <Coffee size={22} />,
  travel: <Plane size={22} />,
  meeting: <Building2 size={22} />,
  interview: <Briefcase size={22} />,
  presentation: <PresentationIcon size={22} />,
};

export default function ScenarioSelectScreen({
  onStart,
  onBack,
}: {
  onStart: (scenarioId: string) => void;
  onBack: () => void;
}) {
  const recommended = useMemo(() => recommendScenario(loadProfile().records, SCENARIOS), []);

  return (
    <div className="te-screen mx-auto w-full max-w-3xl px-5 pb-14 pt-8 sm:px-8">
      <header className="flex items-center gap-3">
        <button type="button" className="te-btn-ghost p-2.5" onClick={onBack} aria-label="Volver al inicio">
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div>
          <p className="te-eyebrow">Conversación</p>
          <h1 className="te-display text-2xl font-bold">¿Qué situación practicamos?</h1>
        </div>
      </header>

      <div className="te-stagger mt-6 grid gap-3">
        {SCENARIOS.map((scenario) => {
          const isRecommended = scenario.id === recommended.id;
          return (
            <button
              key={scenario.id}
              type="button"
              className="te-card te-scenario flex w-full items-start gap-4 p-5"
              data-recommended={isRecommended ? 'true' : undefined}
              onClick={() => onStart(scenario.id)}
            >
              <span className="te-drill-icon" style={{ width: 46, height: 46 }} aria-hidden="true">
                {SCENARIO_ICONS[scenario.id]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="te-display text-lg font-bold">{scenario.title}</span>
                  <span className="te-eyebrow" style={{ letterSpacing: '0.08em' }}>{scenario.level} · {scenario.turns.length} turnos</span>
                  {isRecommended && (
                    <span className="te-badge-reco"><Sparkles size={11} aria-hidden="true" /> Recomendado</span>
                  )}
                </span>
                <span className="mt-1 block text-sm" style={{ color: 'var(--te-fg-muted)', textWrap: 'pretty' }}>
                  {scenario.situationEs}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
