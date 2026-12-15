import type { BallInfo, BingoCard, BingoLetter, WinPattern } from './protocol.js';

export const BINGO_LETTERS: readonly BingoLetter[] = ['B', 'I', 'N', 'G', 'O'] as const;

export const COLUMN_RANGES: readonly [number, number][] = [
  [1, 15],
  [16, 30],
  [31, 45],
  [46, 60],
  [61, 75],
] as const;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function formatBall(num: number): BallInfo {
  if (!Number.isInteger(num) || num < 1 || num > 75) {
    throw new RangeError(`Invalid bingo ball number: ${num}`);
  }
  const colIndex = Math.floor((num - 1) / 15);
  const letter = BINGO_LETTERS[colIndex];
  return {
    letter,
    number: num,
    label: `${letter}-${String(num).padStart(2, '0')}`,
  };
}

export function generateCard(randomFn: () => number = Math.random): BingoCard {
  const columns: number[][] = COLUMN_RANGES.map(([min, max]) => {
    const pool: number[] = [];
    for (let n = min; n <= max; n++) pool.push(n);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(randomFn() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 5);
  });

  const card: BingoCard = Array.from({ length: 5 }, (_, row) =>
    Array.from({ length: 5 }, (_, col) => columns[col][row]),
  );
  card[2][2] = 0; // FREE center (Brintell Core)
  return card;
}

export function generateRoomCode(randomFn: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(randomFn() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

function getPatternCandidates(pattern: WinPattern): [number, number][][] {
  if (pattern === 'four_corners') {
    return [
      [
        [0, 0],
        [0, 4],
        [4, 0],
        [4, 4],
      ],
    ];
  }

  if (pattern === 'full_house') {
    const all: [number, number][] = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        all.push([r, c]);
      }
    }
    return [all];
  }

  // 'line': 5 rows + 5 columns + 2 diagonals
  const candidates: [number, number][][] = [];
  for (let r = 0; r < 5; r++) {
    candidates.push([
      [r, 0],
      [r, 1],
      [r, 2],
      [r, 3],
      [r, 4],
    ]);
  }
  for (let c = 0; c < 5; c++) {
    candidates.push([
      [0, c],
      [1, c],
      [2, c],
      [3, c],
      [4, c],
    ]);
  }
  candidates.push([
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
  ]);
  candidates.push([
    [0, 4],
    [1, 3],
    [2, 2],
    [3, 1],
    [4, 0],
  ]);
  return candidates;
}

export function checkWin(
  card: BingoCard,
  drawnNumbers: Iterable<number>,
  pattern: WinPattern,
): { won: boolean; winningCells: [number, number][] } {
  const drawn = drawnNumbers instanceof Set ? drawnNumbers : new Set(drawnNumbers);
  for (const cells of getPatternCandidates(pattern)) {
    const complete = cells.every(([r, c]) => {
      const value = card[r][c];
      return value === 0 || drawn.has(value);
    });
    if (complete) {
      return { won: true, winningCells: cells };
    }
  }
  return { won: false, winningCells: [] };
}

export function countMissingToWin(
  card: BingoCard,
  drawnNumbers: Iterable<number>,
  pattern: WinPattern,
): number {
  const drawn = drawnNumbers instanceof Set ? drawnNumbers : new Set(drawnNumbers);
  let best = Number.POSITIVE_INFINITY;
  for (const cells of getPatternCandidates(pattern)) {
    let missing = 0;
    for (const [r, c] of cells) {
      const value = card[r][c];
      if (value !== 0 && !drawn.has(value)) {
        missing++;
      }
    }
    if (missing < best) best = missing;
  }
  return best;
}
