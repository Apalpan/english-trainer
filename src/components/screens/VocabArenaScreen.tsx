// Arena de Vocabulario: opción múltiple adaptativa EN↔ES.
// Retrieval puro: cada palabra es una pregunta; fallar re-encola a +3 (re-test cercano)
// y muestra la frase de ejemplo (el momento de aprendizaje). SRS y meta diaria por palabra.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { AnswerChoice, ChoiceKey, TrainingSession, UserAnswer, VocabArenaConfig, WordEntry } from '../../types';
import { WORDS } from '../../data';
import { buildWordChoices } from '../../lib/distractors';
import { comboAfterFail, computeXp, getTargetTimeMs, registerOperation } from '../../lib/gameSystem';
import { isComboMilestone } from '../../lib/gameSystem';
import { calculateSessionMetrics } from '../../lib/scoring';
import { buildWordQueue, filterPool, reinsertAfterFail } from '../../lib/sessionQueue';
import { playComboMilestone, playCorrect, playIncorrect } from '../../lib/soundEngine';
import { gradeWord } from '../../lib/srs';
import { speak, stopSpeaking } from '../../lib/speech';
import { ChoiceGrid, ComboPill, ExitConfirm, ProgressTopBar } from '../ui';

type ItemDirection = 'enToEs' | 'esToEn';

interface ArenaItem {
  word: WordEntry;
  direction: ItemDirection;
}

export default function VocabArenaScreen({
  config,
  sessions,
  onComplete,
  onExit,
}: {
  config: VocabArenaConfig;
  sessions: TrainingSession[];
  onComplete: (session: TrainingSession, runStats: { xpEarned: number; bestCombo: number }) => void;
  onExit: () => void;
}) {
  const pool = useMemo(() => filterPool(WORDS, config.themes, config.levels), [config.themes, config.levels]);

  const [queue, setQueue] = useState<ArenaItem[]>(() =>
    buildWordQueue(pool, config.amount).map((word) => ({
      word,
      direction: config.direction === 'mixed' ? (Math.random() < 0.5 ? 'enToEs' : 'esToEn') : config.direction,
    })),
  );
  const [index, setIndex] = useState(0);
  const [locked, setLocked] = useState(false);
  const [selectedKey, setSelectedKey] = useState<ChoiceKey | null>(null);
  const [pressedKey, setPressedKey] = useState<ChoiceKey | null>(null);
  const [burst, setBurst] = useState<'correct' | 'wrong' | null>(null);
  const [combo, setCombo] = useState(0);
  const [flare, setFlare] = useState(false);
  const [showExit, setShowExit] = useState(false);

  const answers = useRef<UserAnswer[]>([]);
  const xpEarned = useRef(0);
  const bestCombo = useRef(0);
  const failedThisSession = useRef(new Set<string>());
  const startedAt = useRef(Date.now());
  const shownAt = useRef(Date.now());
  const timers = useRef<number[]>([]);

  const current = queue[index];
  const total = queue.length;

  // deps SOLO index: la reinserción por fallo muta queue en pleno feedback y un
  // recompute rebarajaría las opciones ya mostradas (queue[index] no cambia ahí)
  const choices: AnswerChoice[] = useMemo(() => {
    if (!current) return [];
    return buildWordChoices(current.word, pool, current.direction);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // audio al mostrar: dual coding en EN→ES (oye la palabra que lee)
  useEffect(() => {
    shownAt.current = Date.now();
    if (config.audio && current && current.direction === 'enToEs') {
      speak(current.word.en, { rate: 0.95 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    stopSpeaking();
  }, []);

  const finish = useCallback(() => {
    const totalTimeMs = Date.now() - startedAt.current;
    const session: TrainingSession = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      kind: 'vocabArena',
      config,
      metrics: calculateSessionMetrics({ answers: answers.current, totalTimeMs, kind: 'vocabArena', sessions }),
      answers: answers.current,
    };
    onComplete(session, { xpEarned: xpEarned.current, bestCombo: bestCombo.current });
  }, [config, onComplete, sessions]);

  const advance = useCallback(() => {
    setLocked(false);
    setSelectedKey(null);
    setBurst(null);
    setIndex((value) => value + 1);
  }, []);

  const handleSelect = useCallback((choice: AnswerChoice) => {
    if (locked || !current) return;
    const responseTimeMs = Date.now() - shownAt.current;
    setLocked(true);
    setSelectedKey(choice.key);

    const isCorrect = choice.isCorrect;
    const word = current.word;
    answers.current.push({
      exerciseId: `${word.id}-${answers.current.length}`,
      prompt: current.direction === 'enToEs' ? word.en : word.es,
      input: choice.label,
      correctAnswer: current.direction === 'enToEs' ? word.es : word.en,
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
      bestCombo.current = Math.max(bestCombo.current, nextCombo);
      setFlare(true);
      timers.current.push(window.setTimeout(() => setFlare(false), 340));
      xpEarned.current += computeXp({
        isCorrect: true,
        level: word.level,
        responseTimeMs,
        targetTimeMs: getTargetTimeMs('vocabArena'),
        comboAfterAnswer: nextCombo,
      });
      if (isComboMilestone(nextCombo)) playComboMilestone();
      else playCorrect(nextCombo);
      if (!failedThisSession.current.has(word.id)) gradeWord(word.id, 'good');
      // producción ES→EN: al acertar, escucha la pronunciación correcta
      if (config.audio && current.direction === 'esToEn') speak(word.en, { rate: 0.95 });
      setBurst('correct');
      timers.current.push(window.setTimeout(() => {
        if (index + 1 >= queue.length) finish();
        else advance();
      }, 750));
    } else {
      setCombo(comboAfterFail(combo));
      playIncorrect();
      gradeWord(word.id, 'fail');
      failedThisSession.current.add(word.id);
      setQueue((value) => reinsertAfterFail(value, current, index));
      setBurst('wrong');
      timers.current.push(window.setTimeout(() => {
        // queue creció con la reinserción: nunca es el último
        advance();
      }, 2100));
    }
  }, [advance, combo, config.audio, current, finish, index, locked, queue.length]);

  // teclado 1-4 + Escape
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

  if (!current) {
    return (
      <div className="te-screen mx-auto grid min-h-screen w-full max-w-xl place-items-center px-6">
        <div className="te-card p-8 text-center">
          <p className="te-display text-xl font-bold">No hay suficientes palabras</p>
          <p className="mt-2 text-sm" style={{ color: 'var(--te-fg-muted)' }}>Agrega más temas o niveles en la configuración.</p>
          <button type="button" className="te-btn-cta mt-5 px-6 py-3 text-sm" onClick={onExit}>Configurar</button>
        </div>
      </div>
    );
  }

  const promptMain = current.direction === 'enToEs' ? current.word.en : current.word.es;
  const wrongExample = locked && selectedKey !== null && !choices.find((choice) => choice.key === selectedKey)?.isCorrect;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col px-5 pb-10 pt-6 sm:px-8">
      <ProgressTopBar progress={(index / total) * 100} hot={combo >= 6} />
      {burst && <div className="te-burst" data-kind={burst} key={`${burst}-${index}`} />}

      <header className="flex items-center justify-between gap-3">
        <button type="button" className="te-btn-ghost p-2" onClick={() => setShowExit(true)} aria-label="Salir">
          <X size={18} />
        </button>
        <span className="te-eyebrow">{index + 1} / {total}</span>
        <ComboPill combo={combo} flare={flare} />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-8 py-8">
        <div className="text-center">
          <p className="te-eyebrow mb-3">{current.direction === 'enToEs' ? '¿Qué significa?' : 'Dilo en inglés'}</p>
          <h2 className="te-big-word te-prompt" key={`${index}-${promptMain}`}>{promptMain}</h2>
          {current.direction === 'enToEs' && <p className="te-ipa mt-2 text-lg">/{current.word.ipa}/</p>}
          {wrongExample && (
            <div className="te-card mt-5 px-5 py-3 text-left" style={{ borderColor: 'var(--te-bad)' }}>
              <p className="text-sm font-semibold">{current.word.exampleEn}</p>
              <p className="mt-0.5 text-sm" style={{ color: 'var(--te-fg-muted)' }}>{current.word.exampleEs}</p>
            </div>
          )}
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
