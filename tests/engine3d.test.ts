import { describe, expect, it } from 'vitest';
import { getLetterColor } from '../src/engine3d/ballTexture.js';
import { SoundEngine } from '../src/engine3d/audio.js';
import { BingoStage3D } from '../src/engine3d/BingoStage3D.js';

describe('src/engine3d utilities & graceful fallbacks', () => {
  it('maps each B-I-N-G-O letter to a distinct Brintell neon palette color', () => {
    const colors = [
      getLetterColor('B'),
      getLetterColor('I'),
      getLetterColor('N'),
      getLetterColor('G'),
      getLetterColor('O'),
    ];
    expect(new Set(colors).size).toBe(5);
    for (const hex of colors) {
      expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('safely handles Web Audio calls and mute toggles in non-browser environments', () => {
    const sound = new SoundEngine();
    expect(sound.isMuted()).toBe(false);
    sound.setMuted(true);
    expect(sound.isMuted()).toBe(true);

    // Must never throw when AudioContext is unavailable
    expect(() => sound.playSpin()).not.toThrow();
    expect(() => sound.playReveal()).not.toThrow();
    expect(() => sound.playMark()).not.toThrow();
    expect(() => sound.playAlmost()).not.toThrow();
    expect(() => sound.playBingoFanfare()).not.toThrow();
  });

  it('reports WebGL unavailable cleanly without throwing in headless Node (Review Focus #5)', () => {
    expect(() => BingoStage3D.isWebGLAvailable()).not.toThrow();
    expect(BingoStage3D.isWebGLAvailable()).toBe(false);
  });
});
