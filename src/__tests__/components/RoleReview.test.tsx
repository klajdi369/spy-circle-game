import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RoleReviewModal } from '../../components/game/RoleReview';
import type { Player } from '../../types/game';

const players: Player[] = [
  { id: 0, name: 'Alice', isSpy: false },
  { id: 1, name: 'Bob', isSpy: true },
];

function renderModal(overrides: Partial<React.ComponentProps<typeof RoleReviewModal>> = {}) {
  return render(
    <RoleReviewModal
      open
      players={players}
      secretWord="Dog"
      category="Animals"
      showCategoryToSpies={false}
      onClose={vi.fn()}
      {...overrides}
    />,
  );
}

/** Opens and closes the modal without unmounting it, like DiscussionTimer does. */
function ReopenHarness() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Reopen
      </button>
      <RoleReviewModal
        open={open}
        players={players}
        secretWord="Dog"
        category="Animals"
        showCategoryToSpies={false}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

describe('RoleReviewModal', () => {
  it('lists every player without revealing any roles', () => {
    renderModal();

    const dialog = screen.getByRole('dialog', { name: "Who's Checking?" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Alice' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bob' })).toBeInTheDocument();
    expect(screen.queryByText('Dog')).not.toBeInTheDocument();
    expect(screen.queryByText('You are a spy')).not.toBeInTheDocument();
  });

  it('shows the secret word to a regular player', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole('button', { name: 'Alice' }));

    expect(screen.getByText("Alice's Card")).toBeInTheDocument();
    expect(screen.getByText('Your Secret Word')).toBeInTheDocument();
    expect(screen.getByText('Dog')).toBeInTheDocument();
    expect(screen.getByText('Animals')).toBeInTheDocument();
  });

  it('shows the spy message instead of the word to a spy', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole('button', { name: 'Bob' }));

    expect(screen.getByText('You are a spy')).toBeInTheDocument();
    expect(screen.queryByText('Dog')).not.toBeInTheDocument();
    expect(screen.queryByText(/Category:/)).not.toBeInTheDocument();
  });

  it('shows the category to a spy when the setting is enabled', async () => {
    const user = userEvent.setup();
    renderModal({ showCategoryToSpies: true });

    await user.click(screen.getByRole('button', { name: 'Bob' }));

    expect(screen.getByText('Category: Animals')).toBeInTheDocument();
    expect(screen.queryByText('Dog')).not.toBeInTheDocument();
  });

  it('shows the other spies to a spy when spies know each other', async () => {
    const user = userEvent.setup();
    const multiSpyPlayers: Player[] = [
      { id: 0, name: 'Alice', isSpy: false },
      { id: 1, name: 'Bob', isSpy: true },
      { id: 2, name: 'Carol', isSpy: true },
    ];
    renderModal({ players: multiSpyPlayers, spiesKnowEachOther: true });

    await user.click(screen.getByRole('button', { name: 'Bob' }));

    expect(screen.getByText('Your fellow spy')).toBeInTheDocument();
    expect(screen.getByText('Carol')).toBeInTheDocument();
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();
  });

  it('lists all other spies for a spy when there are more than two', async () => {
    const user = userEvent.setup();
    const multiSpyPlayers: Player[] = [
      { id: 0, name: 'Alice', isSpy: true },
      { id: 1, name: 'Bob', isSpy: true },
      { id: 2, name: 'Carol', isSpy: true },
      { id: 3, name: 'Dave', isSpy: false },
    ];
    renderModal({ players: multiSpyPlayers, spiesKnowEachOther: true });

    await user.click(screen.getByRole('button', { name: 'Alice' }));

    expect(screen.getByText('Your fellow spies')).toBeInTheDocument();
    expect(screen.getByText('Bob, Carol')).toBeInTheDocument();
  });

  it('hides the other spies when the setting is disabled', async () => {
    const user = userEvent.setup();
    const multiSpyPlayers: Player[] = [
      { id: 0, name: 'Alice', isSpy: false },
      { id: 1, name: 'Bob', isSpy: true },
      { id: 2, name: 'Carol', isSpy: true },
    ];
    renderModal({ players: multiSpyPlayers });

    await user.click(screen.getByRole('button', { name: 'Bob' }));

    expect(screen.queryByText(/fellow spy/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Carol')).not.toBeInTheDocument();
  });

  it('returns to the player list when the card is hidden', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole('button', { name: 'Alice' }));
    await user.click(screen.getByRole('button', { name: 'Hide Card' }));

    expect(screen.getByText("Who's Checking?")).toBeInTheDocument();
    expect(screen.queryByText('Dog')).not.toBeInTheDocument();
  });

  it('marks a player as seen once their card has been opened', async () => {
    const user = userEvent.setup();
    renderModal();

    expect(screen.queryByText('Seen')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Alice' }));
    await user.click(screen.getByRole('button', { name: 'Hide Card' }));

    const aliceRow = screen.getByRole('button', { name: /Alice/ });
    const bobRow = screen.getByRole('button', { name: /Bob/ });
    expect(within(aliceRow).getByText('Seen')).toBeInTheDocument();
    expect(within(bobRow).queryByText('Seen')).not.toBeInTheDocument();
  });

  it('forgets the selected player after closing and reopening', async () => {
    const user = userEvent.setup();
    render(<ReopenHarness />);

    await user.click(screen.getByRole('button', { name: 'Alice' }));
    expect(screen.getByText('Dog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(screen.getByText("Who's Checking?")).toBeInTheDocument();
    expect(screen.queryByText('Dog')).not.toBeInTheDocument();
  });

  it('keeps the seen indicator after closing and reopening', async () => {
    const user = userEvent.setup();
    render(<ReopenHarness />);

    await user.click(screen.getByRole('button', { name: 'Alice' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Reopen' }));

    expect(
      within(screen.getByRole('button', { name: /Alice/ })).getByText('Seen'),
    ).toBeInTheDocument();
  });
});
