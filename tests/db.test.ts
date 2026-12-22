import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { generateCard } from '../shared/bingo.js';
import { SqliteRoomStore } from '../server/db.js';

describe('server/db SqliteRoomStore', () => {
  let store: SqliteRoomStore;

  afterEach(() => {
    store?.close();
  });

  it('creates rooms, persists drawn numbers in order, and updates patterns', () => {
    store = new SqliteRoomStore(':memory:');
    const created = store.createRoom('BRIN26', '1234', 'line');
    expect(created.code).toBe('BRIN26');
    expect(created.drawnNumbers).toEqual([]);
    expect(created.round).toBe(1);

    store.appendDrawnNumber('BRIN26', 7);
    store.appendDrawnNumber('BRIN26', 42);
    store.updateRoomPattern('BRIN26', 'full_house');

    const loaded = store.getRoom('BRIN26');
    expect(loaded).not.toBeNull();
    expect(loaded?.drawnNumbers).toEqual([7, 42]);
    expect(loaded?.status).toBe('playing');
    expect(loaded?.winPattern).toBe('full_house');
  });

  it('keeps the exact same card when a player reconnects with an existing token', () => {
    store = new SqliteRoomStore(':memory:');
    store.createRoom('BRIN26', '1234', 'line');

    const firstCard = generateCard();
    const secondCard = generateCard();
    const p1 = store.upsertPlayer('BRIN26', 'tok-abc', 'Ana', firstCard);
    const p1Reconnect = store.upsertPlayer('BRIN26', 'tok-abc', 'Ana Silva', secondCard);

    expect(p1Reconnect.id).toBe(p1.id);
    expect(p1Reconnect.card).toEqual(firstCard);
    expect(p1Reconnect.name).toBe('Ana Silva');
    expect(store.listPlayers('BRIN26')).toHaveLength(1);
  });

  it('deduplicates winners per round and clears state atomically on resetRound', () => {
    store = new SqliteRoomStore(':memory:');
    store.createRoom('BRIN26', '1234', 'line');
    const cardA = generateCard();
    const player = store.upsertPlayer('BRIN26', 'tok-1', 'Carlos', cardA);
    store.appendDrawnNumber('BRIN26', 10);

    const record = {
      playerId: player.id,
      playerName: player.name,
      pattern: 'line' as const,
      winningCells: [
        [0, 0],
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
      ] as [number, number][],
      claimedAt: new Date().toISOString(),
    };

    expect(store.addWinner('BRIN26', record)).toBe(true);
    expect(store.addWinner('BRIN26', record)).toBe(false);
    expect(store.listWinners('BRIN26')).toHaveLength(1);

    const regenerated = generateCard();
    const reset = store.resetRound('BRIN26', () => regenerated);
    expect(reset?.drawnNumbers).toEqual([]);
    expect(reset?.round).toBe(2);
    expect(reset?.status).toBe('waiting');
    expect(store.listWinners('BRIN26')).toHaveLength(0);
    expect(store.listPlayers('BRIN26')[0].card).toEqual(regenerated);
  });

  it('opens a database created before eligible_round existed', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'bingo-')), 'old.db');
    const old = new DatabaseSync(path);
    old.exec(`CREATE TABLE players (id TEXT PRIMARY KEY, token TEXT NOT NULL, room_code TEXT NOT NULL,
      name TEXT NOT NULL, card_json TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(room_code, token))`);
    old.close();
    store = new SqliteRoomStore(path);
    store.createRoom('BRIN26', '1234', 'line');
    expect(store.upsertPlayer('BRIN26', 't', 'Ana', generateCard()).eligibleRound).toBe(1);
  });
});
