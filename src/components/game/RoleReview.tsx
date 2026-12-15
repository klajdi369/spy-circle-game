import { useState } from 'react';
import { Check, ChevronRight, Eye } from 'lucide-react';
import { Button } from '../shared/Button';
import { Modal } from '../shared/Modal';
import { RoleCardContent } from './RoleCard';
import type { Player } from '../../types/game';
import roleCardStyles from './RoleCard.module.css';
import styles from './RoleReview.module.css';

interface RoleReviewModalProps {
  open: boolean;
  players: Player[];
  secretWord: string;
  category: string;
  showCategoryToSpies: boolean;
  spiesKnowEachOther?: boolean;
  onClose: () => void;
}

/** Lets a specific player privately reopen their card during the discussion. */
export function RoleReviewModal({
  open,
  players,
  secretWord,
  category,
  showCategoryToSpies,
  spiesKnowEachOther = false,
  onClose,
}: RoleReviewModalProps) {
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const [seenPlayerIds, setSeenPlayerIds] = useState<ReadonlySet<number>>(
    () => new Set(),
  );

  const selectedPlayer =
    selectedPlayerId === null
      ? null
      : players.find((player) => player.id === selectedPlayerId) ?? null;

  const otherSpies =
    selectedPlayer?.isSpy && spiesKnowEachOther
      ? players
          .filter((player) => player.isSpy && player.id !== selectedPlayer.id)
          .map((player) => player.name)
      : [];

  const handleSelectPlayer = (playerId: number) => {
    setSeenPlayerIds((previous) => {
      if (previous.has(playerId)) return previous;
      const next = new Set(previous);
      next.add(playerId);
      return next;
    });
    setSelectedPlayerId(playerId);
  };

  const handleClose = () => {
    setSelectedPlayerId(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={selectedPlayer ? `${selectedPlayer.name}'s Card` : "Who's Checking?"}
      actions={
        selectedPlayer ? (
          <Button
            variant="primary"
            fullWidth
            onClick={() => setSelectedPlayerId(null)}
          >
            Hide Card
          </Button>
        ) : (
          <Button variant="secondary" fullWidth onClick={handleClose}>
            Done
          </Button>
        )
      }
    >
      {selectedPlayer ? (
        <div className={styles.revealArea}>
          <div
            className={`${roleCardStyles.card} ${roleCardStyles.cardRevealed} ${styles.peekCard}`}
          >
            <RoleCardContent
              player={selectedPlayer}
              secretWord={secretWord}
              category={category}
              showCategory={!selectedPlayer.isSpy || showCategoryToSpies}
              otherSpies={otherSpies}
            />
          </div>

          <p className={styles.privacyHint}>
            <Eye size={14} />
            Only you should look at the screen
          </p>
        </div>
      ) : (
        <>
          <p className={styles.intro}>
            Pass the device to the player checking their card. Only tap your own
            name — and look away while others check. The timer is paused while
            you look.
          </p>
          <div className={styles.playerList}>
            {players.map((player) => {
              const hasSeen = seenPlayerIds.has(player.id);
              return (
                <button
                  key={player.id}
                  type="button"
                  className={styles.playerButton}
                  onClick={() => handleSelectPlayer(player.id)}
                  aria-label={`${player.name}${hasSeen ? ' — seen' : ''}`}
                >
                  <span className={styles.playerName}>{player.name}</span>
                  {hasSeen ? (
                    <span className={styles.seenTag}>
                      <Check size={14} />
                      Seen
                    </span>
                  ) : (
                    <ChevronRight size={18} className={styles.chevron} />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
}
