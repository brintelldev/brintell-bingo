import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { BINGO_LETTERS, checkWin, countMissingToWin, formatBall } from '../../shared/bingo.js';
import type { BingoCard, RoomSnapshot, WinPattern } from '../../shared/protocol.js';
import { soundEngine } from '../engine3d/audio.js';
import { getLetterColor } from '../engine3d/ballTexture.js';
import { StageCanvas } from './StageCanvas.js';

interface PlayerViewProps {
  room: RoomSnapshot;
  playerName: string;
  card: BingoCard;
  markedNumbers: number[];
  drawPulseKey: number;
  celebrationKey: number;
  error: string | null;
  onToggleMark: (num: number) => 'marked' | 'unmarked' | 'not-drawn';
  onClaimBingo: () => Promise<{ ok: boolean; error?: string }>;
  onLeave: () => void;
}

const PATTERN_LABELS: Record<WinPattern, string> = {
  line: 'Linha, Coluna ou Diagonal',
  four_corners: 'Quatro Cantos',
  full_house: 'Cartela Cheia',
};

export function PlayerView({
  room,
  playerName,
  card,
  markedNumbers,
  drawPulseKey,
  celebrationKey,
  error,
  onToggleMark,
  onClaimBingo,
  onLeave,
}: PlayerViewProps) {
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [highlightDrawn, setHighlightDrawn] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const prevMissingRef = useRef<number>(99);

  const drawnSet = useMemo(() => new Set(room.drawnNumbers), [room.drawnNumbers]);
  const markedSet = useMemo(() => new Set(markedNumbers), [markedNumbers]);
  const currentBallInfo = room.currentBall ? formatBall(room.currentBall) : null;
  const recentBalls = useMemo(
    () => room.drawnNumbers.slice(-5).reverse(),
    [room.drawnNumbers],
  );

  const winState = useMemo(
    () => checkWin(card, drawnSet, room.winPattern),
    [card, drawnSet, room.winPattern],
  );
  const missingToWin = useMemo(
    () => countMissingToWin(card, drawnSet, room.winPattern),
    [card, drawnSet, room.winPattern],
  );
  const winningCellKeys = useMemo(
    () => new Set(winState.winningCells.map(([r, c]) => `${r}-${c}`)),
    [winState.winningCells],
  );

  // Audio cue when player drops to 1 missing number!
  useEffect(() => {
    if (missingToWin === 1 && prevMissingRef.current > 1) {
      soundEngine.playAlmost();
    }
    prevMissingRef.current = missingToWin;
  }, [missingToWin]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 2200);
  };

  const handleCellClick = (num: number, el: HTMLButtonElement | null) => {
    if (num === 0) return;
    const outcome = onToggleMark(num);
    if (outcome === 'not-drawn') {
      if (el) {
        gsap.fromTo(
          el,
          { x: -5 },
          { x: 0, duration: 0.32, ease: 'elastic.out(1, 0.25)' },
        );
      }
      showToast(`Bola ${formatBall(num).label} ainda não foi sorteada.`);
      return;
    }

    soundEngine.playMark();
    if (el) {
      gsap.fromTo(
        el,
        { scale: 0.86, rotateY: outcome === 'marked' ? -22 : 0 },
        { scale: 1, rotateY: 0, duration: 0.35, ease: 'back.out(2.2)' },
      );
    }
  };

  const handleClaim = async () => {
    setClaiming(true);
    const res = await onClaimBingo();
    setClaiming(false);
    if (!res.ok && res.error) {
      showToast(res.error);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-3.5 px-3 py-4 sm:px-5">
      {/* Compact Header */}
      <header className="brintell-glass flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold tracking-wider text-white">
              BRINTELL
            </span>
            <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300">
              {room.code}
            </span>
          </div>
          <p className="truncate text-xs text-slate-400">
            {playerName} • Rodada #{room.round}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMute}
            className="rounded-xl border border-white/15 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-200"
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white"
          >
            Sair
          </button>
        </div>
      </header>

      {/* Mini 3D Stage + Recent Balls */}
      <section className="brintell-glass grid grid-cols-12 items-center gap-3 rounded-3xl p-3 sm:p-4">
        <div className="col-span-5 h-32 sm:h-36">
          <StageCanvas
            currentBall={room.currentBall}
            drawPulseKey={drawPulseKey}
            celebrationKey={celebrationKey}
            compact
            className="h-full w-full rounded-2xl"
          />
        </div>

        <div className="col-span-7 flex flex-col justify-between gap-2.5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-400">
              Última Bola Sorteada
            </p>
            {currentBallInfo ? (
              <div className="mt-0.5 flex items-baseline gap-2">
                <span
                  className="font-display text-3xl font-bold sm:text-4xl"
                  style={{ color: getLetterColor(currentBallInfo.letter) }}
                >
                  {currentBallInfo.label}
                </span>
                <span className="font-mono text-xs text-slate-400">
                  ({room.drawnNumbers.length}/75)
                </span>
              </div>
            ) : (
              <p className="mt-1 text-sm text-slate-300">Aguardando o apresentador...</p>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {recentBalls.map((num, idx) => {
              const info = formatBall(num);
              return (
                <span
                  key={num}
                  className={`rounded-lg px-2 py-0.5 font-mono text-[11px] font-bold ${
                    idx === 0
                      ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/60'
                      : 'bg-slate-900/80 text-slate-400'
                  }`}
                >
                  {info.label}
                </span>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400">
            Objetivo: <strong className="text-slate-200">{PATTERN_LABELS[room.winPattern]}</strong>
          </p>
        </div>
      </section>

      {/* Tension Banner */}
      {missingToWin === 1 && (
        <div className="animate-pulse rounded-2xl border border-amber-400/60 bg-amber-500/20 px-4 py-2.5 text-center font-display text-sm font-bold text-amber-200">
          🔥 FALTA APENAS 1 NÚMERO PARA VOCÊ FAZER BINGO!
        </div>
      )}

      {(toast || error) && (
        <div className="rounded-xl border border-cyan-400/35 bg-slate-900/90 px-4 py-2 text-center text-xs font-medium text-cyan-100">
          {toast || error}
        </div>
      )}

      {/* 5x5 Interactive Bingo Card */}
      <section className="brintell-glass rounded-3xl p-3.5 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-display text-xs font-bold uppercase tracking-widest text-slate-300">
            Sua Cartela Oficial
          </span>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={highlightDrawn}
              onChange={(e) => setHighlightDrawn(e.target.checked)}
              className="accent-cyan-400"
            />
            Destacar sorteados
          </label>
        </div>

        {/* B-I-N-G-O Header */}
        <div className="mb-2 grid grid-cols-5 gap-1.5 sm:gap-2">
          {BINGO_LETTERS.map((letter) => (
            <div
              key={letter}
              className="flex h-9 items-center justify-center rounded-xl font-display text-base font-bold text-slate-950"
              style={{ background: getLetterColor(letter) }}
            >
              {letter}
            </div>
          ))}
        </div>

        {/* 5x5 Numbers */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {card.map((row, rIdx) =>
            row.map((num, cIdx) => {
              const isFree = num === 0;
              const isDrawn = isFree || drawnSet.has(num);
              const isMarked = isFree || markedSet.has(num);
              const isWinningCell = winState.won && winningCellKeys.has(`${rIdx}-${cIdx}`);

              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  type="button"
                  onClick={(e) => handleCellClick(num, e.currentTarget)}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-2xl border font-mono text-lg font-bold transition sm:text-xl ${
                    isFree
                      ? 'border-cyan-400/50 bg-gradient-to-br from-cyan-500/30 via-blue-600/30 to-violet-600/30 text-cyan-100'
                      : isWinningCell
                        ? 'border-amber-300 bg-amber-500/30 text-amber-100 shadow-[0_0_24px_rgba(245,158,11,0.5)]'
                        : isMarked
                          ? 'border-cyan-300 bg-cyan-500/30 text-white shadow-[0_0_18px_rgba(0,212,255,0.38)]'
                          : isDrawn && highlightDrawn
                            ? 'border-cyan-400/60 bg-cyan-500/12 text-cyan-100 ring-1 ring-cyan-400/30'
                            : 'border-white/10 bg-slate-950/70 text-slate-200 hover:border-white/25'
                  }`}
                >
                  {isFree ? (
                    <>
                      <span className="font-display text-[10px] font-bold uppercase tracking-widest text-cyan-200">
                        Brintell
                      </span>
                      <span className="font-mono text-[10px] text-cyan-300/80">FREE</span>
                    </>
                  ) : (
                    <>
                      <span>{String(num).padStart(2, '0')}</span>
                      {isMarked && (
                        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_8px_#00d4ff]" />
                      )}
                    </>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </section>

      {/* Claim BINGO Button */}
      <button
        type="button"
        disabled={claiming}
        onClick={() => void handleClaim()}
        className={`w-full rounded-2xl py-4 font-display text-lg font-bold tracking-wider transition ${
          winState.won
            ? 'brintell-btn-bingo text-slate-950'
            : 'border border-white/15 bg-slate-900/75 text-slate-400 hover:border-white/30 hover:text-slate-200'
        }`}
      >
        {claiming
          ? 'Validando cartela no servidor...'
          : winState.won
            ? '🏆 GRITAR BINGO AGORA!'
            : `BINGO! (Falta${missingToWin === 1 ? '' : 'm'} ${missingToWin})`}
      </button>
    </div>
  );
}
