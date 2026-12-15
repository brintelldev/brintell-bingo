import { describe, expect, it } from 'vitest';
import {
  checkWin,
  countMissingToWin,
  formatBall,
  generateCard,
  generateRoomCode,
} from '../shared/bingo.js';

describe('shared/bingo classic 1-75 rules', () => {
  it('formats balls with correct B-I-N-G-O letters and zero-padded labels', () => {
    expect(formatBall(1)).toEqual({ letter: 'B', number: 1, label: 'B-01' });
    expect(formatBall(15)).toEqual({ letter: 'B', number: 15, label: 'B-15' });
    expect(formatBall(16)).toEqual({ letter: 'I', number: 16, label: 'I-16' });
    expect(formatBall(31)).toEqual({ letter: 'N', number: 31, label: 'N-31' });
    expect(formatBall(46)).toEqual({ letter: 'G', number: 46, label: 'G-46' });
    expect(formatBall(75)).toEqual({ letter: 'O', number: 75, label: 'O-75' });
    expect(() => formatBall(0)).toThrow();
    expect(() => formatBall(76)).toThrow();
  });

  it('generates a valid 5x5 card with column ranges, FREE center, and unique numbers', () => {
    const card = generateCard();
    expect(card).toHaveLength(5);
    const seen = new Set<number>();
    const ranges: [number, number][] = [
      [1, 15],
      [16, 30],
      [31, 45],
      [46, 60],
      [61, 75],
    ];

    for (let r = 0; r < 5; r++) {
      expect(card[r]).toHaveLength(5);
      for (let c = 0; c < 5; c++) {
        const value = card[r][c];
        if (r === 2 && c === 2) {
          expect(value).toBe(0);
          continue;
        }
        const [min, max] = ranges[c];
        expect(value).toBeGreaterThanOrEqual(min);
        expect(value).toBeLessThanOrEqual(max);
        expect(seen.has(value)).toBe(false);
        seen.add(value);
      }
    }
    expect(seen.size).toBe(24);
  });

  it('generates clean uppercase room codes without ambiguous characters', () => {
    const code = generateRoomCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });

  it('detects line, column, diagonal, four_corners, and full_house wins accurately', () => {
    const card = [
      [1, 16, 31, 46, 61],
      [2, 17, 32, 47, 62],
      [3, 18, 0, 48, 63],
      [4, 19, 34, 49, 64],
      [5, 20, 35, 50, 65],
    ];

    // Row 2 uses FREE center cell
    const rowWin = checkWin(card, [3, 18, 48, 63], 'line');
    expect(rowWin.won).toBe(true);
    expect(rowWin.winningCells).toEqual([
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3],
      [2, 4],
    ]);

    // Column 1
    const colWin = checkWin(card, [16, 17, 18, 19, 20], 'line');
    expect(colWin.won).toBe(true);
    expect(colWin.winningCells).toHaveLength(5);

    // Main diagonal uses FREE center
    const diagWin = checkWin(card, [1, 17, 49, 65], 'line');
    expect(diagWin.won).toBe(true);

    // Incomplete line must fail
    expect(checkWin(card, [1, 16, 31, 46], 'line').won).toBe(false);

    // Four corners
    const cornersWin = checkWin(card, [1, 61, 5, 65], 'four_corners');
    expect(cornersWin.won).toBe(true);
    expect(cornersWin.winningCells).toEqual([
      [0, 0],
      [0, 4],
      [4, 0],
      [4, 4],
    ]);
    expect(checkWin(card, [1, 61, 5], 'four_corners').won).toBe(false);

    // Full house
    const all24 = card.flat().filter((n) => n !== 0);
    expect(checkWin(card, all24.slice(0, 23), 'full_house').won).toBe(false);
    expect(checkWin(card, all24, 'full_house').won).toBe(true);
  });

  it('computes minimum missing numbers to win for almost-there indicators', () => {
    const card = [
      [1, 16, 31, 46, 61],
      [2, 17, 32, 47, 62],
      [3, 18, 0, 48, 63],
      [4, 19, 34, 49, 64],
      [5, 20, 35, 50, 65],
    ];

    // Row 2 has FREE -> 4 remaining at start
    expect(countMissingToWin(card, [], 'line')).toBe(4);
    expect(countMissingToWin(card, [3, 18, 48], 'line')).toBe(1);
    expect(countMissingToWin(card, [3, 18, 48, 63], 'line')).toBe(0);

    expect(countMissingToWin(card, [1, 61, 5], 'four_corners')).toBe(1);
    const all24 = card.flat().filter((n) => n !== 0);
    expect(countMissingToWin(card, all24.slice(0, 22), 'full_house')).toBe(2);
  });
});
