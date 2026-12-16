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
  const accent = ballInfo ? getLetterColor(ballInfo.letter) : '#2E6BFF';

  if (!webglReady) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-[#0A0B0E] ${className}`}
      >
        <div className="flex flex-col items-center gap-3 p-6 text-center">
          <div
            className="flex h-28 w-28 flex-col items-center justify-center rounded-full border-4 bg-[#F4F5F7] text-[#0A0B0E] shadow-[0_14px_32px_rgba(0,0,0,0.45)]"
            style={{ borderColor: accent }}
          >
            {ballInfo ? (
              <>
                <span className="text-base font-bold leading-none">{ballInfo.letter}</span>
                <span className="font-mono text-4xl font-semibold leading-none tabular-nums">
                  {String(ballInfo.number).padStart(2, '0')}
                </span>
              </>
            ) : (
              <span className="text-xs font-semibold text-[#666E80]">Brintell</span>
            )}
          </div>
          <p className="text-sm text-[#9BA3B4]">
            {ballInfo ? `Bola sorteada ${ballInfo.label}` : 'Aguardando primeiro sorteio'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{
        WebkitMaskImage:
          'radial-gradient(ellipse 82% 84% at 50% 50%, #000 66%, transparent 100%)',
        maskImage:
          'radial-gradient(ellipse 82% 84% at 50% 50%, #000 66%, transparent 100%)',
      }}
      className={`relative overflow-hidden ${className}`}
      aria-label={
        ballInfo
          ? `Palco 3D exibindo bola sorteada ${ballInfo.label}`
          : 'Palco 3D do globo Brintell aguardando sorteio'
      }
    />
  );
}
