// Speaking Lab: shadowing con evaluación de inteligibilidad.
// Protocolo (research): 1) escucha el modelo, 2) habla con el texto visible,
// 3) opcional: oculta el texto y repite de memoria. El ASR compara tu voz contra
// la frase objetivo en TODAS sus alternativas y pinta el diff palabra a palabra.
// Sin ASR (Firefox/sin internet): modo eco con autoevaluación honesta J/K.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import type { SentenceEntry, SpeakingLabConfig, TrainingSession, UserAnswer } from '../../types';
import { SENTENCES } from '../../data';
import { comboAfterFail, computeXp, getTargetTimeMs, registerOperation } from '../../lib/gameSystem';
import { calculateSessionMetrics } from '../../lib/scoring';
import { playCorrect, playIncorrect, playMicOff, playMicOn } from '../../lib/soundEngine';
import { asrErrorMessage, isAsrAvailable, listenOnce, speak, stopSpeaking } from '../../lib/speech';
import type { ListenHandle } from '../../lib/speech';
import { pronVerdict, scorePronunciation } from '../../lib/pronunciation';
import type { PronScore } from '../../lib/pronunciation';
import { ComboPill, ExitConfirm, Keycap, ListenButton, MicButton, ProgressRing, ProgressTopBar, WordDiff } from '../ui';

const shuffle = <T,>(items: T[]): T[] => [...items].sort(() => Math.random() - 0.5);

const buildQueue = (config: SpeakingLabConfig): SentenceEntry[] => {
  if (config.level !== 'mixed') {
    const pool = SENTENCES.filter((sentence) =>
      config.level === 'B1' ? sentence.level === 'B1' || sentence.level === 'B2' : sentence.level === config.level,
    );
    return shuffle(pool).slice(0, config.amount);
  }
  // progresivo: A1 → A2 → B1 en tercios
  const order: Array<SentenceEntry['level'][]> = [['A1'], ['A2'], ['B1', 'B2']];
  const third = Math.ceil(config.amount / 3);
  const queue: SentenceEntry[] = [];
  for (const levels of order) {
    const chunk = shuffle(SENTENCES.filter((sentence) => levels.includes(sentence.level))).slice(0, third);
    queue.push(...chunk);
  }
  return queue.slice(0, config.amount);
};

export default function SpeakingLabScreen({
  config,
  sessions,
  onComplete,
  onExit,
}: {
  config: SpeakingLabConfig;
  sessions: TrainingSession[];
  onComplete: (session: TrainingSession, runStats: { xpEarned: number; bestCombo: number }) => void;
  onExit: () => void;
}) {
  const asrOk = useMemo(isAsrAvailable, []);
  const queue = useMemo(() => buildQueue(config), [config]);

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [live, setLive] = useState(false);
  const [interim, setInterim] = useState('');
  const [attempt, setAttempt] = useState<PronScore | null>(null);
  const [attemptCount, setAttemptCount] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [textHidden, setTextHidden] = useState(false);
  const [combo, setCombo] = useState(0);
  const [flare, setFlare] = useState(false);
  const [showExit, setShowExit] = useState(false);

  const answers = useRef<UserAnswer[]>([]);
  const xpEarned = useRef(0);
  const bestCombo = useRef(0);
  const bestScore = useRef(0);
  const startedAt = useRef(Date.now());
  const shownAt = useRef(Date.now());
  const handle = useRef<ListenHandle | null>(null);

  const current = queue[index];
  const total = queue.length;

  const playModel = useCallback((rate?: number) => {
    if (!current) return;
    setPlaying(true);
    speak(current.en, { rate: rate ?? config.rate, onEnd: () => setPlaying(false) });
  }, [config.rate, current]);

  useEffect(() => {
    shownAt.current = Date.now();
    setAttempt(null);
    setAttemptCount(0);
    setMicError(null);
    setInterim('');
    bestScore.current = 0;
    playModel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => () => {
    handle.current?.abort();
    stopSpeaking();
  }, []);

  const startListening = useCallback(async () => {
    if (!current || live) return;
    stopSpeaking();
    setMicError(null);
    setInterim('');
    setLive(true);
    playMicOn();
    const listener = listenOnce({ timeoutMs: 12000, onInterim: setInterim });
    handle.current = listener;
    const result = await listener.result;
    setLive(false);
    playMicOff();
    if (result.error && !result.alternatives.length) {
      setMicError(asrErrorMessage(result.error));
      return;
    }
    const score = scorePronunciation(current.en, result.alternatives);
    setAttempt(score);
    setAttemptCount((count) => count + 1);
    bestScore.current = Math.max(bestScore.current, score.score);
    if (score.score >= config.passScore) playCorrect(combo + 1);
    else playIncorrect();
  }, [combo, config.passScore, current, live]);

  const stopListening = useCallback(() => {
    handle.current?.stop();
  }, []);

  const registerAndAdvance = useCallback((isCorrect: boolean, pronScore?: number) => {
    if (!current) return;
    const responseTimeMs = Date.now() - shownAt.current;
    answers.current.push({
      exerciseId: `speak-${index}`,
      prompt: current.en,
      input: pronScore !== undefined ? `score ${pronScore}` : isCorrect ? 'eco: bien' : 'eco: costó',
      correctAnswer: current.en,
      isCorrect,
      responseTimeMs,
      level: current.level,
      pronScore,
    });
    registerOperation();

    if (isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      bestCombo.current = Math.max(bestCombo.current, nextCombo);
      setFlare(true);
      window.setTimeout(() => setFlare(false), 340);
      xpEarned.current += computeXp({
        isCorrect: true,
        level: current.level,
        responseTimeMs,
        targetTimeMs: getTargetTimeMs('speakingLab'),
        comboAfterAnswer: nextCombo,
      });
    } else {
      setCombo(comboAfterFail(combo));
    }

    if (index + 1 >= total) {
      const totalTimeMs = Date.now() - startedAt.current;
      const finalAnswers = answers.current;
      const pronScores = finalAnswers.map((answer) => answer.pronScore).filter((score): score is number => score !== undefined);
      const heroScore = pronScores.length
        ? Math.round(pronScores.reduce((sum, score) => sum + score, 0) / pronScores.length)
        : finalAnswers.filter((answer) => answer.isCorrect).length;
      const session: TrainingSession = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        kind: 'speakingLab',
        config,
        metrics: calculateSessionMetrics({ answers: finalAnswers, totalTimeMs, kind: 'speakingLab', sessions, heroScore }),
        answers: finalAnswers,
      };
      onComplete(session, { xpEarned: xpEarned.current, bestCombo: bestCombo.current });
    } else {
      setIndex(index + 1);
    }
  }, [combo, config, current, index, onComplete, sessions, total]);

  // atajos: Espacio = escuchar modelo, M = mic, Enter = siguiente (tras intento)
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (showExit) return;
      if (event.key === 'Escape') {
        setShowExit(true);
        return;
      }
      if (event.key === ' ') {
        event.preventDefault();
        playModel();
        return;
      }
      if (asrOk && (event.key === 'm' || event.key === 'M')) {
        if (live) stopListening();
        else void startListening();
        return;
      }
      if (asrOk && event.key === 'Enter' && attempt) {
        registerAndAdvance(bestScore.current >= config.passScore, bestScore.current);
        return;
      }
      if (!asrOk) {
        if (event.key === 'j' || event.key === 'J') registerAndAdvance(true);
        if (event.key === 'k' || event.key === 'K') registerAndAdvance(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [asrOk, attempt, config.passScore, live, playModel, registerAndAdvance, showExit, startListening, stopListening]);

  if (!current) {
    return (
      <div className="te-screen mx-auto grid min-h-screen w-full max-w-xl place-items-center px-6">
        <div className="te-card p-8 text-center">
          <p className="te-display text-xl font-bold">No hay frases para este nivel</p>
          <button type="button" className="te-btn-cta mt-5 px-6 py-3 text-sm" onClick={onExit}>Configurar</button>
        </div>
      </div>
    );
  }

  const verdict = attempt ? pronVerdict(attempt.score) : null;
  const verdictColor = verdict?.tone === 'good' ? 'var(--te-good)' : verdict?.tone === 'mid' ? 'var(--te-mid)' : 'var(--te-bad)';
  const passed = attempt !== null && bestScore.current >= config.passScore;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-5 pb-10 pt-6 sm:px-8">
      <ProgressTopBar progress={(index / total) * 100} hot={combo >= 3} />

      <header className="flex items-center justify-between gap-3">
        <button type="button" className="te-btn-ghost p-2" onClick={() => setShowExit(true)} aria-label="Salir">
          <X size={18} />
        </button>
        <span className="te-eyebrow">{index + 1} / {total} · {current.level}</span>
        <ComboPill combo={combo} flare={flare} />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-6 py-8 text-center">
        {/* la frase objetivo */}
        <div className="w-full">
          <p className="te-eyebrow mb-3">Escucha y repite{current.focus ? ` · reto: ${current.focus}` : ''}</p>
          {attempt ? (
            <div className="min-h-[72px]">
              <WordDiff words={attempt.words} />
            </div>
          ) : (
            <p className="te-display te-prompt-long mx-auto max-w-2xl font-bold" style={{ opacity: textHidden ? 0 : 1, transition: 'opacity 200ms ease' }}>
              {current.en}
            </p>
          )}
          <p className="mt-2 text-sm" style={{ color: 'var(--te-fg-muted)' }}>{current.es}</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <ListenButton playing={playing} label="Modelo (Espacio)" onClick={() => playModel()} />
          <button type="button" className="te-btn-ghost px-3 py-2 text-xs" onClick={() => playModel(0.7)}>0.7× lento</button>
          {!attempt && (
            <button type="button" className="te-btn-ghost inline-flex items-center gap-2 px-3 py-2 text-xs" onClick={() => setTextHidden((value) => !value)}>
              {textHidden ? <Eye size={14} /> : <EyeOff size={14} />} {textHidden ? 'Mostrar texto' : 'Ocultar texto (pro)'}
            </button>
          )}
        </div>

        {asrOk ? (
          <>
            <MicButton live={live} onClick={() => (live ? stopListening() : void startListening())} />
            {live && (
              <p className="te-live-transcript text-base" aria-live="polite">{interim || 'Te escucho…'}</p>
            )}
            {micError && !live && (
              <p className="text-sm" style={{ color: 'var(--te-bad)' }}>{micError}</p>
            )}
            {attempt && !live && (
              <div className="te-screen flex flex-col items-center gap-4">
                <div className="flex items-center gap-5">
                  <ProgressRing
                    value={attempt.score / 100}
                    size={88}
                    stroke={7}
                    color={verdictColor}
                    label={`Inteligibilidad ${attempt.score} de 100`}
                  >
                    <span className="te-pron-score text-2xl" style={{ color: verdictColor }}>{attempt.score}</span>
                  </ProgressRing>
                  <div className="text-left">
                    <p className="te-display text-base font-bold" style={{ color: verdictColor }}>{verdict?.label}</p>
                    <p className="mt-1 text-xs" style={{ color: 'var(--te-fg-muted)' }}>
                      Intento {attemptCount} · meta {config.passScore}% · se oyó: “{attempt.bestTranscript || '—'}”
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button type="button" className="te-btn-ghost px-5 py-3 text-sm" onClick={() => void startListening()}>
                    Reintentar (M)
                  </button>
                  <button type="button" className="te-btn-cta px-6 py-3 text-sm" onClick={() => registerAndAdvance(passed, bestScore.current)}>
                    {passed ? 'Siguiente (Enter)' : 'Continuar igual (Enter)'}
                  </button>
                </div>
              </div>
            )}
            {!attempt && !live && (
              <p className="text-xs" style={{ color: 'var(--te-fg-muted)' }}>
                <Keycap label="M" /> hablar · <Keycap label="Espacio" /> oír el modelo
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <p className="te-card max-w-md px-5 py-3 text-sm" style={{ color: 'var(--te-fg-muted)' }}>
              Modo eco: escucha el modelo, dilo EN VOZ ALTA (el efecto de producción es real aunque nadie te escuche) y autoevalúate.
            </p>
            <div className="grid w-full max-w-md grid-cols-2 gap-3">
              <button type="button" className="te-btn-ghost flex items-center justify-center gap-2 px-4 py-4 text-sm" onClick={() => registerAndAdvance(false)}>
                <Keycap label="K" /> Me costó
              </button>
              <button type="button" className="te-btn-cta flex items-center justify-center gap-2 px-4 py-4 text-sm" onClick={() => registerAndAdvance(true)}>
                <Keycap label="J" /> Me salió bien
              </button>
            </div>
          </div>
        )}
      </main>

      {showExit && <ExitConfirm onConfirm={onExit} onCancel={() => setShowExit(false)} />}
    </div>
  );
}
