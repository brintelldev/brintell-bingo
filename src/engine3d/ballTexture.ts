import * as THREE from 'three';
import { formatBall } from '../../shared/bingo.js';
import type { BingoLetter } from '../../shared/protocol.js';

const LETTER_COLORS: Record<BingoLetter, string> = {
  B: '#00D4FF', // Brintell Data Cyan
  I: '#3B82F6', // Electric Blue
  N: '#8B5CF6', // AI Violet
  G: '#10B981', // Signal Emerald
  O: '#F59E0B', // Victory Amber
};

const LETTER_DARK: Record<BingoLetter, string> = {
  B: '#03354D',
  I: '#0F2557',
  N: '#2A145A',
  G: '#063B2C',
  O: '#4B2805',
};

export function getLetterColor(letter: BingoLetter): string {
  return LETTER_COLORS[letter];
}

export function createBallCanvasTexture(ballNumber: number): THREE.CanvasTexture {
  const { letter, number } = formatBall(ballNumber);
  const accent = LETTER_COLORS[letter];
  const deep = LETTER_DARK[letter];

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Metallic dark-to-accent base gradient
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, '#0B1224');
  bg.addColorStop(0.28, deep);
  bg.addColorStop(0.5, accent);
  bg.addColorStop(0.72, deep);
  bg.addColorStop(1, '#060913');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal tech scanlines / rings
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 118);
  ctx.lineTo(canvas.width, 118);
  ctx.moveTo(0, 394);
  ctx.lineTo(canvas.width, 394);
  ctx.stroke();

  // Draw two crisp medallions (front and back of sphere)
  const centers = [canvas.width * 0.25, canvas.width * 0.75];
  for (const cx of centers) {
    const cy = canvas.height * 0.5;

    // Outer neon halo
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 134, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(6, 9, 19, 0.88)';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    // Inner bright face
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();

    // Accent ring inside face
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Letter
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 48px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, cx, cy - 52);

    // Number
    ctx.fillStyle = '#020617';
    ctx.font = '700 94px "JetBrains Mono", monospace';
    ctx.fillText(String(number).padStart(2, '0'), cx, cy + 26);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
