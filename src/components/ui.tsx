import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Ear,
  Feather,
  Flame,
  Globe,
  GraduationCap,
  MessageCircle,
  Mic,
  MicOff,
  Presentation,
  Rocket,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { AnswerChoice, ChoiceKey } from '../types';
import type { RankDef } from '../lib/gameSystem';
import { getComboTier, isComboMilestone } from '../lib/gameSystem';
import type { WordFeedback } from '../lib/pronunciation';

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="te-eyebrow">{children}</p>;
}

export function Keycap({ label, pressed }: { label: string; pressed?: boolean }) {
  return (
    <span className="te-keycap" data-pressed={pressed ? 'true' : undefined} aria-hidden="true">
      {label}
    </span>
  );
}

export type ChoiceVisualState = 'idle' | 'correct' | 'wrong' | 'dim' | 'reveal';

export function ChoiceCard({
  choice,
  state,
  disabled,
  pressed,
  onSelect,
}: {
  choice: AnswerChoice;
  state: ChoiceVisualState;
  disabled: boolean;
  pressed: boolean;
  onSelect: (choice: AnswerChoice) => void;
}) {
  const dataState = state === 'reveal' ? 'correct' : state === 'idle' ? undefined : state;
  return (
    <button
      type="button"
      className="te-choice flex min-h-[76px] items-center gap-4 px-5 py-4 text-left sm:min-h-[84px]"
      data-state={dataState}
      disabled={disabled}
      onClick={() => onSelect(choice)}
    >
      <span className="te-choice-key" data-pressed={pressed ? 'true' : undefined}>
        {choice.key}
      </span>
      <span className="min-w-0 flex-1">
        <span className="te-display block break-words text-xl font-bold sm:text-2xl">{choice.label}</span>
        {choice.sub && <span className="te-ipa mt-0.5 block text-sm">{choice.sub}</span>}
      </span>
      {(state === 'correct' || state === 'reveal') && <Check size={22} aria-hidden="true" style={{ color: 'var(--te-good)', flexShrink: 0 }} />}
      {state === 'wrong' && <X size={22} aria-hidden="true" style={{ color: 'var(--te-bad)', flexShrink: 0 }} />}
    </button>
  );
}

export function ChoiceGrid({
  choices,
  selectedKey,
  isLocked,
  pressedKey,
  onSelect,
}: {
  choices: AnswerChoice[];
  selectedKey: ChoiceKey | null;
  isLocked: boolean;
  pressedKey: ChoiceKey | null;
  onSelect: (choice: AnswerChoice) => void;
}) {
  const visualState = (choice: AnswerChoice): ChoiceVisualState => {
    if (!isLocked) return 'idle';
    if (choice.isCorrect) return selectedKey === choice.key ? 'correct' : 'reveal';
    if (selectedKey === choice.key) return 'wrong';
    return 'dim';
  };
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-3 sm:grid-cols-2" role="group" aria-label="Opciones de respuesta">
      {choices.map((choice) => (
        <ChoiceCard
          key={choice.key}
          choice={choice}
          state={visualState(choice)}
          disabled={isLocked}
          pressed={pressedKey === choice.key}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

export function ProgressTopBar({ progress, hot }: { progress: number; hot?: boolean }) {
  return (
    <div className="te-progress-track fixed inset-x-0 top-0 z-40" aria-hidden="true" style={{ borderRadius: 0 }}>
      <div className="te-progress-bar" data-hot={hot ? 'true' : undefined} style={{ width: `${Math.min(100, Math.max(0, progress))}%`, borderRadius: 0 }} />
    </div>
  );
}

export function ComboPill({ combo, flare }: { combo: number; flare: boolean }) {
  const tier = getComboTier(combo);
  return (
    <div aria-live="polite">
      {combo >= 2 && (
        <div
          className={`te-combo-pill ${flare ? 'te-combo-flare' : ''} ${flare && isComboMilestone(combo) ? 'te-combo-ping' : ''}`}
          data-tier={tier.tier}
          aria-label={`Combo ${combo}`}
        >
          <span className="te-display text-base font-bold">×{combo}</span>
          {tier.label && <span className="text-[10px] font-extrabold uppercase tracking-[0.14em]">{tier.label}</span>}
        </div>
      )}
    </div>
  );
}

export function StatChip({ label, value, tone }: { label: string; value: string; tone?: 'accent' | 'good' | 'bad' }) {
  const color = tone === 'accent' ? 'var(--te-accent)' : tone === 'good' ? 'var(--te-good)' : tone === 'bad' ? 'var(--te-bad)' : 'var(--te-fg)';
  return (
    <div className="te-card px-4 py-3">
      <p className="te-eyebrow">{label}</p>
      <p className="te-display mt-1 break-words text-xl font-bold" style={{ color }}>{value}</p>
    </div>
  );
}

const rankIcons: Record<string, ReactNode> = {
  contacto: <Feather size={18} />,
  explorador: <Globe size={18} />,
  constructor: <GraduationCap size={18} />,
  conversador: <MessageCircle size={18} />,
  comunicador: <Ear size={18} />,
  fluido: <Flame size={18} />,
  orador: <Presentation size={18} />,
  bilingue: <Rocket size={18} />,
  singularidad: <Sparkles size={18} />,
};

export function RankBadge({ rank, size = 'md', celebrate }: { rank: RankDef; size?: 'md' | 'xl'; celebrate?: boolean }) {
  const dimension = size === 'xl' ? 72 : 44;
  return (
    <div
      className={`te-rank-badge ${celebrate ? 'te-glow-ring' : ''}`}
      data-rank={rank.index}
      style={{ width: dimension, height: dimension }}
      aria-label={`Rango ${rank.name}`}
    >
      <span style={{ transform: size === 'xl' ? 'scale(1.6)' : undefined, display: 'inline-flex' }}>{rankIcons[rank.id]}</span>
    </div>
  );
}

/** Anillo de progreso SVG: stroke-dashoffset animado por transición CSS. `value` en 0..1. */
export function ProgressRing({
  value,
  size = 56,
  stroke = 5,
  color = 'var(--te-blue)',
  children,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
  label?: string;
}) {
  const clamped = Math.min(1, Math.max(0, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setDrawn(clamped)));
    return () => cancelAnimationFrame(frame);
  }, [clamped]);
  return (
    <div
      className={clamped >= 1 ? 'te-ring-complete' : undefined}
      style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--te-border)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - drawn)}
          style={{ transition: 'stroke-dashoffset 700ms var(--ease-out)' }}
        />
      </svg>
      {children && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{children}</div>
      )}
    </div>
  );
}

/** Count-up animado con rAF; respeta reduced-motion. */
export function useCountUp(target: number, durationMs = 900) {
  const [value, setValue] = useState(0);
  const frame = useRef(0);
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [durationMs, target]);
  return value;
}

export function GhostButton({ children, onClick, ariaLabel }: { children: ReactNode; onClick: () => void; ariaLabel?: string }) {
  return (
    <button type="button" className="te-btn-ghost px-4 py-2.5 text-sm" onClick={onClick} aria-label={ariaLabel}>
      {children}
    </button>
  );
}

export function ExitConfirm({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
        return;
      }
      if (event.key === 'Tab') {
        const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button') ?? []);
        if (!items.length) return;
        event.preventDefault();
        event.stopPropagation();
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next = event.shiftKey
          ? (index <= 0 ? items.length - 1 : index - 1)
          : (index >= items.length - 1 ? 0 : index + 1);
        items[next].focus();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-6" style={{ background: 'oklch(0 0 0 / 0.55)' }} role="dialog" aria-modal="true" aria-label="Confirmar salida">
      <div ref={dialogRef} className="te-card-solid te-screen w-full max-w-sm p-6">
        <p className="te-display text-lg font-bold">¿Salir del entrenamiento?</p>
        <p className="mt-1 text-sm" style={{ color: 'var(--te-fg-muted)' }}>Perderás esta ronda.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" className="te-btn-ghost px-4 py-3 text-sm" onClick={onConfirm}>Salir</button>
          <button type="button" className="te-btn-cta px-4 py-3 text-sm" onClick={onCancel} autoFocus>Seguir</button>
        </div>
      </div>
    </div>
  );
}

/* =============== componentes de voz =============== */

/** Botón "escuchar": reproduce TTS y muestra el ecualizador mientras suena. */
export function ListenButton({
  playing,
  onClick,
  label = 'Escuchar',
  compact,
}: {
  playing: boolean;
  onClick: () => void;
  label?: string;
  compact?: boolean;
}) {
  return (
    <button type="button" className="te-listen" data-playing={playing ? 'true' : undefined} onClick={onClick} aria-label={label}>
      <Volume2 size={18} aria-hidden="true" />
      {!compact && <span className="text-sm">{label}</span>}
      <span className="te-eq" aria-hidden="true"><span /><span /><span /><span /></span>
    </button>
  );
}

/** Botón de micrófono grande: naranja cuando está escuchando. */
export function MicButton({
  live,
  disabled,
  onClick,
  label,
}: {
  live: boolean;
  disabled?: boolean;
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      className="te-mic"
      data-live={live ? 'true' : undefined}
      disabled={disabled}
      onClick={onClick}
      aria-label={label ?? (live ? 'Detener micrófono' : 'Hablar')}
    >
      {live ? <MicOff size={30} aria-hidden="true" /> : <Mic size={30} aria-hidden="true" />}
    </button>
  );
}

/** Diff palabra a palabra tras un intento de speaking. */
export function WordDiff({ words }: { words: WordFeedback[] }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5" aria-label="Resultado palabra por palabra">
      {words.map((word, index) => (
        <span key={`${word.word}-${index}`} className="te-word-chip" data-status={word.status} title={word.heard ? `Se escuchó: ${word.heard}` : undefined}>
          {word.word}
        </span>
      ))}
    </div>
  );
}
