import { useCallback, useEffect, useMemo, useState } from 'react';
import './trainer.css';
import type {
  BlitzConfig,
  DrillKind,
  FlashCardsConfig,
  ListeningConfig,
  PronunciationConfig,
  SpeakingLabConfig,
  TrainingSession,
  VocabArenaConfig,
} from './types';
import { addXp, getRankForElo, loadDailyGoal, loadDayStreak, registerSessionRecords } from './lib/gameSystem';
import type { RankDef, SessionRecordResult } from './lib/gameSystem';
import { isSoundEnabled, playRankUp, playSessionComplete, setSoundEnabled } from './lib/soundEngine';
import { loadSessions, saveSession, readJson, writeJson } from './lib/storage';
import type { ConversationRecord } from './conversation/types';
import { getScenario, SCENARIOS } from './conversation/scenarios';
import ConversationHomeScreen from './components/screens/ConversationHomeScreen';
import ScenarioSelectScreen from './components/screens/ScenarioSelectScreen';
import ConversationSessionScreen from './components/screens/ConversationSessionScreen';
import ConversationSummaryScreen from './components/screens/ConversationSummaryScreen';
import HomeScreen from './components/screens/HomeScreen';
import SetupScreen from './components/screens/SetupScreen';
import VocabArenaScreen from './components/screens/VocabArenaScreen';
import FlashCardsScreen from './components/screens/FlashCardsScreen';
import ListeningScreen from './components/screens/ListeningScreen';
import SpeakingLabScreen from './components/screens/SpeakingLabScreen';
import PronunciationScreen from './components/screens/PronunciationScreen';
import BlitzScreen from './components/screens/BlitzScreen';
import ResultsScreen from './components/screens/ResultsScreen';

type Screen =
  | 'home'          // home conversacional (primera vista)
  | 'scenarios'     // elegir situación
  | 'conversation'  // sesión con el tutor
  | 'convSummary'   // resumen + guardado de progreso
  | 'drills'        // entrenamiento dirigido (hub de los 6 drills)
  | 'setup'
  | 'arena'
  | 'results';

type AppTheme = 'dark' | 'light';

const THEME_KEY = 'trainerenglish-v1:theme';
const CONFIGS_KEY = 'trainerenglish-v1:configs';

export interface GameOutcome {
  xpEarned: number;
  bestCombo: number;
  records: SessionRecordResult;
  rankBefore: RankDef;
  rankAfter: RankDef;
}

const defaultVocabArena: VocabArenaConfig = {
  themes: ['daily-home', 'verbs-core', 'functional'],
  levels: ['A1', 'A2'],
  direction: 'mixed',
  amount: 15,
  audio: true,
};

const defaultFlashCards: FlashCardsConfig = {
  themes: ['daily-home', 'verbs-core'],
  levels: ['A1', 'A2'],
  amount: 15,
};

const defaultListening: ListeningConfig = {
  themes: ['daily-home', 'food', 'travel', 'people'],
  levels: ['A1', 'A2'],
  amount: 12,
  source: 'mixed',
};

const defaultSpeakingLab: SpeakingLabConfig = {
  level: 'mixed',
  amount: 8,
  rate: 0.9,
  passScore: 70,
};

const defaultPronunciation: PronunciationConfig = {
  rounds: 10,
  mode: 'mixed',
};

const defaultBlitz: BlitzConfig = {
  themes: ['daily-home', 'food', 'work', 'travel', 'people', 'verbs-core', 'adjectives', 'functional'],
  levels: ['A1', 'A2'],
  durationSec: 60,
  direction: 'mixed',
};

const readTheme = (): AppTheme => {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
};

interface StoredConfigs {
  vocabArena?: VocabArenaConfig;
  flashCards?: FlashCardsConfig;
  listening?: ListeningConfig;
  speakingLab?: SpeakingLabConfig;
  pronunciation?: PronunciationConfig;
  blitz?: BlitzConfig;
}

export default function App() {
  const stored = useMemo(() => readJson<StoredConfigs>(CONFIGS_KEY, {}), []);
  const [screen, setScreenRaw] = useState<Screen>('home');
  const [theme, setTheme] = useState<AppTheme>(readTheme);
  const [drill, setDrill] = useState<DrillKind>('vocabArena');
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [outcome, setOutcome] = useState<GameOutcome | null>(null);
  const [soundOn, setSoundOn] = useState(isSoundEnabled);
  // key estable por partida: solo cambia al INICIAR una partida nueva
  const [runId, setRunId] = useState(0);

  // conversación
  const [convScenarioId, setConvScenarioId] = useState<string>(SCENARIOS[0].id);
  const [convRecord, setConvRecord] = useState<ConversationRecord | null>(null);
  const [convRunId, setConvRunId] = useState(0);

  /**
   * View Transitions como progressive enhancement SOLO en los cambios de vista
   * con continuidad narrativa (conversación ↔ feedback ↔ progreso). Con
   * reduced-motion o sin soporte, la navegación es un cambio directo.
   */
  const setScreen = useCallback((next: Screen) => {
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const doc = document as Document & { startViewTransition?: (callback: () => void) => void };
    if (!reduced && typeof doc.startViewTransition === 'function') {
      doc.startViewTransition(() => setScreenRaw(next));
    } else {
      setScreenRaw(next);
    }
  }, []);

  const startRun = useCallback(() => {
    setRunId((value) => value + 1);
    setScreen('arena');
  }, [setScreen]);

  const startConversation = useCallback((scenarioId: string) => {
    setConvScenarioId(scenarioId);
    setConvRunId((value) => value + 1);
    setScreen('conversation');
  }, [setScreen]);

  const [vocabArena, setVocabArena] = useState<VocabArenaConfig>({ ...defaultVocabArena, ...stored.vocabArena });
  const [flashCards, setFlashCards] = useState<FlashCardsConfig>({ ...defaultFlashCards, ...stored.flashCards });
  const [listening, setListening] = useState<ListeningConfig>({ ...defaultListening, ...stored.listening });
  const [speakingLab, setSpeakingLab] = useState<SpeakingLabConfig>({ ...defaultSpeakingLab, ...stored.speakingLab });
  const [pronunciation, setPronunciation] = useState<PronunciationConfig>({ ...defaultPronunciation, ...stored.pronunciation });
  const [blitz, setBlitz] = useState<BlitzConfig>({ ...defaultBlitz, ...stored.blitz });

  useEffect(() => {
    setSessions(loadSessions());
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, theme);
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.background = theme === 'light' ? '#f5f5f6' : '#0e1121';
    } catch {
      // localStorage puede fallar en contextos restringidos.
    }
  }, [theme]);

  useEffect(() => {
    writeJson(CONFIGS_KEY, { vocabArena, flashCards, listening, speakingLab, pronunciation, blitz });
  }, [blitz, flashCards, listening, pronunciation, speakingLab, vocabArena]);

  const daily = useMemo(() => loadDailyGoal(), [screen]);
  const dayStreak = useMemo(() => loadDayStreak(), [screen]);

  const completeSession = useCallback((session: TrainingSession, runStats: { xpEarned: number; bestCombo: number }) => {
    const previousElo = sessions[0]?.metrics.generalElo ?? 1000;
    const rankBefore = getRankForElo(previousElo);
    const newElo = session.metrics.generalElo ?? previousElo;
    const rankAfter = getRankForElo(newElo);

    const records = registerSessionRecords({
      drill: session.kind,
      bestComboSession: runStats.bestCombo,
      accuracy: session.metrics.accuracy,
      generalElo: newElo,
      pronAvg: session.metrics.pronAvg,
    });
    if (runStats.xpEarned > 0) addXp(runStats.xpEarned);

    session.metrics.xpEarned = runStats.xpEarned;
    session.metrics.bestCombo = runStats.bestCombo;
    setSessions(saveSession(session));
    setOutcome({ xpEarned: runStats.xpEarned, bestCombo: runStats.bestCombo, records, rankBefore, rankAfter });
    if (rankAfter.index > rankBefore.index) playRankUp();
    else playSessionComplete();
    setScreen('results');
  }, [sessions, setScreen]);

  const finishConversation = useCallback((record: ConversationRecord) => {
    setConvRecord(record);
    playSessionComplete();
    setScreen('convSummary');
  }, [setScreen]);

  const latestSession = sessions[0];
  const convScenario = getScenario(convScenarioId) ?? SCENARIOS[0];

  return (
    <main className="te-app" data-theme={theme} data-surface={screen === 'arena' || screen === 'conversation' ? 'focus' : undefined}>
      {screen === 'home' && (
        <ConversationHomeScreen
          theme={theme}
          soundOn={soundOn}
          onStartConversation={startConversation}
          onPickScenario={() => setScreen('scenarios')}
          onOpenDrills={() => setScreen('drills')}
          onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
          onToggleSound={() => {
            setSoundOn((current) => {
              setSoundEnabled(!current);
              return !current;
            });
          }}
        />
      )}

      {screen === 'scenarios' && (
        <ScenarioSelectScreen onStart={startConversation} onBack={() => setScreen('home')} />
      )}

      {screen === 'conversation' && (
        <ConversationSessionScreen
          key={`conv-${convRunId}`}
          scenario={convScenario}
          onFinish={finishConversation}
          onExit={() => setScreen('home')}
        />
      )}

      {screen === 'convSummary' && convRecord && (
        <ConversationSummaryScreen
          record={convRecord}
          onAnother={() => setScreen('scenarios')}
          onRepeat={() => startConversation(convRecord.scenarioId)}
          onHome={() => setScreen('home')}
        />
      )}

      {screen === 'drills' && (
        <HomeScreen
          sessions={sessions}
          daily={daily}
          dayStreak={dayStreak}
          theme={theme}
          soundOn={soundOn}
          onSelectDrill={(nextDrill) => { setDrill(nextDrill); setScreen('setup'); }}
          onBack={() => setScreen('home')}
          onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
          onToggleSound={() => {
            setSoundOn((current) => {
              setSoundEnabled(!current);
              return !current;
            });
          }}
        />
      )}

      {screen === 'setup' && (
        <SetupScreen
          drill={drill}
          vocabArena={vocabArena}
          flashCards={flashCards}
          listening={listening}
          speakingLab={speakingLab}
          pronunciation={pronunciation}
          blitz={blitz}
          onChangeVocabArena={setVocabArena}
          onChangeFlashCards={setFlashCards}
          onChangeListening={setListening}
          onChangeSpeakingLab={setSpeakingLab}
          onChangePronunciation={setPronunciation}
          onChangeBlitz={setBlitz}
          onStart={startRun}
          onBack={() => setScreen('drills')}
        />
      )}

      {screen === 'arena' && drill === 'vocabArena' && (
        <VocabArenaScreen key={`arena-${runId}`} config={vocabArena} sessions={sessions} onComplete={completeSession} onExit={() => setScreen('setup')} />
      )}
      {screen === 'arena' && drill === 'flashCards' && (
        <FlashCardsScreen key={`cards-${runId}`} config={flashCards} sessions={sessions} onComplete={completeSession} onExit={() => setScreen('drills')} />
      )}
      {screen === 'arena' && drill === 'listening' && (
        <ListeningScreen key={`listen-${runId}`} config={listening} sessions={sessions} onComplete={completeSession} onExit={() => setScreen('setup')} />
      )}
      {screen === 'arena' && drill === 'speakingLab' && (
        <SpeakingLabScreen key={`speak-${runId}`} config={speakingLab} sessions={sessions} onComplete={completeSession} onExit={() => setScreen('setup')} />
      )}
      {screen === 'arena' && drill === 'pronunciation' && (
        <PronunciationScreen key={`pron-${runId}`} config={pronunciation} sessions={sessions} onComplete={completeSession} onExit={() => setScreen('setup')} />
      )}
      {screen === 'arena' && drill === 'blitz' && (
        <BlitzScreen key={`blitz-${runId}`} config={blitz} sessions={sessions} onComplete={completeSession} onExit={() => setScreen('setup')} />
      )}

      {screen === 'results' && latestSession && outcome && (
        <ResultsScreen
          session={latestSession}
          outcome={outcome}
          onRepeat={startRun}
          onConfigure={() => setScreen('setup')}
          onHome={() => setScreen('drills')}
        />
      )}
    </main>
  );
}
