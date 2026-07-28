import { useMemo } from 'react';
import type { ReactElement } from 'react';
import { ArrowLeft, Ear, Layers, Mic, SpellCheck, Swords, Timer } from 'lucide-react';
import type {
  BlitzConfig,
  CEFRLevel,
  DrillKind,
  FlashCardsConfig,
  ListeningConfig,
  PronunciationConfig,
  SpeakingLabConfig,
  VocabArenaConfig,
  WordTheme,
} from '../../types';
import { LEVEL_META, THEME_META } from '../../types';
import { WORDS } from '../../data';
import { filterPool } from '../../lib/sessionQueue';
import { getPoolStats } from '../../lib/srs';
import { isAsrAvailable } from '../../lib/speech';
import { SectionLabel } from '../ui';

const ALL_THEMES = Object.keys(THEME_META) as WordTheme[];
const ALL_LEVELS = Object.keys(LEVEL_META) as CEFRLevel[];

const DRILL_TITLES: Record<DrillKind, { title: string; icon: ReactElement; hint: string }> = {
  vocabArena: { title: 'Arena de Vocabulario', icon: <Swords size={30} />, hint: 'Primero lo vencido del repaso, luego palabras nuevas. Responde con teclas 1-4.' },
  flashCards: { title: 'Flash Cards', icon: <Layers size={30} />, hint: 'Voltea con Espacio. J = la sabía · K = fallé. El audio suena solo.' },
  listening: { title: 'Listening', icon: <Ear size={30} />, hint: 'Escucha sin leer y decide. Puedes repetir el audio con R.' },
  speakingLab: { title: 'Speaking Lab', icon: <Mic size={30} />, hint: 'Escucha el modelo, luego habla. El sistema mide qué % de la frase se te entendió.' },
  pronunciation: { title: 'Pares Mínimos', icon: <SpellCheck size={30} />, hint: 'Los sonidos que el español no tiene: primero el oído, después la boca.' },
  blitz: { title: 'Blitz', icon: <Timer size={30} />, hint: 'Aciertos máximos antes de que el tiempo muera. El combo multiplica.' },
};

function Chip({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className="te-seg px-3 py-2 text-sm" data-active={active ? 'true' : undefined} onClick={onClick}>
      {label}
    </button>
  );
}

function ThemeLevelPicker({
  themes,
  levels,
  onToggleTheme,
  onToggleLevel,
}: {
  themes: WordTheme[];
  levels: CEFRLevel[];
  onToggleTheme: (theme: WordTheme) => void;
  onToggleLevel: (level: CEFRLevel) => void;
}) {
  const pool = useMemo(() => filterPool(WORDS, themes, levels), [themes, levels]);
  const stats = useMemo(() => getPoolStats(pool), [pool]);
  return (
    <>
      <div className="mt-5">
        <SectionLabel>Temas</SectionLabel>
        <div className="mt-2 flex flex-wrap gap-2">
          {ALL_THEMES.map((theme) => (
            <Chip key={theme} active={themes.includes(theme)} label={THEME_META[theme].short} onClick={() => onToggleTheme(theme)} />
          ))}
        </div>
      </div>
      <div className="mt-4">
        <SectionLabel>Nivel</SectionLabel>
        <div className="mt-2 flex flex-wrap gap-2">
          {ALL_LEVELS.map((level) => (
            <Chip key={level} active={levels.includes(level)} label={LEVEL_META[level].title} onClick={() => onToggleLevel(level)} />
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs" style={{ color: 'var(--te-fg-muted)' }}>
        {stats.total} palabras en juego · {stats.dueNow} vencidas de repaso · {stats.fresh} nuevas
      </p>
    </>
  );
}

const toggleItem = <T,>(list: T[], item: T): T[] => {
  const next = list.includes(item) ? list.filter((existing) => existing !== item) : [...list, item];
  return next.length ? next : list; // nunca dejar la selección vacía
};

export default function SetupScreen({
  drill,
  vocabArena,
  flashCards,
  listening,
  speakingLab,
  pronunciation,
  blitz,
  onChangeVocabArena,
  onChangeFlashCards,
  onChangeListening,
  onChangeSpeakingLab,
  onChangePronunciation,
  onChangeBlitz,
  onStart,
  onBack,
}: {
  drill: DrillKind;
  vocabArena: VocabArenaConfig;
  flashCards: FlashCardsConfig;
  listening: ListeningConfig;
  speakingLab: SpeakingLabConfig;
  pronunciation: PronunciationConfig;
  blitz: BlitzConfig;
  onChangeVocabArena: (config: VocabArenaConfig) => void;
  onChangeFlashCards: (config: FlashCardsConfig) => void;
  onChangeListening: (config: ListeningConfig) => void;
  onChangeSpeakingLab: (config: SpeakingLabConfig) => void;
  onChangePronunciation: (config: PronunciationConfig) => void;
  onChangeBlitz: (config: BlitzConfig) => void;
  onStart: () => void;
  onBack: () => void;
}) {
  const meta = DRILL_TITLES[drill];
  const asrOk = isAsrAvailable();

  return (
    <div className="te-screen mx-auto w-full max-w-2xl px-5 pb-16 pt-8 sm:px-8" data-drill={drill}>
      <button type="button" className="te-btn-ghost inline-flex items-center gap-2 px-3 py-2 text-sm" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> Volver
      </button>

      <div className="mt-6 flex items-center gap-4">
        <div className="te-game-hero">{meta.icon}</div>
        <div>
          <h1 className="te-display text-2xl font-bold">{meta.title}</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--te-fg-muted)' }}>{meta.hint}</p>
        </div>
      </div>

      <div className="te-card mt-6 p-6">
        {drill === 'vocabArena' && (
          <>
            <ThemeLevelPicker
              themes={vocabArena.themes}
              levels={vocabArena.levels}
              onToggleTheme={(theme) => onChangeVocabArena({ ...vocabArena, themes: toggleItem(vocabArena.themes, theme) })}
              onToggleLevel={(level) => onChangeVocabArena({ ...vocabArena, levels: toggleItem(vocabArena.levels, level) })}
            />
            <div className="mt-5">
              <SectionLabel>Dirección</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                <Chip active={vocabArena.direction === 'enToEs'} label="EN → ES" onClick={() => onChangeVocabArena({ ...vocabArena, direction: 'enToEs' })} />
                <Chip active={vocabArena.direction === 'esToEn'} label="ES → EN (producción)" onClick={() => onChangeVocabArena({ ...vocabArena, direction: 'esToEn' })} />
                <Chip active={vocabArena.direction === 'mixed'} label="Mixto" onClick={() => onChangeVocabArena({ ...vocabArena, direction: 'mixed' })} />
              </div>
            </div>
            <div className="mt-5">
              <SectionLabel>Palabras por sesión</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {[10, 15, 25, 40].map((amount) => (
                  <Chip key={amount} active={vocabArena.amount === amount} label={`${amount}`} onClick={() => onChangeVocabArena({ ...vocabArena, amount })} />
                ))}
              </div>
            </div>
            <div className="mt-5">
              <SectionLabel>Audio</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                <Chip active={vocabArena.audio} label="Pronunciar cada palabra" onClick={() => onChangeVocabArena({ ...vocabArena, audio: true })} />
                <Chip active={!vocabArena.audio} label="Silencio" onClick={() => onChangeVocabArena({ ...vocabArena, audio: false })} />
              </div>
            </div>
          </>
        )}

        {drill === 'flashCards' && (
          <>
            <ThemeLevelPicker
              themes={flashCards.themes}
              levels={flashCards.levels}
              onToggleTheme={(theme) => onChangeFlashCards({ ...flashCards, themes: toggleItem(flashCards.themes, theme) })}
              onToggleLevel={(level) => onChangeFlashCards({ ...flashCards, levels: toggleItem(flashCards.levels, level) })}
            />
            <div className="mt-5">
              <SectionLabel>Cartas por sesión</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {[10, 15, 25, 40].map((amount) => (
                  <Chip key={amount} active={flashCards.amount === amount} label={`${amount}`} onClick={() => onChangeFlashCards({ ...flashCards, amount })} />
                ))}
              </div>
            </div>
          </>
        )}

        {drill === 'listening' && (
          <>
            <ThemeLevelPicker
              themes={listening.themes}
              levels={listening.levels}
              onToggleTheme={(theme) => onChangeListening({ ...listening, themes: toggleItem(listening.themes, theme) })}
              onToggleLevel={(level) => onChangeListening({ ...listening, levels: toggleItem(listening.levels, level) })}
            />
            <div className="mt-5">
              <SectionLabel>Fuente</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                <Chip active={listening.source === 'word'} label="Palabras" onClick={() => onChangeListening({ ...listening, source: 'word' })} />
                <Chip active={listening.source === 'sentence'} label="Frases con hueco" onClick={() => onChangeListening({ ...listening, source: 'sentence' })} />
                <Chip active={listening.source === 'mixed'} label="Mixto" onClick={() => onChangeListening({ ...listening, source: 'mixed' })} />
              </div>
            </div>
            <div className="mt-5">
              <SectionLabel>Ejercicios</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {[8, 12, 20].map((amount) => (
                  <Chip key={amount} active={listening.amount === amount} label={`${amount}`} onClick={() => onChangeListening({ ...listening, amount })} />
                ))}
              </div>
            </div>
          </>
        )}

        {drill === 'speakingLab' && (
          <>
            {!asrOk && (
              <p className="mb-4 rounded-lg border px-4 py-3 text-sm" style={{ borderColor: 'var(--te-mid)', color: 'var(--te-mid)' }}>
                Sin reconocimiento de voz en este navegador: entrenarás en modo eco (escucha, repite y autoevalúa). Para el score automático usa Chrome o Edge.
              </p>
            )}
            <SectionLabel>Nivel de las frases</SectionLabel>
            <div className="mt-2 flex flex-wrap gap-2">
              <Chip active={speakingLab.level === 'A1'} label="A1 · cortas" onClick={() => onChangeSpeakingLab({ ...speakingLab, level: 'A1' })} />
              <Chip active={speakingLab.level === 'A2'} label="A2" onClick={() => onChangeSpeakingLab({ ...speakingLab, level: 'A2' })} />
              <Chip active={speakingLab.level === 'B1'} label="B1 · trabajo" onClick={() => onChangeSpeakingLab({ ...speakingLab, level: 'B1' })} />
              <Chip active={speakingLab.level === 'mixed'} label="Progresivo" onClick={() => onChangeSpeakingLab({ ...speakingLab, level: 'mixed' })} />
            </div>
            <div className="mt-5">
              <SectionLabel>Frases por sesión</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {[5, 8, 12].map((amount) => (
                  <Chip key={amount} active={speakingLab.amount === amount} label={`${amount}`} onClick={() => onChangeSpeakingLab({ ...speakingLab, amount })} />
                ))}
              </div>
            </div>
            <div className="mt-5">
              <SectionLabel>Velocidad del modelo</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                <Chip active={speakingLab.rate === 0.75} label="0.75× lenta" onClick={() => onChangeSpeakingLab({ ...speakingLab, rate: 0.75 })} />
                <Chip active={speakingLab.rate === 0.9} label="0.9× natural" onClick={() => onChangeSpeakingLab({ ...speakingLab, rate: 0.9 })} />
                <Chip active={speakingLab.rate === 1} label="1× nativa" onClick={() => onChangeSpeakingLab({ ...speakingLab, rate: 1 })} />
              </div>
            </div>
            <div className="mt-5">
              <SectionLabel>Meta de inteligibilidad</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {[60, 70, 85].map((score) => (
                  <Chip key={score} active={speakingLab.passScore === score} label={`${score}%`} onClick={() => onChangeSpeakingLab({ ...speakingLab, passScore: score })} />
                ))}
              </div>
            </div>
          </>
        )}

        {drill === 'pronunciation' && (
          <>
            {!asrOk && (
              <p className="mb-4 rounded-lg border px-4 py-3 text-sm" style={{ borderColor: 'var(--te-mid)', color: 'var(--te-mid)' }}>
                Sin micrófono en este navegador: solo rondas de oído (que también entrenan la producción, según la evidencia HVPT).
              </p>
            )}
            <SectionLabel>Modo</SectionLabel>
            <div className="mt-2 flex flex-wrap gap-2">
              <Chip active={pronunciation.mode === 'ear'} label="Oído (¿cuál oíste?)" onClick={() => onChangePronunciation({ ...pronunciation, mode: 'ear' })} />
              <Chip active={pronunciation.mode === 'say'} label="Boca (dilo tú)" onClick={() => onChangePronunciation({ ...pronunciation, mode: 'say' })} />
              <Chip active={pronunciation.mode === 'mixed'} label="Oído → Boca" onClick={() => onChangePronunciation({ ...pronunciation, mode: 'mixed' })} />
            </div>
            <div className="mt-5">
              <SectionLabel>Rondas</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {[8, 10, 16].map((rounds) => (
                  <Chip key={rounds} active={pronunciation.rounds === rounds} label={`${rounds}`} onClick={() => onChangePronunciation({ ...pronunciation, rounds })} />
                ))}
              </div>
            </div>
          </>
        )}

        {drill === 'blitz' && (
          <>
            <ThemeLevelPicker
              themes={blitz.themes}
              levels={blitz.levels}
              onToggleTheme={(theme) => onChangeBlitz({ ...blitz, themes: toggleItem(blitz.themes, theme) })}
              onToggleLevel={(level) => onChangeBlitz({ ...blitz, levels: toggleItem(blitz.levels, level) })}
            />
            <div className="mt-5">
              <SectionLabel>Duración</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {[60, 120, 180].map((seconds) => (
                  <Chip key={seconds} active={blitz.durationSec === seconds} label={`${seconds}s`} onClick={() => onChangeBlitz({ ...blitz, durationSec: seconds })} />
                ))}
              </div>
            </div>
            <div className="mt-5">
              <SectionLabel>Dirección</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                <Chip active={blitz.direction === 'enToEs'} label="EN → ES" onClick={() => onChangeBlitz({ ...blitz, direction: 'enToEs' })} />
                <Chip active={blitz.direction === 'esToEn'} label="ES → EN" onClick={() => onChangeBlitz({ ...blitz, direction: 'esToEn' })} />
                <Chip active={blitz.direction === 'mixed'} label="Mixto" onClick={() => onChangeBlitz({ ...blitz, direction: 'mixed' })} />
              </div>
            </div>
          </>
        )}
      </div>

      <button type="button" className="te-btn-cta mt-6 w-full px-6 py-4 text-base" onClick={onStart}>
        ENTRENAR
      </button>
    </div>
  );
}
