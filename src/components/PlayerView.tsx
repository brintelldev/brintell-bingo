import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { BINGO_LETTERS, checkWin, countMissingToWin, formatBall } from '../../shared/bingo.js';
import type { BingoCard, RoomSnapshot, WinPattern } from '../../shared/protocol.js';
import { soundEngine } from '../engine3d/audio.js';
import { getLetterColor } from '../engine3d/ballTexture.js';
import {
  BrintellMark,
  CheckIcon,
  LogOutIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from './Icons.js';
import { StageCanvas } from './StageCanvas.js';

interface PlayerViewProps {
  room: RoomSnapshot;
  playerId: string;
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
  line: 'Linha, coluna ou diagonal',
  four_corners: 'Quatro cantos',
  full_house: 'Cartela cheia',
};

export function PlayerView({
  room,
  playerId,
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

  const waitingNextRound = room.players.find((p) => p.id === playerId)?.eligible === false;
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
    }, 2400);
  };

  const handleCellClick = (num: number, el: HTMLButtonElement | null) => {
    if (num === 0) return;
    const outcome = onToggleMark(num);
    if (outcome === 'not-drawn') {
      if (el) {
        gsap.fromTo(
          el,
          { x: -4 },
          { x: 0, duration: 0.3, ease: 'elastic.out(1, 0.25)', clearProps: 'transform' },
        );
      }
      showToast(`Bola ${formatBall(num).label} ainda não foi sorteada.`);
      return;
    }

    soundEngine.playMark();
    if (el) {
      gsap.fromTo(
        el,
        { scale: 0.9 },
        { scale: 1, duration: 0.28, ease: 'back.out(2)', clearProps: 'transform' },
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
    <div className="flex min-h-screen flex-col bg-[#0A0B0E]">
      {/* Compact Header */}
      <header className="border-b border-white/8 bg-[#0E1015]">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrintellMark className="h-6 w-6 shrink-0 text-[#F4F5F7]" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-[#F4F5F7]">
                  {playerName}
                </span>
                <span className="rounded bg-[#1A1D26] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#9BA3B4]">
                  {room.code}
                </span>
              </div>
              <p className="text-xs text-[#9BA3B4]">Rodada {room.round}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Ativar som' : 'Silenciar som'}
              className="rounded-lg border border-white/10 bg-[#1A1D26] p-2 text-[#D1D6E0]"
            >
              {muted ? (
                <VolumeOffIcon className="h-4 w-4 text-[#9BA3B4]" />
              ) : (
                <VolumeOnIcon className="h-4 w-4 text-[#F4F5F7]" />
              )}
            </button>
            <button
              type="button"
              onClick={onLeave}
              aria-label="Sair"
              className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-[#9BA3B4] hover:bg-white/6 hover:text-[#F4F5F7]"
            >
              <LogOutIcon className="h-4 w-4" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-4">
        {/* Seamless 3D Ball Status Strip */}
        <section className="grid grid-cols-12 items-center gap-3 border-b border-white/8 pb-4">
          <div className="col-span-5 h-32 sm:h-36">
            <StageCanvas
              currentBall={room.currentBall}
              drawPulseKey={drawPulseKey}
              celebrationKey={celebrationKey}
              compact
              className="h-full w-full"
            />
          </div>

          <div className="col-span-7 flex flex-col gap-2">
            <span className="text-xs text-[#9BA3B4]">Última bola sorteada</span>

            {currentBallInfo ? (
              <div className="flex items-baseline gap-2">
                <span
                  data-testid="player-current-ball"
                  className="font-mono text-3xl font-semibold tracking-tight tabular-nums"
                  style={{ color: getLetterColor(currentBallInfo.letter) }}
                >
                  {currentBallInfo.label}
                </span>
                <span className="font-mono text-xs text-[#9BA3B4] tabular-nums">
                  {room.drawnNumbers.length}/75
                </span>
              </div>
            ) : (
              <p className="text-sm font-medium text-[#D1D6E0]">
                Aguardando o apresentador sortear
              </p>
            )}

            <div className="flex flex-wrap gap-1.5">
              {recentBalls.map((num, idx) => {
                const info = formatBall(num);
                return (
                  <span
                    key={num}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                      idx === 0
                        ? 'bg-[#1F2433] text-[#F4F5F7] border border-white/20'
                        : 'bg-[#12141A] text-[#9BA3B4]'
                    }`}
                  >
                    {info.label}
                  </span>
                );
              })}
            </div>

            <p className="text-xs text-[#9BA3B4]">
              Regra: <span className="text-[#D1D6E0]">{PATTERN_LABELS[room.winPattern]}</span>
            </p>
          </div>
        </section>

        {/* Urgency or Feedback Notice */}
        {waitingNextRound && (
          <div className="rounded-xl border border-white/14 bg-[#1A1D26] px-4 py-2.5 text-center text-sm text-[#D1D6E0]">
            Você entrou com a rodada em andamento. Sua cartela vale a partir da próxima.
          </div>
        )}
        {missingToWin === 1 && !waitingNextRound && (
          <div className="rounded-xl border border-[#E5A93B]/50 bg-[#E5A93B]/12 px-4 py-2.5 text-center text-sm font-medium text-[#F3C969]">
            Falta apenas 1 número para completar sua cartela.
          </div>
        )}

        {(toast || error) && (
          <div
            role="status"
            className="rounded-xl border border-white/14 bg-[#1A1D26] px-4 py-2.5 text-center text-xs font-medium text-[#F4F5F7]"
          >
            {toast || error}
          </div>
        )}

        {/* Tactile 5x5 Bingo Card */}
        <section className="studio-panel rounded-2xl p-3.5 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F4F5F7]">Sua cartela</h2>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#9BA3B4]">
              <input
                type="checkbox"
                checked={highlightDrawn}
                onChange={(e) => setHighlightDrawn(e.target.checked)}
                className="accent-[#2E6BFF]"
              />
              <span>Destacar sorteados</span>
            </label>
          </div>

          <div className="mb-2 grid grid-cols-5 gap-1.5 sm:gap-2">
            {BINGO_LETTERS.map((letter) => (
              <div
                key={letter}
                className="flex h-8 items-center justify-center rounded-lg font-mono text-sm font-semibold text-[#0A0B0E]"
                style={{ backgroundColor: getLetterColor(letter) }}
              >
                {letter}
              </div>
            ))}
          </div>

          <div
            data-testid="player-card-grid"
            className="grid grid-cols-5 gap-1.5 sm:gap-2"
          >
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
                    className={`relative flex aspect-square flex-col items-center justify-center rounded-xl border font-mono text-lg font-semibold tabular-nums transition sm:text-xl ${
                      isFree
                        ? 'border-[#2E6BFF]/40 bg-[#1A2440] text-[#D7E4FF]'
                        : isWinningCell
                          ? 'border-[#E5A93B] bg-[#E5A93B]/20 text-[#F3C969]'
                          : isMarked
                            ? 'border-[#2E6BFF] bg-[#2E6BFF] text-white'
                            : isDrawn && highlightDrawn
                              ? 'border-white/30 bg-[#202636] text-[#F4F5F7]'
                              : 'border-white/8 bg-[#181B23] text-[#C8CFDC] hover:border-white/20'
                    }`}
                  >
                    {isFree ? (
                      <>
                        <span className="font-sans text-[10px] font-semibold tracking-tight text-[#F4F5F7]">
                          Brintell
                        </span>
                        <span className="font-mono text-[10px] text-[#9BB7FF]">FREE</span>
                      </>
                    ) : (
                      <>
                        <span>{String(num).padStart(2, '0')}</span>
                        {isMarked && (
                          <CheckIcon className="absolute right-1.5 top-1.5 h-3 w-3 text-white/90" />
                        )}
                      </>
                    )}
                  </button>
                );
              }),
            )}
          </div>
        </section>

        {/* Authoritative BINGO Action */}
        <button
          type="button"
          disabled={claiming}
          onClick={() => void handleClaim()}
          className={`w-full rounded-xl py-4 text-base font-semibold transition ${
            winState.won
              ? 'studio-btn-gold'
              : 'border border-white/12 bg-[#141720] text-[#9BA3B4] hover:border-white/25 hover:text-[#F4F5F7]'
          }`}
        >
          {claiming
            ? 'Validando cartela...'
            : winState.won
              ? 'Gritar Bingo agora'
              : `Gritar Bingo (falta${missingToWin === 1 ? '' : 'm'} ${missingToWin})`}
        </button>
      </main>
    </div>
  );
}
