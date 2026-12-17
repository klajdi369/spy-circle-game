import { useState, useMemo, useCallback } from 'react';
import { Eye, Users, Clock, ChevronRight, Bug } from 'lucide-react';
import { useGame } from '../hooks/useGame';
import { useWordLibrary } from '../hooks/useWordLibrary';
import { useSettings } from '../hooks/useSettings';
import { Button } from '../components/shared/Button';
import { Card } from '../components/shared/Card';
import { Modal } from '../components/shared/Modal';
import { Stepper } from '../components/shared/Stepper';
import { Toggle } from '../components/shared/Toggle';
import { validateSpyCount, clampSpyCount, hasUsableWords } from '../logic/validation';
import { generateDefaultNames, preserveNames } from '../logic/playerNames';
import { createRoundSetup, resolvePlayerNames } from '../logic/roundSetup';
import { previewSpyOdds } from '../logic/spySelection';
import { getWordBagStatus } from '../logic/wordSelection';
import { loadFairnessStatus } from '../storage/roundHistory';
import type { GameConfig } from '../types/game';
import styles from './PlayScreen.module.css';

const TIMER_OPTIONS = [
  { label: '1 min', value: 60 },
  { label: '2 min', value: 120 },
  { label: '3 min', value: 180 },
  { label: '5 min', value: 300 },
  { label: '7 min', value: 420 },
  { label: '10 min', value: 600 },
  { label: '15 min', value: 900 },
  { label: 'None', value: null as number | null },
];

function formatRemaining(ms: number): string {
  if (ms <= 0) return 'Expired';
  const totalMinutes = Math.ceil(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function PlayScreen() {
  const { state, startGame } = useGame();
  const { library } = useWordLibrary();
  const { settings, updateSetting } = useSettings();

  const [playerCount, setPlayerCount] = useState(state.config.playerCount);
  const [spyCount, setSpyCount] = useState(state.config.spyCount);
  const [timerDuration, setTimerDuration] = useState<number | null>(
    settings.lastTimerDuration ?? state.config.timerDuration,
  );
  const [usePlayerNames, setUsePlayerNames] = useState(state.config.usePlayerNames);
  const [namesModalOpen, setNamesModalOpen] = useState(false);
  const [playerNames, setPlayerNames] = useState<string[]>(() =>
    state.config.playerNames.length > 0
      ? preserveNames(state.config.playerNames, playerCount)
      : generateDefaultNames(playerCount),
  );
  const [error, setError] = useState<string | null>(null);
  const [debugOpen, setDebugOpen] = useState(false);

  const enabledCategories = useMemo(
    () => library.categories.filter((c) => c.enabled && c.words.length > 0),
    [library],
  );

  const spyValidation = useMemo(
    () => validateSpyCount(playerCount, spyCount),
    [playerCount, spyCount],
  );

  const canStart = useMemo(
    () => hasUsableWords(enabledCategories),
    [enabledCategories],
  );

  const debugNames = useMemo(
    () => resolvePlayerNames({ playerCount, usePlayerNames, playerNames }),
    [playerCount, usePlayerNames, playerNames],
  );

  const debugOdds = useMemo(
    () => (settings.debugFairness ? previewSpyOdds(debugNames, spyCount) : []),
    [settings.debugFairness, debugNames, spyCount],
  );

  const debugStatus = useMemo(
    () => (debugOpen ? loadFairnessStatus() : null),
    [debugOpen],
  );

  const debugWordBag = useMemo(
    () => (debugOpen ? getWordBagStatus(enabledCategories) : null),
    [debugOpen, enabledCategories],
  );

  // One-line summary of the current name setup, shown on the row that opens the editor.
  const namesSummary = useMemo(() => {
    if (!usePlayerNames) return 'Default names';
    const trimmed = playerNames.map((n) => n.trim()).filter(Boolean);
    if (trimmed.length === 0) return 'No custom names yet';
    const shown = trimmed.slice(0, 2).join(', ');
    const rest = trimmed.length - 2;
    return rest > 0 ? `${shown}, +${rest} more` : shown;
  }, [usePlayerNames, playerNames]);

  const handlePlayerCountChange = useCallback(
    (newCount: number) => {
      setPlayerCount(newCount);
      const corrected = clampSpyCount(newCount, spyCount);
      if (corrected !== spyCount) setSpyCount(corrected);
      setPlayerNames((prev) => preserveNames(prev, newCount));
    },
    [spyCount],
  );

  const handleSpyCountChange = useCallback(
    (newCount: number) => {
      const { corrected } = validateSpyCount(playerCount, newCount);
      setSpyCount(corrected);
    },
    [playerCount],
  );

  const handleTimerChange = useCallback((value: number | null) => {
    setTimerDuration(value);
    updateSetting('lastTimerDuration', value);
  }, [updateSetting]);

  const handleStartGame = useCallback(() => {
    setError(null);

    const round = createRoundSetup({
      categories: enabledCategories,
      playerCount,
      spyCount,
      usePlayerNames,
      playerNames,
      balance: settings.balanceRounds,
    });
    if (!round) {
      setError('No categories with words available. Enable at least one category with words in the Word Library.');
      return;
    }

    const config: GameConfig = {
      playerCount,
      spyCount,
      timerDuration,
      categoryId: round.category.id,
      usePlayerNames,
      playerNames: round.names,
    };

    startGame(config, round.word, round.category.name, round.players);
  }, [
    playerCount,
    spyCount,
    timerDuration,
    usePlayerNames,
    playerNames,
    enabledCategories,
    settings.balanceRounds,
    startGame,
  ]);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.logo}>
          <Eye size={32} />
        </div>
        <h1 className={styles.title}>Spy Circle</h1>
        <p className={styles.subtitle}>A game of secrets and deduction</p>
      </div>

      {error && (
        <div className={styles.errorBox} role="alert">
          <p>{error}</p>
        </div>
      )}

      <Card className={styles.cardArea}>
        <div className={styles.section}>
          <div className={styles.sectionTitle}>
            <Users size={14} style={{ display: 'inline', marginRight: 4 }} />
            Players
          </div>
          <div className={styles.row}>
            <Stepper
              label="Players"
              value={playerCount}
              min={3}
              max={20}
              onChange={handlePlayerCountChange}
            />
            <Stepper
              label="Spies"
              value={spyCount}
              min={1}
              max={Math.max(1, playerCount - 2)}
              onChange={handleSpyCountChange}
            />
          </div>
          {!spyValidation.valid && (
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-warning)', marginTop: 'var(--space-sm)' }}>
              {spyValidation.message}
            </p>
          )}
        </div>

        <div className={styles.section}>
          <div className={styles.sectionTitle}>
            <Clock size={14} style={{ display: 'inline', marginRight: 4 }} />
            Discussion Timer
          </div>
          <div className={styles.timerGroup}>
            {TIMER_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                className={`${styles.timerButton} ${timerDuration === opt.value ? styles.timerButtonActive : ''}`}
                onClick={() => handleTimerChange(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.section}>
          <button
            className={styles.namesRow}
            type="button"
            onClick={() => setNamesModalOpen(true)}
            aria-label={`Player names: ${namesSummary}`}
          >
            <span className={styles.namesRowText}>
              <span className={styles.namesRowLabel}>Player Names</span>
              <span className={styles.namesRowValue}>{namesSummary}</span>
            </span>
            <ChevronRight size={18} className={styles.namesRowChevron} />
          </button>
        </div>
      </Card>

      <div className={styles.startArea}>
        {!canStart && (
          <p className={styles.startWarning}>
            No usable words available. Go to the Word Library to add or enable categories.
          </p>
        )}
        <Button
          variant="primary"
          size="large"
          fullWidth
          onClick={handleStartGame}
          disabled={!canStart}
        >
          Start Game
        </Button>
        {settings.debugFairness && (
          <Button
            variant="ghost"
            size="small"
            fullWidth
            className={styles.debugButton}
            onClick={() => setDebugOpen(true)}
          >
            <Bug size={14} />
            Fairness Debug
          </Button>
        )}
      </div>

      <Modal
        open={namesModalOpen}
        onClose={() => setNamesModalOpen(false)}
        title="Player Names"
        actions={
          <Button variant="primary" fullWidth onClick={() => setNamesModalOpen(false)}>
            Done
          </Button>
        }
      >
        <Toggle
          label="Use custom names"
          checked={usePlayerNames}
          onChange={setUsePlayerNames}
        />
        {usePlayerNames ? (
          <div className={styles.nameFields}>
            {playerNames.map((name, i) => (
              <div key={i} className={styles.nameField}>
                <span className={styles.nameNumber}>{i + 1}</span>
                <input
                  className={styles.nameInput}
                  type="text"
                  value={name}
                  onChange={(e) => {
                    const next = [...playerNames];
                    next[i] = e.target.value;
                    setPlayerNames(next);
                  }}
                  placeholder={`Player ${i + 1}`}
                  aria-label={`Player ${i + 1} name`}
                  maxLength={30}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className={styles.namesHint}>
            Default names (Player 1, Player 2, &hellip;) will be used.
          </p>
        )}
      </Modal>

      <Modal
        open={debugOpen}
        onClose={() => setDebugOpen(false)}
        title="Fairness Debug"
        actions={
          <Button variant="primary" fullWidth onClick={() => setDebugOpen(false)}>
            Close
          </Button>
        }
      >
        <div className={styles.debugSection}>
          <div className={styles.debugLabel}>Spy fairness memory</div>
          {debugStatus ? (
            <>
              <div className={styles.debugValue}>
                {debugStatus.expired
                  ? 'Expired — spy odds start fresh next round.'
                  : `Expires in ${formatRemaining(debugStatus.expiresAt - Date.now())}`}
              </div>
              <div className={styles.debugMeta}>
                At {new Date(debugStatus.expiresAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {' · '}spy odds reset after 3 hours without play
              </div>
            </>
          ) : (
            <div className={styles.debugValue}>No spy fairness history stored yet.</div>
          )}
        </div>

        <div className={styles.debugSection}>
          <div className={styles.debugLabel}>
            {spyCount === 1 ? 'Next spy odds' : 'First-spy odds'}
          </div>
          <div className={styles.debugList}>
            {debugOdds.map((entry) => (
              <div key={entry.index} className={styles.debugRow}>
                <span className={styles.debugName}>{entry.name}</span>
                <span className={styles.debugPercent}>
                  {Math.round(entry.probability * 100)}%
                </span>
                <span className={styles.debugMeta}>
                  exp {entry.expectedSpyTurns.toFixed(1)} / got {entry.spyTurns}
                </span>
              </div>
            ))}
          </div>
          {spyCount > 1 && (
            <p className={styles.debugMeta}>
              First-pick odds; additional spies are drawn without replacement.
            </p>
          )}
        </div>

        <div className={styles.debugSection}>
          <div className={styles.debugLabel}>Word bag</div>
          <div className={styles.debugValue}>
            {debugWordBag
              ? `${debugWordBag.remaining} of ${debugWordBag.total} words left in this cycle`
              : '—'}
          </div>
          <p className={styles.debugMeta}>
            Word history is kept across restarts and long breaks.
          </p>
        </div>
      </Modal>
    </div>
  );
}
