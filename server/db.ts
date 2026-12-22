import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { BingoCard, WinPattern, WinnerRecord } from '../shared/protocol.js';

export interface StoredRoom {
  code: string;
  hostPin: string;
  status: 'waiting' | 'playing' | 'finished';
  winPattern: WinPattern;
  drawnNumbers: number[];
  round: number;
  createdAt: string;
}

export interface StoredPlayer {
  id: string;
  token: string;
  roomCode: string;
  name: string;
  card: BingoCard;
  eligibleRound: number;
  createdAt: string;
}

interface RoomRow {
  code: string;
  host_pin: string;
  status: 'waiting' | 'playing' | 'finished';
  win_pattern: WinPattern;
  drawn_numbers: string;
  round: number;
  created_at: string;
}

interface PlayerRow {
  id: string;
  token: string;
  room_code: string;
  name: string;
  card_json: string;
  eligible_round: number;
  created_at: string;
}

interface WinnerRow {
  player_id: string;
  player_name: string;
  pattern: WinPattern;
  winning_cells_json: string;
  claimed_at: string;
}

export class SqliteRoomStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        host_pin TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'waiting',
        win_pattern TEXT NOT NULL DEFAULT 'line',
        drawn_numbers TEXT NOT NULL DEFAULT '[]',
        round INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        token TEXT NOT NULL,
        room_code TEXT NOT NULL,
        name TEXT NOT NULL,
        card_json TEXT NOT NULL,
        eligible_round INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        UNIQUE(room_code, token),
        FOREIGN KEY (room_code) REFERENCES rooms(code) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS winners (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_code TEXT NOT NULL,
        round INTEGER NOT NULL,
        player_id TEXT NOT NULL,
        player_name TEXT NOT NULL,
        pattern TEXT NOT NULL,
        winning_cells_json TEXT NOT NULL,
        claimed_at TEXT NOT NULL,
        UNIQUE(room_code, round, player_id),
        FOREIGN KEY (room_code) REFERENCES rooms(code) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_players_room ON players(room_code);
      CREATE INDEX IF NOT EXISTS idx_winners_room_round ON winners(room_code, round);
    `);

    // Bancos criados antes da coluna existir
    const columns = this.db.prepare('PRAGMA table_info(players)').all() as { name: string }[];
    if (!columns.some((c) => c.name === 'eligible_round')) {
      this.db.exec('ALTER TABLE players ADD COLUMN eligible_round INTEGER NOT NULL DEFAULT 1');
    }
  }

  private mapRoom(row: RoomRow | undefined): StoredRoom | null {
    if (!row) return null;
    return {
      code: row.code,
      hostPin: row.host_pin,
      status: row.status,
      winPattern: row.win_pattern,
      drawnNumbers: JSON.parse(row.drawn_numbers) as number[],
      round: row.round,
      createdAt: row.created_at,
    };
  }

  private mapPlayer(row: PlayerRow | undefined): StoredPlayer | null {
    if (!row) return null;
    return {
      id: row.id,
      token: row.token,
      roomCode: row.room_code,
      name: row.name,
      card: JSON.parse(row.card_json) as BingoCard,
      eligibleRound: row.eligible_round,
      createdAt: row.created_at,
    };
  }

  createRoom(code: string, hostPin: string, winPattern: WinPattern): StoredRoom {
    const normalized = code.trim().toUpperCase();
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO rooms (code, host_pin, status, win_pattern, drawn_numbers, round, created_at)
         VALUES (?, ?, 'waiting', ?, '[]', 1, ?)`,
      )
      .run(normalized, hostPin, winPattern, createdAt);

    return {
      code: normalized,
      hostPin,
      status: 'waiting',
      winPattern,
      drawnNumbers: [],
      round: 1,
      createdAt,
    };
  }

  getRoom(code: string): StoredRoom | null {
    const normalized = code.trim().toUpperCase();
    const row = this.db
      .prepare('SELECT * FROM rooms WHERE code = ?')
      .get(normalized) as RoomRow | undefined;
    return this.mapRoom(row);
  }

  updateRoomPattern(code: string, winPattern: WinPattern): StoredRoom | null {
    const normalized = code.trim().toUpperCase();
    this.db
      .prepare('UPDATE rooms SET win_pattern = ? WHERE code = ?')
      .run(winPattern, normalized);
    return this.getRoom(normalized);
  }

  appendDrawnNumber(code: string, num: number): StoredRoom | null {
    const room = this.getRoom(code);
    if (!room) return null;
    if (room.drawnNumbers.includes(num)) return room;

    const updated = [...room.drawnNumbers, num];
    const nextStatus: StoredRoom['status'] = updated.length >= 75 ? 'finished' : 'playing';
    this.db
      .prepare('UPDATE rooms SET drawn_numbers = ?, status = ? WHERE code = ?')
      .run(JSON.stringify(updated), nextStatus, room.code);

    return {
      ...room,
      drawnNumbers: updated,
      status: nextStatus,
    };
  }

  upsertPlayer(
    roomCode: string,
    token: string,
    name: string,
    card: BingoCard,
  ): StoredPlayer {
    const normalized = roomCode.trim().toUpperCase();
    const existing = this.getPlayerByToken(normalized, token);
    if (existing) {
      if (existing.name !== name) {
        this.db.prepare('UPDATE players SET name = ? WHERE id = ?').run(name, existing.id);
      }
      return { ...existing, name };
    }

    // Cartela nova com bolas já sorteadas só vale na próxima rodada, senão dá para escolher cartela
    const room = this.getRoom(normalized);
    const eligibleRound = room ? room.round + (room.drawnNumbers.length > 0 ? 1 : 0) : 1;
    const id = randomUUID();
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO players (id, token, room_code, name, card_json, eligible_round, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, token, normalized, name, JSON.stringify(card), eligibleRound, createdAt);

    return {
      id,
      token,
      roomCode: normalized,
      name,
      card,
      eligibleRound,
      createdAt,
    };
  }

  getPlayerByToken(roomCode: string, token: string): StoredPlayer | null {
    const normalized = roomCode.trim().toUpperCase();
    const row = this.db
      .prepare('SELECT * FROM players WHERE room_code = ? AND token = ?')
      .get(normalized, token) as PlayerRow | undefined;
    return this.mapPlayer(row);
  }

  listPlayers(roomCode: string): StoredPlayer[] {
    const normalized = roomCode.trim().toUpperCase();
    const rows = this.db
      .prepare('SELECT * FROM players WHERE room_code = ? ORDER BY created_at ASC')
      .all(normalized) as unknown as PlayerRow[];
    return rows.map((row) => this.mapPlayer(row)!);
  }

  addWinner(roomCode: string, record: WinnerRecord): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;

    const result = this.db
      .prepare(
        `INSERT OR IGNORE INTO winners (room_code, round, player_id, player_name, pattern, winning_cells_json, claimed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        room.code,
        room.round,
        record.playerId,
        record.playerName,
        record.pattern,
        JSON.stringify(record.winningCells),
        record.claimedAt,
      );

    return Number(result.changes) > 0;
  }

  listWinners(roomCode: string): WinnerRecord[] {
    const room = this.getRoom(roomCode);
    if (!room) return [];

    const rows = this.db
      .prepare(
        `SELECT player_id, player_name, pattern, winning_cells_json, claimed_at
         FROM winners WHERE room_code = ? AND round = ? ORDER BY id ASC`,
      )
      .all(room.code, room.round) as unknown as WinnerRow[];

    return rows.map((row) => ({
      playerId: row.player_id,
      playerName: row.player_name,
      pattern: row.pattern,
      winningCells: JSON.parse(row.winning_cells_json) as [number, number][],
      claimedAt: row.claimed_at,
    }));
  }

  resetRound(
    code: string,
    regenerateCards?: (player: StoredPlayer) => BingoCard,
  ): StoredRoom | null {
    const room = this.getRoom(code);
    if (!room) return null;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const nextRound = room.round + 1;
      this.db
        .prepare("UPDATE rooms SET drawn_numbers = '[]', status = 'waiting', round = ? WHERE code = ?")
        .run(nextRound, room.code);

      if (regenerateCards) {
        const players = this.listPlayers(room.code);
        const updateCardStmt = this.db.prepare('UPDATE players SET card_json = ? WHERE id = ?');
        for (const player of players) {
          updateCardStmt.run(JSON.stringify(regenerateCards(player)), player.id);
        }
      }

      this.db.exec('COMMIT');
      return this.getRoom(room.code);
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  close(): void {
    this.db.close();
  }
}
