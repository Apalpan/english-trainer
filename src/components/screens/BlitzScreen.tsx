// Blitz: contrarreloj de vocabulario. Countdown 3-2-1, cola infinita (rebaraja al
// agotarse), el héroe es el score. La velocidad no domina: el bonus está capado.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { AnswerChoice, BlitzConfig, ChoiceKey, TrainingSession, UserAnswer, WordEntry } from '../../types';
import { WORDS } from '../../data';
import { buildWordChoices } from '../../lib/distractors';
import { comboAfterFail, computeXp, getTargetTimeMs, isComboMilestone, registerOperation } from '../../lib/gameSystem';
import { calculateSessionMetrics } from '../../lib/scoring';
import { filterPool } from '../../lib/sessionQueue';
import { playComboMilestone, playCorrect, playCountdownTick, playIncorrect } from '../../lib/soundEngine';
import { gradeWord } from '../../lib/srs';
import { ChoiceGrid, ComboPill, ExitConfirm, ProgressTopBar } from '../ui';

const shuffle = <T,>(items: T[]): T[] => [...items].sort(() => Math.random() - 0.5);

export default function BlitzScreen({
  config,
  sessions,
  onComplete,
  onExit,
}: {
  config: BlitzConfig;
  sessions: TrainingSession[];
  onComplete: (session: TrainingSession, runStats: { xpEarned: number; bestCombo: number }) => void;
  onExit: () => void;
}) {
  const pool = useMemo(() => filterPool(WORDS, config.themes, config.levels), [config.themes, config.levels]);

  const [countdown, setCountdown] = useState(3);
  const [running, setRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(config.durationSec);
  const [order, setOrder] = useState<WordEntry[]>(() => shuffle(pool));
  const [cursor, setCursor] = useState(0);
  const [locked, setLocked] = useState(false);
  const [selectedKey, setSelectedKey] = useState<ChoiceKey | null>(null);
  const [pressedKey, setPressedKey] = useState<ChoiceKey | null>(null);
  const [burst, setBurst] = useState<'correct' | 'wrong' | null>(null);
  const [combo, setCombo] = useState(0);
  const [flare, setFlare] = useState(false);
  const [score, setScore] = useState(0);
  const [showExit, setShowExit] = useState(false);

  const answers = useRef<UserAnswer[]>([]);
  const xpEarned = useRef(0);
  const bestCombo = useRef(0);
  const startedAt = useRef(0);
  const shownAt = useRef(0);
  const finished = useRef(false);
  const timers = useRef<number[]>([]);

  const word = order[cursor];
  const direction = useMemo<'enToEs' | 'esToEn'>(() => {
    if (config.direction !== 'mixed') return config.direction;
    return Math.random() < 0.5 ? 'enToEs' : 'esToEn';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor]);

  const choices: AnswerChoice[] = useMemo(() => {
    if (!word) return [];
    return buildWordChoices(word, pool, direction);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, order]);

  // countdown 3-2-1
  useEffect(() => {
    if (countdown <= 0) {
      setRunning(true);
      startedAt.current = Date.now();
      shownAt.current = Date.now();
      return;
    }
    playCountdownTick(countdown === 1);
    const timer = window.setTimeout(() => setCountdown(countdown - 1), 860);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    const totalTimeMs = Date.now() - startedAt.current;
    const session: TrainingSession = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      kind: 'blitz',
      config,
      metrics: calculateSessionMetrics({
        answers: answers.current,
        totalTimeMs,
        kind: 'blitz',
        sessions,
        heroScore: answers.current.filter((answer) => answer.isCorrect).length,
      }),
      answers: answers.current,
    };
    onComplete(session, { xpEarned: xpEarned.current, bestCombo: bestCombo.current });
  }, [config, onComplete, sessions]);

  // reloj
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setTimeLeft((value) => {
        if (value <= 1) {
          window.clearInterval(timer);
          finish();
          return 0;
        }
        if (value <= 4) playCountdownTick(value === 2);
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finish, running]);

  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  const advance = useCallback(() => {
    setLocked(false);
    setSelectedKey(null);
    setBurst(null);
    shownAt.current = Date.now();
    if (cursor + 1 >= order.length) {
      setOrder(shuffle(pool));
      setCursor(0);
    } else {
      setCursor(cursor + 1);
    }
  }, [cursor, order.length, pool]);

  const handleSelect = useCallback((choice: AnswerChoice) => {
    if (locked || !word || !running || finished.current) return;
    const responseTimeMs = Date.now() - shownAt.current;
    setLocked(true);
    setSelectedKey(choice.key);

    const isCorrect = choice.isCorrect;
    answers.current.push({
      exerciseId: `blitz-${answers.current.length}`,
      prompt: direction === 'enToEs' ? word.en : word.es,
      input: choice.label,
      correctAnswer: direction === 'enToEs' ? word.es : word.en,
      isCorrect,
      responseTimeMs,
      wordId: word.id,
      level: word.level,
      theme: word.theme,
    });
    registerOperation();

    if (isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setScore((value) => value + 1);
      bestCombo.current = Math.max(bestCombo.current, nextCombo);
      setFlare(true);
      timers.current.push(window.setTimeout(() => setFlare(false), 340));
      xpEarned.current += computeXp({
        isCorrect: true,
        level: word.level,
        responseTimeMs,
        targetTimeMs: getTargetTimeMs('blitz'),
        comboAfterAnswer: nextCombo,
      });
      if (isComboMilestone(nextCombo)) playComboMilestone();
      else playCorrect(nextCombo);
      gradeWord(word.id, 'good');
      setBurst('correct');
      timers.current.push(window.setTimeout(advance, 420));
    } else {
      setCombo(comboAfterFail(combo));
      playIncorrect();
      gradeWord(word.id, 'fail');
      setBurst('wrong');
      timers.current.push(window.setTimeout(advance, 900));
    }
  }, [advance, combo, direction, locked, running, word]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (showExit) return;
      if (event.key === 'Escape') {
        setShowExit(true);
        return;
      }
      const key = event.key as ChoiceKey;
      if (['1', '2', '3', '4'].includes(key)) {
        setPressedKey(key);
        window.setTimeout(() => setPressedKey(null), 140);
        const choice = choices.find((candidate) => candidate.key === key);
        if (choice) handleSelect(choice);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [choices, handleSelect, showExit]);

  if (!word) {
    return (
      <div className="te-screen mx-auto grid min-h-screen w-full max-w-xl place-items-center px-6">
        <div className="te-card p-8 text-center">
          <p className="te-display text-xl font-bold">No hay suficientes palabras</p>
          <button type="button" className="te-btn-cta mt-5 px-6 py-3 text-sm" onClick={onExit}>Configurar</button>
        </div>
      </div>
    );
  }

  if (countdown > 0) {
    return (
      <div className="grid min-h-screen place-items-center">
        <span className="te-display te-countdown te-countdown-size font-bold" key={countdown} style={{ color: 'var(--te-blue-bright)' }}>
          {countdown}
        </span>
      </div>
    );
  }

  const promptMain = direction === 'enToEs' ? word.en : word.es;
  const timeRatio = timeLeft / config.durationSec;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col px-5 pb-10 pt-6 sm:px-8">
      <ProgressTopBar progress={timeRatio * 100} hot={timeLeft <= 10} />
      {burst && <div className="te-burst" data-kind={burst} key={`${burst}-${answers.current.length}`} />}

      <header className="flex items-center justify-between gap-3">
        <button type="button" className="te-btn-ghost p-2" onClick={() => setShowExit(true)} aria-label="Salir">
          <X size={18} />
        </button>
        <div className="flex items-center gap-4">
          <span className="te-display text-xl font-bold" style={{ color: timeLeft <= 10 ? 'var(--te-accent)' : 'var(--te-fg)' }}>
            {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}
          </span>
          <span className="te-eyebrow">score {score}</span>
        </div>
        <ComboPill combo={combo} flare={flare} />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-8 py-8">
        <div className="text-center">
          <p className="te-eyebrow mb-3">{direction === 'enToEs' ? '¿Qué significa?' : 'En inglés'}</p>
          <h2 className="te-big-word te-prompt" key={`${cursor}-${promptMain}`}>{promptMain}</h2>
        </div>
        <ChoiceGrid
          choices={choices}
          selectedKey={selectedKey}
          isLocked={locked}
          pressedKey={pressedKey}
          onSelect={handleSelect}
        />
      </main>

      {showExit && <ExitConfirm onConfirm={onExit} onCancel={() => setShowExit(false)} />}
    </div>
  );
}
