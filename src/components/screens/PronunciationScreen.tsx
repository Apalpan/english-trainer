// Pares Mínimos: los contrastes que el español no tiene, en dos fases (HVPT):
// OÍDO — suena una palabra del par, ¿cuál fue? (discriminación 2AFC con voz variable)
// BOCA — dila tú; el ASR detecta si produjiste la palabra objetivo… o su gemela.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { PronunciationConfig, TrainingSession, UserAnswer } from '../../types';
import { MINIMAL_PAIRS } from '../../data';
import type { MinimalPair } from '../../data';
import { comboAfterFail, computeXp, getTargetTimeMs, isComboMilestone, registerOperation } from '../../lib/gameSystem';
import { calculateSessionMetrics } from '../../lib/scoring';
import { playComboMilestone, playCorrect, playIncorrect, playListenCue, playMicOff, playMicOn } from '../../lib/soundEngine';
import { asrErrorMessage, isAsrAvailable, listenOnce, speak, stopSpeaking } from '../../lib/speech';
import type { ListenHandle } from '../../lib/speech';
import { normalizeSpoken, wordSimilarity } from '../../lib/pronunciation';
import { ComboPill, ExitConfirm, Keycap, ListenButton, MicButton, ProgressTopBar } from '../ui';

type RoundKind = 'ear' | 'say';

interface Round {
  pair: MinimalPair;
  kind: RoundKind;
  /** palabra objetivo: la que suena (ear) o la que hay que decir (say) */
  target: string;
}

const shuffle = <T,>(items: T[]): T[] => [...items].sort(() => Math.random() - 0.5);

export default function PronunciationScreen({
  config,
  sessions,
  onComplete,
  onExit,
}: {
  config: PronunciationConfig;
  sessions: TrainingSession[];
  onComplete: (session: TrainingSession, runStats: { xpEarned: number; bestCombo: number }) => void;
  onExit: () => void;
}) {
  const asrOk = useMemo(isAsrAvailable, []);

  const rounds = useMemo<Round[]>(() => {
    const pairs = shuffle(MINIMAL_PAIRS);
    const built: Round[] = [];
    for (let i = 0; i < config.rounds; i += 1) {
      const pair = pairs[i % pairs.length];
      const effectiveMode: RoundKind = !asrOk
        ? 'ear'
        : config.mode === 'mixed'
          ? (i < Math.ceil(config.rounds / 2) ? 'ear' : 'say')
          : config.mode;
      built.push({ pair, kind: effectiveMode, target: Math.random() < 0.5 ? pair.a : pair.b });
    }
    return built;
  }, [asrOk, config.mode, config.rounds]);

  const [index, setIndex] = useState(0);
  const [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const [sayResult, setSayResult] = useState<'hit' | 'twin' | 'miss' | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [combo, setCombo] = useState(0);
  const [flare, setFlare] = useState(false);
  const [showExit, setShowExit] = useState(false);

  const answers = useRef<UserAnswer[]>([]);
  const xpEarned = useRef(0);
  const bestCombo = useRef(0);
  const startedAt = useRef(Date.now());
  const shownAt = useRef(Date.now());
  const handle = useRef<ListenHandle | null>(null);
  const timers = useRef<number[]>([]);

  const current = rounds[index];
  const total = rounds.length;

  const playTarget = useCallback((rate?: number) => {
    if (!current) return;
    playListenCue();
    setPlaying(true);
    // voz "variable": el rate cambia levemente por ronda para no memorizar el clip
    const baseRate = rate ?? 0.85 + (index % 3) * 0.07;
    window.setTimeout(() => speak(current.target, { rate: baseRate, onEnd: () => setPlaying(false) }), 200);
  }, [current, index]);

  useEffect(() => {
    shownAt.current = Date.now();
    setLocked(false);
    setSelected(null);
    setHeard(null);
    setSayResult(null);
    setMicError(null);
    if (current?.kind === 'ear') playTarget();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => () => {
    handle.current?.abort();
    timers.current.forEach((timer) => window.clearTimeout(timer));
    stopSpeaking();
  }, []);

  const finish = useCallback(() => {
    const totalTimeMs = Date.now() - startedAt.current;
    const finalAnswers = answers.current;
    const pronScores = finalAnswers.map((answer) => answer.pronScore).filter((score): score is number => score !== undefined);
    const heroScore = pronScores.length
      ? Math.round(pronScores.reduce((sum, score) => sum + score, 0) / pronScores.length)
      : finalAnswers.filter((answer) => answer.isCorrect).length;
    const session: TrainingSession = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      kind: 'pronunciation',
      config,
      metrics: calculateSessionMetrics({ answers: finalAnswers, totalTimeMs, kind: 'pronunciation', sessions, heroScore }),
      answers: finalAnswers,
    };
    onComplete(session, { xpEarned: xpEarned.current, bestCombo: bestCombo.current });
  }, [config, onComplete, sessions]);

  const registerRound = useCallback((isCorrect: boolean, input: string, pronScore?: number) => {
    if (!current) return;
    const responseTimeMs = Date.now() - shownAt.current;
    answers.current.push({
      exerciseId: `pron-${index}`,
      prompt: `${current.pair.a} / ${current.pair.b} (${current.pair.contrast})`,
      input,
      correctAnswer: current.target,
      isCorrect,
      responseTimeMs,
      level: 'A2',
      pronScore,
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
        level: 'A2',
        responseTimeMs,
        targetTimeMs: getTargetTimeMs('pronunciation'),
        comboAfterAnswer: nextCombo,
      });
      if (isComboMilestone(nextCombo)) playComboMilestone();
      else playCorrect(nextCombo);
    } else {
      setCombo(comboAfterFail(combo));
      playIncorrect();
    }
  }, [combo, current, index]);

  const advance = useCallback(() => {
    if (index + 1 >= total) finish();
    else setIndex(index + 1);
  }, [finish, index, total]);

  const handleEarPick = useCallback((word: string) => {
    if (!current || locked) return;
    setLocked(true);
    setSelected(word);
    registerRound(word === current.target, word);
    timers.current.push(window.setTimeout(advance, 2400));
  }, [advance, current, locked, registerRound]);

  const startSay = useCallback(async () => {
    if (!current || live || locked) return;
    stopSpeaking();
    setMicError(null);
    setLive(true);
    playMicOn();
    const listener = listenOnce({ timeoutMs: 8000 });
    handle.current = listener;
    const result = await listener.result;
    setLive(false);
    playMicOff();
    if (result.error && !result.alternatives.length) {
      setMicError(asrErrorMessage(result.error));
      return;
    }
    const spokenWords = result.alternatives.flatMap((alternative) => normalizeSpoken(alternative));
    const target = current.target.toLowerCase();
    const twin = (current.target === current.pair.a ? current.pair.b : current.pair.a).toLowerCase();
    const saidTarget = spokenWords.some((word) => wordSimilarity(word, target) >= 0.85);
    const saidTwin = spokenWords.some((word) => wordSimilarity(word, twin) >= 0.9);
    const outcome: 'hit' | 'twin' | 'miss' = saidTarget ? 'hit' : saidTwin ? 'twin' : 'miss';
    setSayResult(outcome);
    setHeard(result.alternatives[0] ?? '');
    setLocked(true);
    registerRound(outcome === 'hit', result.alternatives[0] ?? '', outcome === 'hit' ? 100 : outcome === 'twin' ? 20 : 45);
  }, [current, live, locked, registerRound]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (showExit) return;
      if (event.key === 'Escape') {
        setShowExit(true);
        return;
      }
      if (event.key === 'r' || event.key === 'R') {
        playTarget(0.75);
        return;
      }
      if (current?.kind === 'ear') {
        if (event.key === '1') handleEarPick(current.pair.a);
        if (event.key === '2') handleEarPick(current.pair.b);
      } else if (current?.kind === 'say') {
        if ((event.key === 'm' || event.key === 'M') && !locked) void startSay();
        if (event.key === 'Enter' && locked) advance();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [advance, current, handleEarPick, locked, playTarget, showExit, startSay]);

  if (!current) return null;

  const pairState = (word: string): 'idle' | 'correct' | 'wrong' | 'dim' => {
    if (!locked || current.kind !== 'ear') return 'idle';
    if (word === current.target) return 'correct';
    if (word === selected) return 'wrong';
    return 'dim';
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-5 pb-10 pt-6 sm:px-8">
      <ProgressTopBar progress={(index / total) * 100} hot={combo >= 6} />

      <header className="flex items-center justify-between gap-3">
        <button type="button" className="te-btn-ghost p-2" onClick={() => setShowExit(true)} aria-label="Salir">
          <X size={18} />
        </button>
        <span className="te-eyebrow">{index + 1} / {total} · {current.pair.contrast}</span>
        <ComboPill combo={combo} flare={flare} />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-7 py-8 text-center">
        {current.kind === 'ear' ? (
          <>
            <div>
              <p className="te-eyebrow mb-3">¿Cuál oíste?</p>
              <ListenButton playing={playing} label="Repetir (R)" onClick={() => playTarget(0.75)} />
            </div>
            <div className="grid w-full max-w-lg grid-cols-2 gap-4">
              {[current.pair.a, current.pair.b].map((word, wordIndex) => (
                <button
                  key={word}
                  type="button"
                  className="te-pair"
                  data-state={pairState(word) === 'idle' ? undefined : pairState(word)}
                  disabled={locked}
                  onClick={() => handleEarPick(word)}
                >
                  <span className="te-display text-3xl font-bold">{word}</span>
                  <Keycap label={String(wordIndex + 1)} />
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="te-eyebrow mb-3">Dilo tú</p>
              <p className="te-big-word te-prompt" key={current.target}>{current.target}</p>
              <p className="mt-2 text-sm" style={{ color: 'var(--te-fg-muted)' }}>
                No digas <strong>{current.target === current.pair.a ? current.pair.b : current.pair.a}</strong> — el micrófono nota la diferencia.
              </p>
              <div className="mt-4">
                <ListenButton playing={playing} label="Oír modelo (R)" onClick={() => playTarget(0.8)} />
              </div>
            </div>
            {!locked && <MicButton live={live} onClick={() => (live ? handle.current?.stop() : void startSay())} />}
            {micError && !live && <p className="text-sm" style={{ color: 'var(--te-bad)' }}>{micError}</p>}
            {sayResult && (
              <div className="te-screen flex flex-col items-center gap-3">
                <p className="te-display text-xl font-bold" style={{ color: sayResult === 'hit' ? 'var(--te-good)' : 'var(--te-bad)' }}>
                  {sayResult === 'hit' && '¡Esa es! El motor te entendió sin dudar.'}
                  {sayResult === 'twin' && `Dijiste la gemela: se escuchó “${heard}”.`}
                  {sayResult === 'miss' && `Se escuchó “${heard || 'nada claro'}” — otra vez, más despacio.`}
                </p>
                <button type="button" className="te-btn-cta px-6 py-3 text-sm" onClick={advance}>Siguiente (Enter)</button>
              </div>
            )}
          </>
        )}

        {locked && (
          <div className="te-card max-w-lg px-5 py-4 text-left te-screen">
            <p className="te-eyebrow">{current.pair.contrast}</p>
            <p className="mt-1 text-sm" style={{ color: 'var(--te-fg-mid)' }}>{current.pair.why}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" className="te-btn-ghost px-3 py-1.5 text-xs" onClick={() => { setPlaying(true); speak(current.pair.a, { rate: 0.8, onEnd: () => setPlaying(false) }); }}>
                🔊 {current.pair.a}
              </button>
              <button type="button" className="te-btn-ghost px-3 py-1.5 text-xs" onClick={() => { setPlaying(true); speak(current.pair.b, { rate: 0.8, onEnd: () => setPlaying(false) }); }}>
                🔊 {current.pair.b}
              </button>
            </div>
          </div>
        )}
      </main>

      {showExit && <ExitConfirm onConfirm={onExit} onCancel={() => setShowExit(false)} />}
    </div>
  );
}
