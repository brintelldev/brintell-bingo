import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import QRCode from 'qrcode';
import { BINGO_LETTERS, COLUMN_RANGES, formatBall } from '../../shared/bingo.js';
import type { RoomSnapshot, WinPattern } from '../../shared/protocol.js';
import { soundEngine } from '../engine3d/audio.js';
import { getLetterColor } from '../engine3d/ballTexture.js';
import {
  BrintellMark,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  LogOutIcon,
  QrCodeIcon,
  RefreshIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from './Icons.js';
import { StageCanvas } from './StageCanvas.js';

interface HostViewProps {
  room: RoomSnapshot;
  hostPin: string;
  drawPulseKey: number;
  celebrationKey: number;
  overlayOpen: boolean;
  error: string | null;
  onDrawBall: () => Promise<boolean>;
  onSetPattern: (pattern: WinPattern) => Promise<boolean>;
  onResetRound: (regenerateCards: boolean) => Promise<boolean>;
  onLeave: () => void;
}

const PATTERN_LABELS: Record<WinPattern, string> = {
  line: 'Linha, coluna ou diagonal',
  four_corners: 'Quatro cantos',
  full_house: 'Cartela cheia',
};

export function HostView({
  room,
  hostPin,
  drawPulseKey,
  celebrationKey,
  overlayOpen,
  error,
  onDrawBall,
  onSetPattern,
  onResetRound,
  onLeave,
}: HostViewProps) {
  const [drawingCooldown, setDrawingCooldown] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const drawLockRef = useRef(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const boardRef = useRef<HTMLDivElement | null>(null);

  const joinUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.search = `?room=${room.code}`;
    url.hash = '';
    return url.toString();
  }, [room.code]);

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(joinUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#0A0B0E', light: '#F4F5F7' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [joinUrl]);

  const drawnSet = useMemo(() => new Set(room.drawnNumbers), [room.drawnNumbers]);
  const currentBallInfo = room.currentBall ? formatBall(room.currentBall) : null;
  const recentBalls = useMemo(
    () => room.drawnNumbers.slice(-6).reverse(),
    [room.drawnNumbers],
  );
  const onlinePlayers = useMemo(
    () => room.players.filter((p) => p.connected),
    [room.players],
  );
  const almostCount = useMemo(
    () => onlinePlayers.filter((p) => p.eligible && p.missingToWin === 1).length,
    [onlinePlayers],
  );

  // Subtle confirmation pop on the newly drawn board cell
  useEffect(() => {
    if (!room.currentBall || !boardRef.current) return;
    const cell = boardRef.current.querySelector(`[data-ball="${room.currentBall}"]`);
    if (cell) {
      gsap.fromTo(
        cell,
        { scale: 1.32 },
        { scale: 1, duration: 0.45, ease: 'back.out(2)', clearProps: 'transform' },
      );
    }
  }, [room.currentBall, drawPulseKey]);

  const handleDraw = useCallback(async () => {
    if (drawLockRef.current || room.drawnNumbers.length >= 75) return;
    drawLockRef.current = true;
    setDrawingCooldown(true);
    try {
      await onDrawBall();
    } finally {
      window.setTimeout(() => {
        drawLockRef.current = false;
        setDrawingCooldown(false);
      }, 950);
    }
  }, [onDrawBall, room.drawnNumbers.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showQrModal || overlayOpen || e.repeat) return;
      const tag = document.activeElement?.tagName;
      if (
        e.code === 'Space' &&
        tag !== 'INPUT' &&
        tag !== 'SELECT' &&
        tag !== 'TEXTAREA' &&
        tag !== 'BUTTON'
      ) {
        e.preventDefault();
        void handleDraw();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDraw, overlayOpen, showQrModal]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleReset = async () => {
    const confirmed = window.confirm(
      'Iniciar uma nova rodada? As bolas sorteadas serão zeradas e novas cartelas serão distribuídas.',
    );
    if (!confirmed) return;
    await onResetRound(true);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0A0B0E]">
      {/* Architectural Studio Control Bar */}
      <header className="border-b border-white/8 bg-[#0E1015]">
        <div className="mx-auto flex w-full max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <BrintellMark className="h-6 w-6 text-[#F4F5F7]" />
              <span className="text-sm font-semibold tracking-tight text-[#F4F5F7]">
                Brintell Bingo
              </span>
            </div>

            <span className="hidden h-4 w-px bg-white/12 sm:block" />

            <button
              type="button"
              onClick={handleCopyLink}
              title="Copiar link de convite da sala"
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#1A1D26] px-2.5 py-1 text-xs transition hover:border-white/25"
            >
              <span className="text-[#9BA3B4]">Sala</span>
              <span
                data-testid="room-code"
                className="font-mono text-sm font-semibold tracking-[0.16em] text-[#F4F5F7]"
              >
                {room.code}
              </span>
              {copied ? (
                <CheckIcon className="h-3.5 w-3.5 text-[#34D399]" />
              ) : (
                <CopyIcon className="h-3.5 w-3.5 text-[#9BA3B4]" />
              )}
            </button>

            <span className="font-mono text-xs text-[#9BA3B4] tabular-nums">
              Rodada {room.round}
            </span>

            <button
              type="button"
              onClick={() => setShowPin((v) => !v)}
              title="PIN necessário caso precise reconectar o telão. Não mostre na projeção."
              aria-label={showPin ? 'Ocultar PIN' : 'Mostrar PIN'}
              className="hidden font-mono text-xs text-[#666E80] tabular-nums hover:text-[#D1D6E0] md:inline"
            >
              PIN {showPin ? hostPin : '••••'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Regra de vitória"
              value={room.winPattern}
              onChange={(e) => void onSetPattern(e.target.value as WinPattern)}
              className="rounded-lg border border-white/12 bg-[#1A1D26] px-3 py-1.5 text-xs font-medium text-[#F4F5F7] hover:border-white/25"
            >
              {(Object.keys(PATTERN_LABELS) as WinPattern[]).map((key) => (
                <option key={key} value={key}>
                  {PATTERN_LABELS[key]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1A1D26] px-3 py-1.5 text-xs font-medium text-[#F4F5F7] transition hover:border-white/25"
            >
              <QrCodeIcon className="h-4 w-4 text-[#9BA3B4]" />
              <span>QR Code</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Ativar som' : 'Silenciar som'}
              className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1A1D26] px-2.5 py-1.5 text-xs font-medium text-[#D1D6E0] transition hover:border-white/25"
            >
              {muted ? (
                <VolumeOffIcon className="h-4 w-4 text-[#9BA3B4]" />
              ) : (
                <VolumeOnIcon className="h-4 w-4 text-[#F4F5F7]" />
              )}
              <span className="hidden sm:inline">{muted ? 'Mudo' : 'Som'}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1A1D26] px-3 py-1.5 text-xs font-medium text-[#D1D6E0] transition hover:border-white/25"
            >
              <RefreshIcon className="h-3.5 w-3.5 text-[#9BA3B4]" />
              <span>Nova rodada</span>
            </button>

            <button
              type="button"
              onClick={onLeave}
              aria-label="Sair da sala"
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[#9BA3B4] transition hover:bg-white/6 hover:text-[#F4F5F7]"
            >
              <LogOutIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mx-auto mt-3 w-full max-w-[1520px] px-4 sm:px-6"
        >
          <div className="rounded-xl border border-[#F06565]/35 bg-[#F06565]/10 px-4 py-2.5 text-sm text-[#FCA5A5]">
            {error}
          </div>
        </div>
      )}

      {/* Broadcast Two-Column Canvas: Seamless 3D Stage (Left) + Hairline Control Rail (Right) */}
      <main className="mx-auto grid w-full max-w-[1520px] flex-1 lg:grid-cols-12">
        {/* Left: Seamless Borderless 3D Quantum Chamber */}
        <section className="flex flex-col justify-between px-4 py-5 sm:px-6 lg:col-span-7 lg:py-6">
          <div className="flex items-baseline justify-between gap-4">
            <div className="flex items-baseline gap-3">
              <span
                data-testid="host-current-ball"
                className={`text-2xl font-semibold tracking-tight text-[#F4F5F7] ${
                  currentBallInfo ? 'font-mono tabular-nums' : 'font-sans'
                }`}
              >
                {currentBallInfo ? currentBallInfo.label : 'Aguardando sorteio'}
              </span>
              <span className="font-mono text-sm text-[#9BA3B4] tabular-nums">
                {room.drawnNumbers.length} de 75 bolas sorteadas
              </span>
            </div>

            {almostCount > 0 && (
              <span className="rounded-md border border-[#E5A93B]/45 bg-[#E5A93B]/12 px-2.5 py-1 text-xs font-medium text-[#F3C969]">
                {almostCount} {almostCount === 1 ? 'pessoa' : 'pessoas'} a 1 bola do bingo
              </span>
            )}
          </div>

          <div className="relative my-2 h-[340px] w-full sm:h-[430px] lg:flex-1 lg:min-h-[420px]">
            <StageCanvas
              currentBall={room.currentBall}
              drawPulseKey={drawPulseKey}
              celebrationKey={celebrationKey}
              className="h-full w-full"
            />
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-4">
              <span className="text-xs font-medium text-[#9BA3B4]">Últimas bolas</span>
              <div className="flex items-center gap-1.5">
                {recentBalls.length === 0 ? (
                  <span className="text-xs text-[#666E80]">Nenhuma sorteada ainda</span>
                ) : (
                  recentBalls.map((num, idx) => {
                    const info = formatBall(num);
                    const accent = getLetterColor(info.letter);
                    return (
                      <span
                        key={num}
                        className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                          idx === 0
                            ? 'bg-[#1A1D26] text-[#F4F5F7] border'
                            : 'bg-[#12141A] text-[#9BA3B4]'
                        }`}
                        style={idx === 0 ? { borderColor: accent } : undefined}
                      >
                        {info.label}
                      </span>
                    );
                  })
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={drawingCooldown || room.drawnNumbers.length >= 75}
              onClick={() => void handleDraw()}
              className="studio-btn-primary flex w-full items-center justify-center gap-3 rounded-xl py-4 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>
                {room.drawnNumbers.length >= 75
                  ? 'Todas as 75 bolas foram sorteadas'
                  : drawingCooldown
                    ? 'Sorteando...'
                    : 'Sortear próxima bola'}
              </span>
              {room.drawnNumbers.length < 75 && (
                <kbd className="hidden rounded border border-white/20 bg-black/20 px-2 py-0.5 font-mono text-xs font-medium text-white/90 sm:inline">
                  Espaço
                </kbd>
              )}
            </button>
          </div>
        </section>

        {/* Right Architectural Rail: Board 1-75 + Online Participants */}
        <aside className="flex flex-col border-t border-white/8 bg-[#0E1015]/60 lg:col-span-5 lg:border-l lg:border-t-0">
          {/* 1-75 Board */}
          <div ref={boardRef} className="border-b border-white/8 p-4 sm:p-6">
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F4F5F7]">Quadro 1–75</h2>
              <span className="text-xs text-[#9BA3B4]">{PATTERN_LABELS[room.winPattern]}</span>
            </div>

            <div className="space-y-2">
              {BINGO_LETTERS.map((letter, rowIdx) => {
                const [min, max] = COLUMN_RANGES[rowIdx];
                const accent = getLetterColor(letter);
                const nums = Array.from({ length: max - min + 1 }, (_, i) => min + i);
                return (
                  <div key={letter} className="grid grid-cols-[1.8rem_1fr] items-center gap-2">
                    <div
                      className="flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-semibold text-[#0A0B0E]"
                      style={{ backgroundColor: accent }}
                    >
                      {letter}
                    </div>
                    <div className="grid grid-cols-5 gap-1 sm:grid-cols-[repeat(15,minmax(0,1fr))]">
                      {nums.map((n) => {
                        const isDrawn = drawnSet.has(n);
                        const isCurrent = room.currentBall === n;
                        return (
                          <div
                            key={n}
                            data-ball={n}
                            className={`flex h-7 items-center justify-center rounded font-mono text-[11px] font-semibold tabular-nums transition ${
                              isCurrent
                                ? 'bg-[#F4F5F7] text-[#0A0B0E]'
                                : isDrawn
                                  ? 'bg-[#1F2433] text-[#F4F5F7] border border-white/15'
                                  : 'bg-[#12141A] text-white/22'
                            }`}
                          >
                            {String(n).padStart(2, '0')}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Participants List */}
          <div className="flex flex-1 flex-col p-4 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F4F5F7]">
                Participantes ({onlinePlayers.length} online)
              </h2>
              <button
                type="button"
                onClick={handleCopyLink}
                className="text-xs font-medium text-[#6B9BFF] underline-offset-4 hover:underline"
              >
                {copied ? 'Link copiado' : 'Copiar link'}
              </button>
            </div>

            {room.players.length === 0 ? (
              <div className="flex flex-1 items-center justify-center py-8 text-center text-sm text-[#9BA3B4]">
                Compartilhe o código{' '}
                <span className="mx-1.5 font-mono font-semibold text-[#F4F5F7]">{room.code}</span>{' '}
                ou abra o QR Code para a equipe entrar.
              </div>
            ) : (
              <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                      p.eligible && p.missingToWin === 0
                        ? 'border-[#E5A93B]/60 bg-[#E5A93B]/14 text-[#F3C969]'
                        : p.eligible && p.missingToWin === 1
                          ? 'border-[#2E6BFF]/50 bg-[#2E6BFF]/12 text-[#F4F5F7]'
                          : 'border-white/8 bg-[#12141A] text-[#D1D6E0]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          p.connected ? 'bg-[#34D399]' : 'bg-[#666E80]'
                        }`}
                      />
                      <span className="truncate font-medium">{p.name}</span>
                    </div>
                    {p.eligible && p.missingToWin === 1 && (
                      <span className="ml-2 shrink-0 font-mono text-[11px] font-semibold text-[#E5A93B]">
                        Falta 1
                      </span>
                    )}
                    {!p.eligible && (
                      <span className="ml-2 shrink-0 font-mono text-[11px] text-[#9BA3B4]">
                        Próxima
                      </span>
                    )}
                    {p.eligible && p.missingToWin === 0 && (
                      <span className="ml-2 shrink-0 font-mono text-[11px] font-semibold text-[#E5A93B]">
                        Bingo
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* QR Code Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="studio-panel relative w-full max-w-sm rounded-2xl p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              aria-label="Fechar"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[#9BA3B4] hover:bg-white/8 hover:text-[#F4F5F7]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>

            <h3 className="text-lg font-semibold text-[#F4F5F7]">Entrar pelo celular</h3>
            <p className="mt-1 text-sm text-[#9BA3B4]">
              Aponte a câmera para o QR Code ou digite o código abaixo.
            </p>

            {qrDataUrl && (
              <div className="mx-auto my-5 inline-block rounded-xl bg-[#F4F5F7] p-3">
                <img src={qrDataUrl} alt={`QR Code da sala ${room.code}`} className="h-56 w-56" />
              </div>
            )}

            <div className="rounded-xl border border-white/10 bg-[#1A1D26] px-4 py-2.5">
              <p className="text-xs text-[#9BA3B4]">Código da sala</p>
              <p className="font-mono text-2xl font-semibold tracking-[0.22em] text-[#F4F5F7]">
                {room.code}
              </p>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="studio-btn-primary flex-1 rounded-xl py-2.5 text-sm font-semibold"
              >
                {copied ? 'Link copiado' : 'Copiar link'}
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="rounded-xl border border-white/12 bg-[#1A1D26] px-4 py-2.5 text-sm font-medium text-[#D1D6E0] hover:border-white/25"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
