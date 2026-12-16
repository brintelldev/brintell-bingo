import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import type { WinPattern, WinnerRecord } from '../../shared/protocol.js';
import { AwardIcon } from './Icons.js';

interface WinnerOverlayProps {
  winner: WinnerRecord | null;
  isHost: boolean;
  onDismiss: () => void;
  onResetRound?: () => void;
}

const PATTERN_LABELS: Record<WinPattern, string> = {
  line: 'Linha, coluna ou diagonal',
  four_corners: 'Quatro cantos',
  full_house: 'Cartela cheia',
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
      { scale: 0.9, y: 18, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.45, ease: 'power3.out', clearProps: 'transform' },
    );
  }, [winner]);

  if (!winner) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div
        ref={cardRef}
        className="studio-panel w-full max-w-md rounded-2xl border-[#E5A93B]/45 p-7 text-center"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#E5A93B]/40 bg-[#E5A93B]/14 text-[#E5A93B]">
          <AwardIcon className="h-6 w-6" />
        </div>

        <h2
          id="winner-heading"
          className="text-3xl font-semibold tracking-[-0.03em] text-[#F4F5F7]"
        >
          Bingo validado
        </h2>

        <p className="mt-2.5 text-lg text-[#D1D6E0]">
          Parabéns, <strong className="font-semibold text-[#F3C969]">{winner.playerName}</strong>!
        </p>

        <p className="mt-1 text-sm text-[#9BA3B4]">
          Padrão completado: {PATTERN_LABELS[winner.pattern]}
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          {isHost && onResetRound && (
            <button
              type="button"
              onClick={onResetRound}
              className="studio-btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              Iniciar nova rodada
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-xl border border-white/14 bg-[#1A1D26] px-5 py-2.5 text-sm font-medium text-[#D1D6E0] hover:border-white/25 hover:text-[#F4F5F7]"
          >
            Continuar na tela
          </button>
        </div>
      </div>
    </div>
  );
}
