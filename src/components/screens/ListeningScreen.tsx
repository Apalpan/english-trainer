// Listening: decodificación auditiva pura — el texto inglés nunca se ve antes de responder.
// Palabras: ¿qué palabra oíste? (distractores por parecido de forma).
// Frases: cloze auditivo — la frase suena completa y eliges la palabra del hueco.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { AnswerChoice, CEFRLevel, ChoiceKey, ListeningConfig, SentenceEntry, TrainingSession, UserAnswer, WordEntry, WordTheme } from '../../types';
import { SENTENCES, WORDS } from '../../data';
import { buildWordChoices } from '../../lib/distractors';
import { comboAfterFail, computeXp, getTargetTimeMs, isComboMilestone, registerOperation } from '../../lib/gameSystem';
import { calculateSessionMetrics } from '../../lib/scoring';
import { buildWordQueue, filterPool } from '../../lib/sessionQueue';
import { playComboMilestone, playCorrect, playIncorrect, playListenCue } from '../../lib/soundEngine';
import { gradeWord } from '../../lib/srs';
import { speak, stopSpeaking } from '../../lib/speech';
import { ChoiceGrid, ComboPill, ExitConfirm, ListenButton, ProgressTopBar } from '../ui';

const KEYS: ChoiceKey[] = ['1', '2', '3', '4'];

interface ListeningItem {
  kind: 'word' | 'sentence';
  word?: WordEntry;
  sentence?: SentenceEntry;
  gapWord?: string;
  displaySentence?: string;
  choices: AnswerChoice[];
  speakText: string;
  correctAnswer: string;
  level: CEFRLevel;
  theme?: WordTheme;
}

const levenshtein = (a: string, b: string): number => {
  const cols = b.length + 1;
  const distance = new Array<number>(cols).fill(0).map((_, i) => i);
  for (let row = 1; row <= a.length; row += 1) {
    let prev = distance[0];
    distance[0] = row;
    for (let col = 1; col < cols; col += 1) {
      const temp = distance[col];
      distance[col] = Math.min(distance[col] + 1, distance[col - 1] + 1, prev + (a[row - 1] === b[col - 1] ? 0 : 1));
      prev = temp;
    }
  }
  return distance[cols - 1];
};

const shuffle = <T,>(items: T[]): T[] => [...items].sort(() => Math.random() - 0.5);

const pickGapWord = (sentence: string): string | null => {
  const words = sentence
    .replace(/[^a-zA-Z' ]+/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 4 && !word.includes("'"));
  if (!words.length) return null;
  return words.sort((a, b) => b.length - a.length)[0];
};

const buildSentenceItem = (sentence: SentenceEntry): ListeningItem | null => {
  const gapWord = pickGapWord(sentence.en);
  if (!gapWord) return null;
  const lower = gapWord.toLowerCase();
  const candidates = shuffle(
    WORDS
      .map((word) => word.en.toLowerCase())
      .filter((en) => !en.includes(' ') && en !== lower)
      .map((en) => ({ en, distance: levenshtein(lower, en) }))
      .filter((candidate) => candidate.distance <= Math.max(2, Math.floor(lower.length / 2)))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 10),
  ).slice(0, 3);
  while (candidates.length < 3) {
    const filler = WORDS[Math.floor(Math.random() * WORDS.length)].en.toLowerCase();
    if (filler !== lower && !filler.includes(' ') && !candidates.some((candidate) => candidate.en === filler)) {
      candidates.push({ en: filler, distance: 99 });
    }
  }
  const options = shuffle([
    { label: lower, isCorrect: true },
    ...candidates.map((candidate) => ({ label: candidate.en, isCorrect: false })),
  ]);
  const escaped = gapWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    kind: 'sentence',
    sentence,
    gapWord,
    displaySentence: sentence.en.replace(new RegExp(`\\b${escaped}\\b`), '_____'),
    choices: options.map((option, index) => ({ key: KEYS[index], label: option.label, isCorrect: option.isCorrect })),
    speakText: sentence.en,
    correctAnswer: lower,
    level: sentence.level,
  };
};

export default function ListeningScreen({
  config,
  sessions,
  onComplete,
  onExit,
}: {
  config: ListeningConfig;
  sessions: TrainingSession[];
  onComplete: (session: TrainingSession, runStats: { xpEarned: number; bestCombo: number }) => void;
  onExit: () => void;
}) {
  const items = useMemo<ListeningItem[]>(() => {
    const pool = filterPool(WORDS, config.themes, config.levels);
    const wordItems: ListeningItem[] = buildWordQueue(pool, config.amount).map((word) => ({
      kind: 'word' as const,
      word,
      choices: buildWordChoices(word, pool, 'esToEn', 'sound'),
      speakText: word.en,
      correctAnswer: word.en,
      level: word.level,
      theme: word.theme,
    }));
    const sentencePool = shuffle(SENTENCES.filter((sentence) => config.levels.includes(sentence.level)));
    const sentenceItems = sentencePool.map(buildSentenceItem).filter((item): item is ListeningItem => item !== null);

    if (config.source === 'word') return wordItems.slice(0, config.amount);
    if (config.source === 'sentence') return sentenceItems.slice(0, config.amount);
    const half = Math.ceil(config.amount / 2);
    return shuffle([...wordItems.slice(0, half), ...sentenceItems.slice(0, config.amount - half)]);
  }, [config]);

  const [index, setIndex] = useState(0);
  const [locked, setLocked] = useState(false);
  const [selectedKey, setSelectedKey] = useState<ChoiceKey | null>(null);
  const [pressedKey, setPressedKey] = useState<ChoiceKey | null>(null);
  const [burst, setBurst] = useState<'correct' | 'wrong' | null>(null);
  const [combo, setCombo] = useState(0);
  const [flare, setFlare] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showExit, setShowExit] = useState(false);

  const answers = useRef<UserAnswer[]>([]);
  const xpEarned = useRef(0);
  const bestCombo = useRef(0);
  const startedAt = useRef(Date.now());
  const shownAt = useRef(Date.now());
  const timers = useRef<number[]>([]);

  const current = items[index];
  const total = items.length;

  const playAudio = useCallback((rate = 0.92) => {
    if (!current) return;
    playListenCue();
    setPlaying(true);
    window.setTimeout(() => speak(current.speakText, { rate, onEnd: () => setPlaying(false) }), 180);
  }, [current]);

  useEffect(() => {
    shownAt.current = Date.now();
    playAudio();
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
      kind: 'listening',
      config,
      metrics: calculateSessionMetrics({ answers: answers.current, totalTimeMs, kind: 'listening', sessions }),
      answers: answers.current,
    };
    onComplete(session, { xpEarned: xpEarned.current, bestCombo: bestCombo.current });
  }, [config, onComplete, sessions]);

  const handleSelect = useCallback((choice: AnswerChoice) => {
    if (locked || !current) return;
    const responseTimeMs = Date.now() - shownAt.current;
    setLocked(true);
    setSelectedKey(choice.key);

    const isCorrect = choice.isCorrect;
    answers.current.push({
      exerciseId: `listen-${index}`,
      prompt: current.kind === 'word' ? '¿Qué palabra oíste?' : current.displaySentence ?? '',
      input: choice.label,
      correctAnswer: current.correctAnswer,
      isCorrect,
      responseTimeMs,
      wordId: current.word?.id,
      level: current.level,
      theme: current.theme,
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
        level: current.level,
        responseTimeMs,
        targetTimeMs: getTargetTimeMs('listening'),
        comboAfterAnswer: nextCombo,
      });
      if (isComboMilestone(nextCombo)) playComboMilestone();
      else playCorrect(nextCombo);
      if (current.word) gradeWord(current.word.id, 'good');
      setBurst('correct');
    } else {
      setCombo(comboAfterFail(combo));
      playIncorrect();
      if (current.word) gradeWord(current.word.id, 'fail');
      setBurst('wrong');
    }

    timers.current.push(window.setTimeout(() => {
      setLocked(false);
      setSelectedKey(null);
      setBurst(null);
      if (index + 1 >= total) finish();
      else setIndex(index + 1);
    }, isCorrect ? 900 : 2300));
  }, [combo, current, finish, index, locked, total]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (showExit) return;
      if (event.key === 'Escape') {
        setShowExit(true);
        return;
      }
      if (event.key === 'r' || event.key === 'R') {
        playAudio(0.8);
        return;
      }
      const key = event.key as ChoiceKey;
      if (KEYS.includes(key)) {
        setPressedKey(key);
        window.setTimeout(() => setPressedKey(null), 140);
        const choice = current?.choices.find((candidate) => candidate.key === key);
        if (choice) handleSelect(choice);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [current, handleSelect, playAudio, showExit]);

  if (!current) {
    return (
      <div className="te-screen mx-auto grid min-h-screen w-full max-w-xl place-items-center px-6">
        <div className="te-card p-8 text-center">
          <p className="te-display text-xl font-bold">No hay material para esta selección</p>
          <button type="button" className="te-btn-cta mt-5 px-6 py-3 text-sm" onClick={onExit}>Configurar</button>
        </div>
      </div>
    );
  }

  const revealed = locked;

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
          <p className="te-eyebrow mb-4">{current.kind === 'word' ? '¿Qué palabra oíste?' : 'Completa lo que oíste'}</p>
          {current.kind === 'sentence' && (
            <p className="te-display te-prompt-long mx-auto max-w-2xl font-bold" key={`sentence-${index}`}>
              {revealed ? current.sentence?.en : current.displaySentence}
            </p>
          )}
          <div className="mt-5 flex items-center justify-center gap-3">
            <ListenButton playing={playing} label="Repetir (R)" onClick={() => playAudio(0.8)} />
          </div>
          {revealed && (
            <div className="te-card mt-5 inline-block px-5 py-3">
              {current.kind === 'word' && current.word ? (
                <>
                  <p className="te-display text-lg font-bold">{current.word.en} <span className="te-ipa text-sm">/{current.word.ipa}/</span></p>
                  <p className="text-sm" style={{ color: 'var(--te-fg-muted)' }}>{current.word.es}</p>
                </>
              ) : (
                <p className="text-sm" style={{ color: 'var(--te-fg-muted)' }}>{current.sentence?.es}</p>
              )}
            </div>
          )}
        </div>

        <ChoiceGrid
          choices={current.choices}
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
