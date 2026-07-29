import { useMemo } from 'react';
import type { ReactElement } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  Ear,
  Flame,
  Layers,
  Mic,
  Moon,
  SpellCheck,
  Sun,
  Swords,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { DrillKind, TrainingSession } from '../../types';
import { WORDS } from '../../data';
import type { DailyGoalState, StreakState } from '../../lib/gameSystem';
import { getNextRank, getRankForElo, getRankProgress, loadXp } from '../../lib/gameSystem';
import { getPoolStats } from '../../lib/srs';
import { getVoiceLabel, isAsrAvailable, isTtsAvailable } from '../../lib/speech';
import { ProgressRing, RankBadge, SectionLabel, StatChip } from '../ui';

interface DrillMeta {
  kind: DrillKind;
  title: string;
  description: string;
  icon: ReactElement;
  badge?: string;
}

const DRILLS: DrillMeta[] = [
  { kind: 'vocabArena', title: 'Arena de Vocabulario', description: 'Opción múltiple adaptativa EN↔ES con trampas reales', icon: <Swords size={22} /> },
  { kind: 'speakingLab', title: 'Speaking Lab', description: 'Shadowing con micrófono: habla y mide tu inteligibilidad', icon: <Mic size={22} />, badge: 'VOZ' },
  { kind: 'pronunciation', title: 'Pares Mínimos', description: 'ship/sheep · very/berry — el oído y la boca del hispano', icon: <SpellCheck size={22} />, badge: 'VOZ' },
  { kind: 'listening', title: 'Listening', description: 'Escucha y decide: palabras y frases con huecos', icon: <Ear size={22} /> },
  { kind: 'flashCards', title: 'Flash Cards', description: 'Repetición espaciada con audio: 6 cajas Leitner', icon: <Layers size={22} /> },
  { kind: 'blitz', title: 'Blitz 60', description: 'Contrarreloj de vocabulario: máxima puntuación', icon: <Timer size={22} /> },
];

export default function HomeScreen({
  sessions,
  daily,
  dayStreak,
  theme,
  soundOn,
  onSelectDrill,
  onBack,
  onToggleTheme,
  onToggleSound,
}: {
  sessions: TrainingSession[];
  daily: DailyGoalState;
  dayStreak: StreakState;
  theme: 'dark' | 'light';
  soundOn: boolean;
  onSelectDrill: (drill: DrillKind) => void;
  onBack?: () => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
}) {
  const elo = sessions[0]?.metrics.generalElo ?? 1000;
  const rank = getRankForElo(elo);
  const nextRank = getNextRank(rank);
  const rankProgress = getRankProgress(elo);
  const xp = useMemo(loadXp, [sessions]);
  const pool = useMemo(() => getPoolStats(WORDS), [sessions]);
  const dailyProgress = daily.targetOps ? daily.completedOpsToday / daily.targetOps : 0;

  const ttsOk = isTtsAvailable();
  const asrOk = isAsrAvailable();

  return (
    <div className="te-screen mx-auto w-full max-w-5xl px-5 pb-16 pt-8 sm:px-8">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBack && (
            <button type="button" className="te-btn-ghost p-2.5" onClick={onBack} aria-label="Volver al inicio">
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
          )}
          <div>
            <p className="te-eyebrow">AECODE · Entrenamiento dirigido</p>
            <h1 className="te-display text-2xl font-bold sm:text-3xl">Trainer English</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="te-btn-ghost p-2.5" onClick={onToggleSound} aria-label={soundOn ? 'Silenciar sonidos' : 'Activar sonidos'}>
            {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button type="button" className="te-btn-ghost p-2.5" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      {/* héroe: rango + meta diaria */}
      <section className="te-card mt-6 grid gap-6 p-6 sm:grid-cols-[1fr_auto]">
        <div className="flex items-center gap-4">
          <RankBadge rank={rank} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 className="te-display text-xl font-bold">{rank.name}</h2>
              <span className="te-display text-sm font-bold" style={{ color: 'var(--te-blue-bright)' }}>{elo} ELO</span>
            </div>
            <p className="mt-0.5 text-sm" style={{ color: 'var(--te-fg-muted)' }}>{rank.tagline}</p>
            <div className="te-xp-track mt-3" aria-hidden="true">
              <div className="te-xp-bar" style={{ width: `${Math.round(rankProgress * 100)}%` }} />
            </div>
            {nextRank && (
              <p className="mt-1.5 text-xs" style={{ color: 'var(--te-fg-muted)' }}>
                {nextRank.minElo - elo} ELO para {nextRank.name}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-3">
            <ProgressRing value={dailyProgress} size={62} label={`Meta diaria ${daily.completedOpsToday} de ${daily.targetOps}`}>
              <span className="te-display text-sm font-bold">{daily.completedOpsToday}</span>
            </ProgressRing>
            <div>
              <p className="te-eyebrow">Meta diaria</p>
              <p className="te-display text-lg font-bold">{daily.completedOpsToday}/{daily.targetOps}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Flame size={20} style={{ color: dayStreak.dayStreak > 0 ? 'var(--te-accent)' : 'var(--te-fg-muted)' }} aria-hidden="true" />
            <div>
              <p className="te-eyebrow">Racha</p>
              <p className="te-display text-lg font-bold">{dayStreak.dayStreak} días</p>
            </div>
          </div>
        </div>
      </section>

      {/* estado de voz */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--te-fg-muted)' }}>
        <span className="te-card px-3 py-1.5">
          🔊 Voz: {ttsOk ? getVoiceLabel() : 'no disponible'}
        </span>
        <span className="te-card px-3 py-1.5">
          🎙️ Micrófono: {asrOk ? 'listo (Chrome/Edge)' : 'no soportado en este navegador'}
        </span>
        <span className="te-card px-3 py-1.5">
          <BookOpenCheck size={12} style={{ display: 'inline', marginRight: 4 }} aria-hidden="true" />
          {pool.total} palabras · {pool.mastered} dominadas · {pool.dueNow} por repasar hoy
        </span>
      </div>

      {/* drills */}
      <section className="mt-8">
        <SectionLabel>Entrenadores</SectionLabel>
        <div className="te-stagger mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DRILLS.map((drill) => (
            <button
              key={drill.kind}
              type="button"
              data-drill={drill.kind}
              className="te-card te-drill overflow-hidden p-5 text-left"
              onClick={() => onSelectDrill(drill.kind)}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="te-drill-icon h-11 w-11">{drill.icon}</span>
                {drill.badge && (
                  <span className="te-eyebrow rounded-md border px-1.5 py-0.5" style={{ borderColor: 'var(--te-border-strong)', color: 'var(--te-accent)' }}>
                    {drill.badge}
                  </span>
                )}
              </div>
              <h3 className="te-display mt-3 text-lg font-bold">{drill.title}</h3>
              <p className="mt-1 text-sm" style={{ color: 'var(--te-fg-muted)' }}>{drill.description}</p>
              <span className="te-drill-watermark" aria-hidden="true">
                {drill.icon && <span style={{ display: 'inline-flex', transform: 'scale(4.4)' }}>{drill.icon}</span>}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* progreso */}
      <section className="mt-8 grid gap-3 sm:grid-cols-3">
        <StatChip label="XP de hoy" value={`${xp.todayXp}`} tone="accent" />
        <StatChip label="XP total" value={`${xp.lifetimeXp}`} />
        <StatChip
          label="Última sesión"
          value={sessions[0] ? `${sessions[0].metrics.accuracy}% · ${sessions[0].metrics.eloDelta >= 0 ? '+' : ''}${sessions[0].metrics.eloDelta} ELO` : 'Sin sesiones aún'}
          tone={sessions[0] && sessions[0].metrics.eloDelta >= 0 ? 'good' : undefined}
        />
      </section>
    </div>
  );
}
