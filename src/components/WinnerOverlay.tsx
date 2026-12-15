import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import type { WinPattern, WinnerRecord } from '../../shared/protocol.js';

interface WinnerOverlayProps {
  winner: WinnerRecord | null;
  isHost: boolean;
  onDismiss: () => void;
  onResetRound?: () => void;
}

const PATTERN_LABELS: Record<WinPattern, string> = {
  line: 'Linha / Coluna / Diagonal',
  four_corners: 'Quatro Cantos',
  full_house: 'Cartela Cheia',
};

export function WinnerOverlay({
  winner,
  isHost,
  onDismiss,
  onResetRound,
}: WinnerOverlayProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!winner || !cardRef.current) return;
    gsap.fromTo(
      cardRef.current,
      { scale: 0.72, y: 30, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.65, ease: 'back.out(1.7)' },
    );
  }, [winner]);

  if (!winner) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
      <div
        ref={cardRef}
        className="brintell-glass relative w-full max-w-lg overflow-hidden rounded-3xl border-amber-400/50 p-7 text-center shadow-[0_0_80px_rgba(245,158,11,0.3)]"
      >
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-3xl shadow-[0_0_30px_rgba(245,158,11,0.5)]">
          🏆
        </div>
        <p className="font-mono text-xs font-bold uppercase tracking-[0.28em] text-amber-300">
          Vitória Oficial Validada • Brintell
        </p>
        <h2 className="mt-2 font-display text-4xl font-bold text-white sm:text-5xl">
          BINGO!
        </h2>
        <p className="mt-3 text-lg text-slate-200">
          Parabéns, <strong className="text-cyan-300">{winner.playerName}</strong>!
        </p>
        <p className="mt-1 font-mono text-xs uppercase tracking-widest text-slate-400">
          Padrão completado: {PATTERN_LABELS[winner.pattern]}
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {isHost && onResetRound && (
            <button
              type="button"
              onClick={onResetRound}
              className="brintell-btn-primary rounded-xl px-5 py-3 font-display text-sm font-bold text-white"
            >
              Iniciar Nova Rodada
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-xl border border-white/20 bg-slate-900/90 px-5 py-3 font-display text-sm font-semibold text-slate-200 hover:bg-slate-800"
          >
            Continuar na Tela
          </button>
        </div>
      </div>
    </div>
  );
}
