// Motor de voz del navegador: TTS (speechSynthesis) + ASR (SpeechRecognition).
// En Edge las voces "Online (Natural)" de Microsoft suenan casi humanas; en Chrome
// cae a "Google US English". El ASR solo existe en Chrome/Edge con conexión:
// speaking/listening degradan con mensaje claro, nunca rompen la app.

/* =============================== TTS =============================== */

let cachedVoices: SpeechSynthesisVoice[] = [];

const refreshVoices = () => {
  if (typeof speechSynthesis === 'undefined') return;
  const all = speechSynthesis.getVoices();
  if (all.length) cachedVoices = all.filter((voice) => voice.lang.toLowerCase().startsWith('en'));
};

if (typeof speechSynthesis !== 'undefined') {
  refreshVoices();
  speechSynthesis.onvoiceschanged = refreshVoices;
}

export const isTtsAvailable = () => typeof speechSynthesis !== 'undefined';

/** Prioridad: Natural en-US (Edge) → Google US → cualquier en-US → cualquier en. */
export const pickVoice = (): SpeechSynthesisVoice | null => {
  if (!cachedVoices.length) refreshVoices();
  const byPriority = [
    (voice: SpeechSynthesisVoice) => voice.lang.startsWith('en-US') && /natural/i.test(voice.name),
    (voice: SpeechSynthesisVoice) => /natural/i.test(voice.name),
    (voice: SpeechSynthesisVoice) => voice.lang.startsWith('en-US') && /google/i.test(voice.name),
    (voice: SpeechSynthesisVoice) => voice.lang.startsWith('en-US'),
    () => true,
  ];
  for (const matches of byPriority) {
    const found = cachedVoices.find(matches);
    if (found) return found;
  }
  return null;
};

export const getVoiceLabel = (): string => {
  const voice = pickVoice();
  if (!voice) return 'Sin voz en inglés';
  return voice.name.replace(/Microsoft |Online \(Natural\) - English \(United States\)| - English.*$/g, '').trim() || voice.name;
};

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  onEnd?: () => void;
}

/** Habla cancelando cualquier locución anterior (una sola voz activa siempre). */
export const speak = (text: string, options: SpeakOptions = {}) => {
  if (!isTtsAvailable()) {
    options.onEnd?.();
    return;
  }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? 'en-US';
  utterance.rate = options.rate ?? 1;
  utterance.pitch = options.pitch ?? 1;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    options.onEnd?.();
  };
  utterance.onend = finish;
  utterance.onerror = finish;
  // Chrome a veces nunca dispara onend con cancel() previo: red de seguridad.
  const estimateMs = Math.max(1200, (text.length / 11) * 1000 / (options.rate ?? 1) + 700);
  window.setTimeout(finish, estimateMs + 2500);
  speechSynthesis.speak(utterance);
};

export const speakAsync = (text: string, rate = 1) =>
  new Promise<void>((resolve) => speak(text, { rate, onEnd: resolve }));

export const stopSpeaking = () => {
  if (isTtsAvailable()) speechSynthesis.cancel();
};

/* =============================== ASR =============================== */

type RecognitionCtor = new () => SpeechRecognitionLike;

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface RecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    length: number;
    [index: number]: { transcript: string; confidence: number };
  }>;
}

const getRecognitionCtor = (): RecognitionCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const isAsrAvailable = () => getRecognitionCtor() !== null;

export type AsrErrorCode = 'unsupported' | 'not-allowed' | 'no-speech' | 'network' | 'aborted' | 'unknown';

export const asrErrorMessage = (code: AsrErrorCode): string => {
  switch (code) {
    case 'unsupported':
      return 'Tu navegador no soporta reconocimiento de voz. Usa Chrome o Edge.';
    case 'not-allowed':
      return 'Permiso de micrófono denegado. Actívalo en el candado de la barra de direcciones.';
    case 'no-speech':
      return 'No se escuchó nada. Acércate al micrófono e inténtalo otra vez.';
    case 'network':
      return 'El reconocimiento necesita conexión a internet.';
    case 'aborted':
      return 'Escucha cancelada.';
    default:
      return 'Error del micrófono. Inténtalo otra vez.';
  }
};

export interface ListenResult {
  /** transcript principal + alternativas del motor, ya en minúsculas */
  alternatives: string[];
  error?: AsrErrorCode;
}

export interface ListenHandle {
  stop: () => void;
  abort: () => void;
  result: Promise<ListenResult>;
}

/**
 * Abre el micrófono una vez y resuelve con las alternativas finales.
 * `onInterim` recibe el texto parcial en vivo para pintar feedback inmediato.
 * Corta solo por silencio del motor o timeout duro (red de seguridad).
 */
export const listenOnce = (options: { timeoutMs?: number; onInterim?: (text: string) => void } = {}): ListenHandle => {
  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    return {
      stop: () => undefined,
      abort: () => undefined,
      result: Promise.resolve({ alternatives: [], error: 'unsupported' }),
    };
  }
  const recognition = new Ctor();
  recognition.lang = 'en-US';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 4;

  let settled = false;
  let finalAlternatives: string[] = [];
  let errorCode: AsrErrorCode | undefined;
  let resolveResult: (value: ListenResult) => void = () => undefined;
  const result = new Promise<ListenResult>((resolve) => {
    resolveResult = resolve;
  });

  const settle = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timeout);
    resolveResult({ alternatives: finalAlternatives, error: finalAlternatives.length ? undefined : errorCode ?? (finalAlternatives.length ? undefined : 'no-speech') });
  };

  recognition.onresult = (event) => {
    let interim = '';
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const res = event.results[index];
      if (res.isFinal) {
        const alts: string[] = [];
        for (let alt = 0; alt < res.length; alt += 1) {
          const transcript = res[alt]?.transcript?.trim().toLowerCase();
          if (transcript) alts.push(transcript);
        }
        finalAlternatives = alts;
      } else {
        interim += res[0]?.transcript ?? '';
      }
    }
    if (interim) options.onInterim?.(interim.trim().toLowerCase());
  };

  recognition.onerror = (event) => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') errorCode = 'not-allowed';
    else if (event.error === 'no-speech') errorCode = 'no-speech';
    else if (event.error === 'network') errorCode = 'network';
    else if (event.error === 'aborted') errorCode = 'aborted';
    else errorCode = 'unknown';
  };

  recognition.onend = settle;

  const timeout = window.setTimeout(() => {
    try {
      recognition.stop();
    } catch {
      settle();
    }
  }, options.timeoutMs ?? 9000);

  try {
    recognition.start();
  } catch {
    errorCode = 'unknown';
    settle();
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        settle();
      }
    },
    abort: () => {
      errorCode = 'aborted';
      try {
        recognition.abort();
      } catch {
        settle();
      }
    },
    result,
  };
};
