// Flash Cards con audio: frente EN + IPA + TTS automático; reverso ES + frase.
// Autoevaluación J/K (recall real, no reconocimiento) + reinserción a +3 al fallar.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ChoiceKey, FlashCardsConfig, TrainingSession, UserAnswer, WordEntry } from '../../types';
import { WORDS } from '../../data';
import { computeXp, getTargetTimeMs, registerOperation } from '../../lib/gameSystem';
import { calculateSessionMetrics } from '../../lib/scoring';
import { buildWordQueue, filterPool, reinsertAfterFail } from '../../lib/sessionQueue';
import { playCorrect, playIncorrect } from '../../lib/soundEngine';
import { gradeWord } from '../../lib/srs';
import { speak, stopSpeaking } from '../../lib/speech';
import { ExitConfirm, Keycap, ListenButton, ProgressTopBar } from '../ui';

export default function FlashCardsScreen({
  config,
  sessions,
  onComplete,
  onExit,
}: {
  config: FlashCardsConfig;
  sessions: TrainingSession[];
  onComplete: (session: TrainingSession, runStats: { xpEarned: number; bestCombo: number }) => void;
  onExit: () => void;
}) {
  const pool = useMemo(() => filterPool(WORDS, config.themes, config.levels), [config.themes, config.levels]);
  const [queue, setQueue] = useState<WordEntry[]>(() => buildWordQueue(pool, config.amount));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showExit, setShowExit] = useState(false);
  const [pressedKey, setPressedKey] = useState<ChoiceKey | 'J' | 'K' | null>(null);

  const answers = useRef<UserAnswer[]>([]);
  const xpEarned = useRef(0);
  const goodStreak = useRef(0);
  const bestStreak = useRef(0);
  const failedThisSession = useRef(new Set<string>());
  const startedAt = useRef(Date.now());
  const shownAt = useRef(Date.now());

  const current = queue[index];
  const total = queue.length;

  useEffect(() => {
    shownAt.current = Date.now();
    setFlipped(false);
    if (current) {
      setPlaying(true);
      speak(current.en, { rate: 0.95, onEnd: () => setPlaying(false) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => () => stopSpeaking(), []);

  const finish = useCallback((finalAnswers: UserAnswer[]) => {
    const totalTimeMs = Date.now() - startedAt.current;
    const session: TrainingSession = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      kind: 'flashCards',
      config,
      metrics: calculateSessionMetrics({ answers: finalAnswers, totalTimeMs, kind: 'flashCards', sessions }),
      answers: finalAnswers,
    };
    onComplete(session, { xpEarned: xpEarned.current, bestCombo: bestStreak.current });
  }, [config, onComplete, sessions]);

  const grade = useCallback((good: boolean) => {
    if (!current || !flipped) return;
    const responseTimeMs = Date.now() - shownAt.current;
    answers.current.push({
      exerciseId: `${current.id}-${answers.current.length}`,
      prompt: current.en,
      input: good ? 'la sabía' : 'fallé',
      correctAnswer: current.es,
      isCorrect: good,
      responseTimeMs,
      wordId: current.id,
      level: current.level,
      theme: current.theme,
    });
    registerOperation();

    let nextQueue = queue;
    if (good) {
      goodStreak.current += 1;
      bestStreak.current = Math.max(bestStreak.current, goodStreak.current);
      xpEarned.current += computeXp({
        isCorrect: true,
        level: current.level,
        responseTimeMs,
        targetTimeMs: getTargetTimeMs('flashCards'),
        comboAfterAnswer: goodStreak.current,
      });
      playCorrect(goodStreak.current);
      if (!failedThisSession.current.has(current.id)) gradeWord(current.id, 'good');
    } else {
      goodStreak.current = 0;
      playIncorrect();
      gradeWord(current.id, 'fail');
      failedThisSession.current.add(current.id);
      nextQueue = reinsertAfterFail(queue, current, index);
      setQueue(nextQueue);
    }

    if (index + 1 >= nextQueue.length) finish(answers.current);
    else setIndex(index + 1);
  }, [current, finish, flipped, index, queue]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (showExit) return;
      if (event.key === 'Escape') {
        setShowExit(true);
        return;
      }
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setFlipped((value) => !value);
        return;
      }
      if (event.key === 'r' || event.key === 'R') {
        if (current) {
          setPlaying(true);
          speak(current.en, { rate: 0.85, onEnd: () => setPlaying(false) });
        }
        return;
      }
      if (event.key === 'j' || event.key === 'J') {
        setPressedKey('J');
        window.setTimeout(() => setPressedKey(null), 140);
        grade(true);
      }
      if (event.key === 'k' || event.key === 'K') {
        setPressedKey('K');
        window.setTimeout(() => setPressedKey(null), 140);
        grade(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [current, grade, showExit]);

  if (!current) {
    return (
      <div className="te-screen mx-auto grid min-h-screen w-full max-w-xl place-items-center px-6">
        <div className="te-card p-8 text-center">
          <p className="te-display text-xl font-bold">No hay cartas disponibles</p>
          <button type="button" className="te-btn-cta mt-5 px-6 py-3 text-sm" onClick={onExit}>Volver</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-5 pb-10 pt-6 sm:px-8">
      <ProgressTopBar progress={(index / total) * 100} />

      <header className="flex items-center justify-between gap-3">
        <button type="button" className="te-btn-ghost p-2" onClick={() => setShowExit(true)} aria-label="Salir">
          <X size={18} />
        </button>
        <span className="te-eyebrow">{index + 1} / {total}</span>
        <ListenButton
          playing={playing}
          compact
          onClick={() => {
            setPlaying(true);
            speak(current.en, { rate: 0.85, onEnd: () => setPlaying(false) });
          }}
        />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-7 py-8">
        <div className="te-flip-scene w-full max-w-xl">
          <button
            type="button"
            className="te-flip te-card-deal relative block h-72 w-full sm:h-80"
            data-flipped={flipped ? 'true' : undefined}
            key={`card-${index}`}
            onClick={() => setFlipped((value) => !value)}
            aria-label={flipped ? 'Ver frente' : 'Ver traducción'}
          >
            <span className="te-flip-face te-card-solid p-8">
              <span className="text-center">
                <span className="te-eyebrow block">{current.theme} · {current.level}</span>
                <span className="te-display block text-4xl font-bold sm:text-5xl">{current.en}</span>
                <span className="te-ipa mt-3 block text-lg">/{current.ipa}/</span>
              </span>
            </span>
            <span className="te-flip-face te-flip-back te-card-solid p-8" style={{ borderColor: 'var(--te-blue)' }}>
              <span className="text-center">
                <span className="te-display block text-3xl font-bold sm:text-4xl" style={{ color: 'var(--te-blue-bright)' }}>{current.es}</span>
                <span className="mt-4 block text-base font-medium">{current.exampleEn}</span>
                <span className="mt-1 block text-sm" style={{ color: 'var(--te-fg-muted)' }}>{current.exampleEs}</span>
              </span>
            </span>
          </button>
        </div>

        {!flipped ? (
          <p className="text-sm" style={{ color: 'var(--te-fg-muted)' }}>
            <Keycap label="Espacio" /> voltear · <Keycap label="R" /> repetir audio
          </p>
        ) : (
          <div className="grid w-full max-w-xl grid-cols-2 gap-3">
            <button type="button" className="te-btn-ghost flex items-center justify-center gap-3 px-4 py-4 text-base" onClick={() => grade(false)}>
              <Keycap label="K" pressed={pressedKey === 'K'} /> Fallé
            </button>
            <button
              type="button"
              className="te-btn-cta flex items-center justify-center gap-3 px-4 py-4 text-base"
              onClick={() => grade(true)}
            >
              <Keycap label="J" pressed={pressedKey === 'J'} /> La sabía
            </button>
          </div>
        )}
      </main>

      {showExit && <ExitConfirm onConfirm={onExit} onCancel={() => setShowExit(false)} />}
    </div>
  );
}
