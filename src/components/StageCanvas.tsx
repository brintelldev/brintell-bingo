import { useEffect, useRef, useState } from 'react';
import { formatBall } from '../../shared/bingo.js';
import { getLetterColor } from '../engine3d/ballTexture.js';
import { BingoStage3D } from '../engine3d/BingoStage3D.js';

interface StageCanvasProps {
  currentBall: number | null;
  drawPulseKey: number;
  celebrationKey: number;
  compact?: boolean;
  className?: string;
}

export function StageCanvas({
  currentBall,
  drawPulseKey,
  celebrationKey,
  compact = false,
  className = '',
}: StageCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<BingoStage3D | null>(null);
  const [webglReady, setWebglReady] = useState<boolean>(() =>
    BingoStage3D.isWebGLAvailable(),
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !webglReady) return;

    try {
      const stage = new BingoStage3D(el, { compact });
      stageRef.current = stage;
      stage.setCurrentBall(currentBall);
      return () => {
        stage.dispose();
        stageRef.current = null;
      };
    } catch {
      setWebglReady(false);
    }
  }, [compact, webglReady]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (currentBall === null) {
      stage.setCurrentBall(null);
    } else if (drawPulseKey > 0) {
      stage.triggerDraw(currentBall);
    } else {
      stage.setCurrentBall(currentBall);
    }
  }, [currentBall, drawPulseKey]);

  useEffect(() => {
    if (celebrationKey > 0) {
      stageRef.current?.triggerCelebration();
    }
  }, [celebrationKey]);

  const ballInfo = currentBall ? formatBall(currentBall) : null;
  const accent = ballInfo ? getLetterColor(ballInfo.letter) : '#00D4FF';

  if (!webglReady) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden rounded-3xl border border-cyan-400/20 bg-[#0B1224]/80 ${className}`}
      >
        <div className="flex flex-col items-center gap-3 p-6 text-center">
          <div
            className="flex h-28 w-28 flex-col items-center justify-center rounded-full border-4 shadow-[0_0_40px_rgba(0,212,255,0.35)]"
            style={{ borderColor: accent, background: '#F8FAFC', color: '#020617' }}
          >
            {ballInfo ? (
              <>
                <span className="font-display text-lg font-bold leading-none">
                  {ballInfo.letter}
                </span>
                <span className="font-mono text-4xl font-bold leading-none">
                  {String(ballInfo.number).padStart(2, '0')}
                </span>
              </>
            ) : (
              <span className="font-display text-xs font-semibold uppercase tracking-widest text-slate-600">
                Brintell
              </span>
            )}
          </div>
          <p className="text-xs uppercase tracking-[0.22em] text-cyan-300/80">
            {ballInfo ? `Bola sorteada: ${ballInfo.label}` : 'Aguardando primeiro sorteio'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${className}`}
      aria-label={
        ballInfo
          ? `Palco 3D exibindo bola sorteada ${ballInfo.label}`
          : 'Palco 3D do globo holográfico Brintell aguardando sorteio'
      }
    />
  );
}
