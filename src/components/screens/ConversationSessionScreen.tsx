// Sesión de conversación con el tutor: el corazón del producto.
// Máquina de estados explícita — cada estado tiene UI deliberada:
// intro (permiso mic) → tutor habla → listo → escuchando/grabando (parcial en vivo)
// → procesando → feedback (reintento) → siguiente turno → resumen.
// Errores recuperables: sin voz, permiso denegado, red, audio. Pausa en cualquier momento.
// Sin ASR (Firefox) o por preferencia: modo texto con el mismo evaluador.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Keyboard, Lightbulb, Mic, Pause, Play, RotateCcw, Target, X } from 'lucide-react';
import type { AsrErrorCode } from '../../lib/speech';
import { asrErrorMessage, isAsrAvailable, listenOnce, speak, stopSpeaking } from '../../lib/speech';
import type { ListenHandle } from '../../lib/speech';
import { evaluateTurn } from '../../conversation/evaluator';
import type { ConversationRecord, Scenario, SkillKey, TurnFeedback } from '../../conversation/types';
import { SKILL_META, SKILL_ORDER } from '../../conversation/types';
import { ExitConfirm, ListenButton, MicButton, ProgressTopBar, WordDiff } from '../ui';

type Phase = 'intro' | 'tutor' | 'ready' | 'listening' | 'processing' | 'feedback' | 'paused';

interface ChatItem {
  role: 'tutor' | 'user';
  text: string;
  overall?: number;
}

const skillTone = (score: number | null): string => {
  if (score === null) return 'var(--te-fg-muted)';
  if (score >= 75) return 'var(--te-good)';
  if (score >= 50) return 'var(--te-mid)';
  return 'var(--te-bad)';
};

export default function ConversationSessionScreen({
  scenario,
  onFinish,
  onExit,
}: {
  scenario: Scenario;
  onFinish: (record: ConversationRecord) => void;
  onExit: () => void;
}) {
  const asrOk = useMemo(isAsrAvailable, []);

  const [phase, setPhase] = useState<Phase>('intro');
  const [turnIndex, setTurnIndex] = useState(0);
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [interim, setInterim] = useState('');
  const [micError, setMicError] = useState<AsrErrorCode | null>(null);
  const [textMode, setTextMode] = useState(!asrOk);
  const [textDraft, setTextDraft] = useState('');
  const [feedback, setFeedback] = useState<TurnFeedback | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [playingModel, setPlayingModel] = useState(false);
  const [showExit, setShowExit] = useState(false);
  const [attempt, setAttempt] = useState(1);

  const bestFeedback = useRef<TurnFeedback | null>(null);
  const turnFeedbacks = useRef<TurnFeedback[]>([]);
  const startedSession = useRef(Date.now());
  const answerStartedAt = useRef(0);
  const listenHandle = useRef<ListenHandle | null>(null);
  const phaseBeforePause = useRef<Phase>('ready');
  const timers = useRef<number[]>([]);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const turn = scenario.turns[turnIndex];
  const total = scenario.turns.length;

  /* ---------- flujo de turnos ---------- */

  const startTurn = useCallback((index: number) => {
    const nextTurn = scenario.turns[index];
    setTurnIndex(index);
    setPhase('tutor');
    setFeedback(null);
    setShowHint(false);
    setAttempt(1);
    setMicError(null);
    bestFeedback.current = null;
    setChat((log) => [...log, { role: 'tutor', text: nextTurn.tutorEn }]);
    speak(nextTurn.tutorEn, { rate: 0.95, onEnd: () => setPhase((current) => (current === 'tutor' ? 'ready' : current)) });
  }, [scenario.turns]);

  useEffect(() => () => {
    listenHandle.current?.abort();
    timers.current.forEach((timer) => window.clearTimeout(timer));
    stopSpeaking();
  }, []);

  // autoscroll del log
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [chat, feedback, phase]);

  const replayTutor = useCallback((rate = 0.85) => {
    if (!turn || phase === 'listening') return;
    speak(turn.tutorEn, { rate });
  }, [phase, turn]);

  /* ---------- respuesta por voz ---------- */

  const processAnswer = useCallback((transcripts: string[], durationMs: number, inputMode: 'voice' | 'text') => {
    setPhase('processing');
    // pequeña espera deliberada: el usuario ve el estado "procesando"
    timers.current.push(window.setTimeout(() => {
      const result = evaluateTurn({ turn, transcripts, durationMs, inputMode });
      if (!bestFeedback.current || result.overall > bestFeedback.current.overall) bestFeedback.current = result;
      setChat((log) => [...log, { role: 'user', text: result.transcript || '(sin respuesta)', overall: result.overall }]);
      setFeedback(result);
      setPhase('feedback');
    }, 450));
  }, [turn]);

  const startListening = useCallback(async () => {
    if (phase === 'listening') return;
    stopSpeaking();
    setMicError(null);
    setInterim('');
    setPhase('listening');
    answerStartedAt.current = Date.now();
    const listener = listenOnce({ timeoutMs: 16000, onInterim: setInterim });
    listenHandle.current = listener;
    const result = await listener.result;
    const durationMs = Date.now() - answerStartedAt.current;
    setInterim('');
    if (result.error && !result.alternatives.length) {
      if (result.error !== 'aborted') setMicError(result.error);
      setPhase('ready');
      return;
    }
    processAnswer(result.alternatives, durationMs, 'voice');
  }, [phase, processAnswer]);

  const stopListening = useCallback(() => {
    listenHandle.current?.stop();
  }, []);

  /* ---------- respuesta escrita (fallback accesible) ---------- */

  const submitText = useCallback(() => {
    const text = textDraft.trim();
    if (!text || phase === 'processing') return;
    setTextDraft('');
    processAnswer([text.toLowerCase()], 0, 'text');
  }, [phase, processAnswer, textDraft]);

  /* ---------- reintento y avance ---------- */

  const retryTurn = useCallback(() => {
    setFeedback(null);
    setAttempt((value) => value + 1);
    setPhase('ready');
  }, []);

  const continueTurn = useCallback(() => {
    const committed = bestFeedback.current;
    if (committed) turnFeedbacks.current.push(committed);
    if (turnIndex + 1 >= total) {
      const feedbacks = turnFeedbacks.current;
      const bySkill: Partial<Record<SkillKey, number>> = {};
      for (const skill of SKILL_ORDER) {
        const scores = feedbacks
          .flatMap((item) => item.skills)
          .filter((entry) => entry.skill === skill && entry.score !== null)
          .map((entry) => entry.score as number);
        if (scores.length) bySkill[skill] = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
      }
      const record: ConversationRecord = {
        id: crypto.randomUUID(),
        scenarioId: scenario.id,
        scenarioTitle: scenario.title,
        level: scenario.level,
        dateISO: new Date().toISOString(),
        durationMs: Date.now() - startedSession.current,
        turnsDone: feedbacks.length,
        turnsTotal: total,
        skillAvgs: bySkill,
        overall: feedbacks.length
          ? Math.round(feedbacks.reduce((sum, item) => sum + item.overall, 0) / feedbacks.length)
          : 0,
        errorRuleIds: feedbacks.flatMap((item) => item.corrections.map((hit) => hit.ruleId)),
        voiceAnswers: feedbacks.filter((item) => item.inputMode === 'voice').length,
      };
      onFinish(record);
    } else {
      startTurn(turnIndex + 1);
    }
  }, [onFinish, scenario.id, scenario.level, scenario.title, startTurn, total, turnIndex]);

  /* ---------- pausa ---------- */

  const pauseSession = useCallback(() => {
    phaseBeforePause.current = phase === 'listening' ? 'ready' : phase;
    listenHandle.current?.abort();
    stopSpeaking();
    setPhase('paused');
  }, [phase]);

  const resumeSession = useCallback(() => {
    setPhase(phaseBeforePause.current === 'tutor' ? 'ready' : phaseBeforePause.current);
  }, []);

  /* ---------- teclado ---------- */

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (showExit) return;
      const typing = event.target instanceof HTMLInputElement;
      if (event.key === 'Escape') {
        if (phase === 'paused') resumeSession();
        else setShowExit(true);
        return;
      }
      if (typing) return;
      if (phase === 'feedback' && event.key === 'Enter') {
        continueTurn();
        return;
      }
      if ((event.key === 'm' || event.key === 'M') && asrOk && !textMode && (phase === 'ready' || phase === 'listening')) {
        if (phase === 'listening') stopListening();
        else void startListening();
        return;
      }
      if ((event.key === 'r' || event.key === 'R') && phase !== 'listening') replayTutor();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [asrOk, continueTurn, phase, replayTutor, resumeSession, showExit, startListening, stopListening, textMode]);

  /* ---------- estados del pill del tutor ---------- */

  const status: { state: string; label: string } = (() => {
    switch (phase) {
      case 'intro': return { state: 'idle', label: 'Listo para empezar' };
      case 'tutor': return { state: 'tutor', label: 'Tutor hablando' };
      case 'ready': return { state: 'idle', label: textMode ? 'Escribe tu respuesta' : 'Tu turno: toca el micrófono' };
      case 'listening': return { state: 'listening', label: 'Grabando… habla ahora' };
      case 'processing': return { state: 'processing', label: 'Procesando tu respuesta' };
      case 'feedback': return { state: 'done', label: 'Respuesta evaluada' };
      case 'paused': return { state: 'idle', label: 'Sesión en pausa' };
    }
  })();

  /* ---------- pantalla de introducción / permiso ---------- */

  if (phase === 'intro') {
    return (
      <div className="te-screen mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-5 px-5 py-10">
        <p className="te-eyebrow">{scenario.level} · {total} turnos · Conversación</p>
        <h1 className="te-display text-3xl font-bold" style={{ textWrap: 'balance' }}>{scenario.title}</h1>
        <p className="text-base" style={{ color: 'var(--te-fg-mid)', textWrap: 'pretty' }}>{scenario.situationEs}</p>

        <div className="te-objective" role="note">
          <Target size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--te-blue)' }} aria-hidden="true" />
          <span>El tutor habla en inglés y espera tu respuesta. Después de cada intervención recibes feedback y puedes reintentar antes de continuar.</span>
        </div>

        {asrOk ? (
          <div className="te-banner" data-tone="info" role="note">
            <Mic size={17} style={{ flexShrink: 0, marginTop: 2, color: 'var(--te-blue)' }} aria-hidden="true" />
            <span className="text-sm" style={{ color: 'var(--te-fg-mid)' }}>
              Al tocar el micrófono por primera vez, el navegador te pedirá <strong>permiso de micrófono</strong>. Acéptalo para practicar hablando. Si lo rechazas, puedes responder escribiendo.
            </span>
          </div>
        ) : (
          <div className="te-banner" data-tone="info" role="note">
            <Keyboard size={17} style={{ flexShrink: 0, marginTop: 2, color: 'var(--te-blue)' }} aria-hidden="true" />
            <span className="text-sm" style={{ color: 'var(--te-fg-mid)' }}>
              Tu navegador no soporta reconocimiento de voz (usa Chrome o Edge para hablar). Aquí practicarás <strong>escribiendo tus respuestas</strong> — el tutor sí habla en voz alta.
            </span>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button type="button" className="te-btn-ghost px-5 py-3 text-sm" onClick={onExit}>Volver</button>
          <button type="button" className="te-btn-cta te-btn-hero flex-1" onClick={() => startTurn(0)} autoFocus>
            Comenzar conversación <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-screen w-full max-w-3xl flex-col px-4 pb-4 pt-5 sm:px-8">
      <ProgressTopBar progress={(turnIndex / total) * 100} />

      {/* header: salir · escenario · estado · pausa */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" className="te-btn-ghost p-2.5" onClick={() => setShowExit(true)} aria-label="Salir de la conversación">
            <X size={18} aria-hidden="true" />
          </button>
          <button type="button" className="te-btn-ghost p-2.5" onClick={phase === 'paused' ? resumeSession : pauseSession} aria-label={phase === 'paused' ? 'Continuar sesión' : 'Pausar sesión'}>
            {phase === 'paused' ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
          </button>
        </div>
        <span className="te-eyebrow hidden sm:block">{scenario.title} · {turnIndex + 1}/{total}</span>
        <span className="te-eyebrow sm:hidden">{turnIndex + 1}/{total}</span>
        <div className="te-status" data-state={status.state} role="status" aria-live="polite">
          <span className="te-status-dot" aria-hidden="true" />
          {status.label}
        </div>
      </header>

      {/* log de conversación */}
      <div ref={logRef} className="te-chat-log mt-4 flex-1" aria-label="Conversación">
        {chat.map((item, index) => (
          <div key={index} className="te-bubble" data-role={item.role === 'user' ? 'user' : undefined}>
            {item.text}
            {item.role === 'user' && item.overall !== undefined && (
              <p className="te-bubble-meta">Comunicación {item.overall}/100</p>
            )}
          </div>
        ))}
        {phase === 'processing' && (
          <div className="te-bubble" style={{ maxWidth: '5.5rem' }} aria-label="Procesando">
            <span className="te-typing" aria-hidden="true"><span /><span /><span /></span>
          </div>
        )}
        {phase === 'listening' && (
          <div className="te-bubble" data-role="user" aria-live="polite">
            <span className="te-live-transcript">{interim || 'Te escucho…'}</span>
          </div>
        )}
      </div>

      {/* zona inferior: objetivo + interacción según fase */}
      <div className="flex flex-col gap-3 pt-2">
        {micError && phase === 'ready' && (
          <div className="te-banner" role="alert">
            <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2, color: 'var(--te-bad)' }} aria-hidden="true" />
            <div className="flex-1 text-sm" style={{ color: 'var(--te-fg-mid)' }}>
              {asrErrorMessage(micError)}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="te-btn-ghost px-3 py-1.5 text-xs" onClick={() => void startListening()}>
                  <RotateCcw size={12} style={{ display: 'inline', marginRight: 4 }} aria-hidden="true" />Reintentar
                </button>
                {(micError === 'not-allowed' || micError === 'network' || micError === 'unknown') && (
                  <button type="button" className="te-btn-ghost px-3 py-1.5 text-xs" onClick={() => { setTextMode(true); setMicError(null); }}>
                    <Keyboard size={12} style={{ display: 'inline', marginRight: 4 }} aria-hidden="true" />Responder escribiendo
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {(phase === 'ready' || phase === 'listening' || phase === 'tutor') && (
          <>
            <div className="te-objective">
              <Target size={15} style={{ flexShrink: 0, marginTop: 2, color: 'var(--te-blue)' }} aria-hidden="true" />
              <span><strong>Objetivo:</strong> {turn.objectiveEs}{attempt > 1 ? ` · intento ${attempt}` : ''}</span>
            </div>

            {showHint && (
              <div className="te-card px-4 py-3 text-sm te-screen" style={{ color: 'var(--te-fg-mid)' }}>
                <Lightbulb size={14} style={{ display: 'inline', marginRight: 6, color: 'var(--te-mid)' }} aria-hidden="true" />
                {turn.hintEs}
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ListenButton playing={phase === 'tutor'} compact label="Repetir la frase del tutor (R)" onClick={() => replayTutor()} />
                <button type="button" className="te-btn-ghost px-3 py-2.5 text-xs" onClick={() => setShowHint((value) => !value)}>
                  {showHint ? 'Ocultar ayuda' : '¿Cómo lo digo?'}
                </button>
              </div>
              {asrOk && (
                <button
                  type="button"
                  className="te-btn-ghost px-3 py-2.5 text-xs"
                  onClick={() => { setTextMode((value) => !value); setMicError(null); }}
                  aria-pressed={textMode}
                >
                  <Keyboard size={13} style={{ display: 'inline', marginRight: 5 }} aria-hidden="true" />
                  {textMode ? 'Usar micrófono' : 'Escribir'}
                </button>
              )}
            </div>

            {textMode ? (
              <form
                className="flex gap-2"
                onSubmit={(event) => { event.preventDefault(); submitText(); }}
              >
                <label htmlFor="conv-answer" className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
                  Tu respuesta en inglés
                </label>
                <input
                  id="conv-answer"
                  ref={inputRef}
                  className="te-conv-input"
                  placeholder="Escribe tu respuesta en inglés…"
                  value={textDraft}
                  onChange={(event) => setTextDraft(event.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={phase === 'tutor'}
                />
                <button type="submit" className="te-btn-cta px-5 text-sm" disabled={!textDraft.trim() || phase === 'tutor'}>
                  Enviar
                </button>
              </form>
            ) : (
              <div className="flex flex-col items-center gap-1.5 py-1">
                <MicButton
                  live={phase === 'listening'}
                  disabled={phase === 'tutor'}
                  onClick={() => (phase === 'listening' ? stopListening() : void startListening())}
                  label={phase === 'listening' ? 'Detener grabación' : 'Hablar (M)'}
                />
                <p className="text-xs" style={{ color: 'var(--te-fg-muted)' }}>
                  {phase === 'listening' ? 'Toca de nuevo para terminar' : 'Toca y habla (M)'}
                </p>
              </div>
            )}
          </>
        )}

        {/* feedback del intento */}
        {phase === 'feedback' && feedback && (
          <div className="te-card-solid te-screen max-h-[52vh] overflow-y-auto p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="te-display text-lg font-bold" style={{ color: skillTone(feedback.overall) }}>
                {feedback.overall}/100 · {feedback.passed ? 'Comunicado' : 'Vamos otra vez'}
              </p>
              <span className="te-eyebrow">Intento {attempt}</span>
            </div>

            {/* 5 señales */}
            <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-3">
              {feedback.skills.map((entry) => (
                <div key={entry.skill} title={entry.noteEs}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold" style={{ color: 'var(--te-fg-mid)' }}>{SKILL_META[entry.skill].label}</span>
                    <span className="text-xs font-bold" style={{ color: skillTone(entry.score) }}>
                      {entry.score === null ? '—' : entry.score}
                    </span>
                  </div>
                  <div className="te-skillbar-track mt-1">
                    <div className="te-skillbar-fill" data-verified={entry.score !== null && entry.score >= 75 ? 'true' : undefined} style={{ width: `${entry.score ?? 0}%` }} />
                  </div>
                </div>
              ))}
            </div>

            {/* diff palabra a palabra */}
            {feedback.inputMode === 'voice' && feedback.words.length > 0 && (
              <div className="mt-4"><WordDiff words={feedback.words} /></div>
            )}

            {/* correcciones de gramática */}
            {feedback.corrections.map((hit) => (
              <p key={hit.ruleId} className="mt-3 text-sm" style={{ color: 'var(--te-fg-mid)' }}>
                <span className="te-correction-wrong">{hit.wrong}</span>
                {' → '}
                <span className="te-correction-right">{hit.right}</span>
                <span className="block text-xs" style={{ color: 'var(--te-fg-muted)' }}>{hit.explainEs}</span>
              </p>
            ))}

            {/* frase modelo */}
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-3" style={{ borderColor: 'var(--te-border)' }}>
              <div className="min-w-0 flex-1">
                <p className="te-eyebrow">Una forma natural de decirlo</p>
                <p className="mt-0.5 text-sm font-semibold">{feedback.bestExpected.text}</p>
              </div>
              <ListenButton
                playing={playingModel}
                compact
                label="Escuchar la frase modelo"
                onClick={() => { setPlayingModel(true); speak(feedback.bestExpected.text, { rate: 0.85, onEnd: () => setPlayingModel(false) }); }}
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" className="te-btn-ghost flex items-center justify-center gap-2 px-4 py-3 text-sm" onClick={retryTurn}>
                <RotateCcw size={15} aria-hidden="true" /> Repetir intento
              </button>
              <button type="button" className="te-btn-cta flex items-center justify-center gap-2 px-4 py-3 text-sm" onClick={continueTurn} autoFocus>
                {turnIndex + 1 >= total ? 'Ver resumen' : 'Continuar'} <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* pausa */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-50 grid place-items-center p-6" style={{ background: 'rgb(5 7 24 / 0.72)' }} role="dialog" aria-modal="true" aria-label="Sesión en pausa">
          <div className="te-card-solid te-screen w-full max-w-sm p-6 text-center">
            <p className="te-display text-xl font-bold">Sesión en pausa</p>
            <p className="mt-1 text-sm" style={{ color: 'var(--te-fg-muted)' }}>
              {scenario.title} · turno {turnIndex + 1} de {total}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" className="te-btn-ghost px-4 py-3 text-sm" onClick={() => setShowExit(true)}>Terminar</button>
              <button type="button" className="te-btn-cta px-4 py-3 text-sm" onClick={resumeSession} autoFocus>Continuar</button>
            </div>
          </div>
        </div>
      )}

      {showExit && <ExitConfirm onConfirm={onExit} onCancel={() => setShowExit(false)} />}
    </div>
  );
}
