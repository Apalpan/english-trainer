// Resultados: el número héroe primero, el diagnóstico después, la acción al final.

import { useMemo } from 'react';
import { ArrowRight, Home, RefreshCcw, Settings2, Trophy } from 'lucide-react';
import type { DrillKind, TrainingSession } from '../../types';
import { getRankProgress } from '../../lib/gameSystem';
import type { GameOutcome } from '../../App';
import { RankBadge, SectionLabel, StatChip, useCountUp } from '../ui';

const DRILL_NAMES: Record<DrillKind, string> = {
  vocabArena: 'Arena de Vocabulario',
  flashCards: 'Flash Cards',
  listening: 'Listening',
  speakingLab: 'Speaking Lab',
  pronunciation: 'Pares Mínimos',
  blitz: 'Blitz',
};

export default function ResultsScreen({
  session,
  outcome,
  onRepeat,
  onConfigure,
  onHome,
}: {
  session: TrainingSession;
  outcome: GameOutcome;
  onRepeat: () => void;
  onConfigure: () => void;
  onHome: () => void;
}) {
  const metrics = session.metrics;
  const isSpeaking = session.kind === 'speakingLab' || session.kind === 'pronunciation';
  const heroValue = isSpeaking && metrics.pronAvg !== undefined ? metrics.pronAvg : metrics.score;
  const heroLabel = isSpeaking && metrics.pronAvg !== undefined
    ? 'Inteligibilidad promedio'
    : session.kind === 'blitz'
      ? 'Aciertos en el tiempo'
      : 'Aciertos';
  const animatedHero = useCountUp(heroValue);
  const animatedXp = useCountUp(metrics.xpEarned, 1100);
  const rankUp = outcome.rankAfter.index > outcome.rankBefore.index;
  const rankProgress = useMemo(() => getRankProgress(metrics.generalElo), [metrics.generalElo]);

  const records: string[] = [];
  if (rankUp) records.push(`Subiste a ${outcome.rankAfter.name}`);
  if (outcome.records.newBestElo) records.push('Nuevo récord de ELO');
  if (outcome.records.newBestCombo) records.push(`Mejor combo histórico: ×${outcome.bestCombo}`);
  if (outcome.records.newBestAccuracy) records.push('Mejor precisión en este modo');
  if (outcome.records.newBestPron) records.push('Mejor inteligibilidad hablada');

  return (
    <div className="te-screen mx-auto w-full max-w-3xl px-5 pb-16 pt-10 sm:px-8">
      <p className="te-eyebrow text-center">{DRILL_NAMES[session.kind]} · sesión completada</p>

      {/* héroe */}
      <div className="mt-4 text-center">
        <p className="te-display te-hero-size te-hero-glow font-bold" style={{ color: 'var(--te-blue-bright)' }}>
          {animatedHero}{isSpeaking && metrics.pronAvg !== undefined ? '%' : ''}
        </p>
        <p className="te-eyebrow mt-1">{heroLabel}</p>
        <p className="te-display mt-3 text-lg font-bold">{metrics.status}</p>
      </div>

      {/* récords */}
      {records.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {records.map((record) => (
            <span key={record} className="te-card inline-flex items-center gap-2 px-4 py-2 text-sm font-bold" style={{ color: 'var(--te-accent)' }}>
              <Trophy size={15} aria-hidden="true" /> {record}
            </span>
          ))}
        </div>
      )}

      {/* métricas */}
      <div className="mt-7 grid gap-3 sm:grid-cols-4">
        <StatChip label="Precisión" value={`${metrics.accuracy}%`} tone={metrics.accuracy >= 80 ? 'good' : metrics.accuracy < 60 ? 'bad' : undefined} />
        <StatChip label="XP ganado" value={`+${animatedXp}`} tone="accent" />
        <StatChip label="Mejor combo" value={`×${metrics.bestCombo}`} />
        <StatChip
          label="ELO"
          value={`${metrics.generalElo} (${metrics.eloDelta >= 0 ? '+' : ''}${metrics.eloDelta})`}
          tone={metrics.eloDelta >= 0 ? 'good' : 'bad'}
        />
      </div>

      {/* rango */}
      <div className="te-card mt-5 flex items-center gap-4 p-5">
        <RankBadge rank={outcome.rankAfter} celebrate={rankUp} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <p className="te-display text-lg font-bold">{outcome.rankAfter.name}</p>
            {rankUp && <span className="te-eyebrow" style={{ color: 'var(--te-accent)' }}>¡Rank up!</span>}
          </div>
          <div className="te-xp-track mt-2.5">
            <div className="te-xp-bar" style={{ width: `${Math.round(rankProgress * 100)}%` }} />
          </div>
          <p className="mt-1.5 text-xs" style={{ color: 'var(--te-fg-muted)' }}>{metrics.levelTag}</p>
        </div>
      </div>

      {/* foco */}
      <div className="te-card mt-5 p-5">
        <SectionLabel>Próximo foco</SectionLabel>
        <ul className="mt-2 space-y-2">
          {metrics.focus.map((line) => (
            <li key={line} className="flex items-start gap-2 text-sm" style={{ color: 'var(--te-fg-mid)' }}>
              <ArrowRight size={15} style={{ marginTop: 2, flexShrink: 0, color: 'var(--te-blue)' }} aria-hidden="true" />
              {line}
            </li>
          ))}
        </ul>
      </div>

      {/* acciones */}
      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        <button type="button" className="te-btn-ghost flex items-center justify-center gap-2 px-4 py-3.5 text-sm" onClick={onHome}>
          <Home size={16} aria-hidden="true" /> Inicio
        </button>
        <button type="button" className="te-btn-ghost flex items-center justify-center gap-2 px-4 py-3.5 text-sm" onClick={onConfigure}>
          <Settings2 size={16} aria-hidden="true" /> Configurar
        </button>
        <button type="button" className="te-btn-cta flex items-center justify-center gap-2 px-4 py-3.5 text-sm" onClick={onRepeat}>
          <RefreshCcw size={16} aria-hidden="true" /> Otra ronda
        </button>
      </div>
    </div>
  );
}
