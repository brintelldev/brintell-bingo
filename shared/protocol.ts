export type BingoLetter = 'B' | 'I' | 'N' | 'G' | 'O';

export type WinPattern = 'line' | 'four_corners' | 'full_house';

/** 5x5 grid indexed as card[row][col]; center cell card[2][2] is always 0 (FREE). */
export type BingoCard = number[][];

export interface BallInfo {
  letter: BingoLetter;
  number: number;
  label: string;
}

export interface PlayerSummary {
  id: string;
  name: string;
  connected: boolean;
  missingToWin: number;
  /** false = cartela criada com a rodada em andamento; só vale na próxima. */
  eligible: boolean;
}

export interface WinnerRecord {
  playerId: string;
  playerName: string;
  pattern: WinPattern;
  winningCells: [number, number][];
  claimedAt: string;
}

export interface RoomSnapshot {
  code: string;
  status: 'waiting' | 'playing' | 'finished';
  winPattern: WinPattern;
  drawnNumbers: number[];
  currentBall: number | null;
  players: PlayerSummary[];
  winners: WinnerRecord[];
  round: number;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface CreateRoomResponse {
  room: RoomSnapshot;
  hostPin: string;
}

export interface JoinRoomResponse {
  room: RoomSnapshot;
  playerId: string;
  playerToken: string;
  playerName: string;
  card: BingoCard;
}

export interface BallDrawnPayload {
  room: RoomSnapshot;
  ball: number;
}

export interface WinnerBroadcastPayload {
  room: RoomSnapshot;
  winner: WinnerRecord;
}

export const PIN_LOCKED_ERROR = 'Muitas tentativas de PIN. Aguarde um minuto.';
