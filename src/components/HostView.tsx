import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import QRCode from 'qrcode';
import { BINGO_LETTERS, COLUMN_RANGES, formatBall } from '../../shared/bingo.js';
import type { RoomSnapshot, WinPattern } from '../../shared/protocol.js';
import { soundEngine } from '../engine3d/audio.js';
import { getLetterColor } from '../engine3d/ballTexture.js';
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
  line: 'Linha / Coluna / Diagonal',
  four_corners: 'Quatro Cantos',
  full_house: 'Cartela Cheia',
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
      color: { dark: '#060913', light: '#F8FAFC' },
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
    () => onlinePlayers.filter((p) => p.missingToWin === 1).length,
    [onlinePlayers],
  );

  // Pop newly drawn cell in the 1-75 board
  useEffect(() => {
    if (!room.currentBall || !boardRef.current) return;
    const cell = boardRef.current.querySelector(`[data-ball="${room.currentBall}"]`);
    if (cell) {
      gsap.fromTo(
        cell,
        { scale: 1.55, boxShadow: '0 0 28px rgba(0,212,255,0.95)' },
        {
          scale: 1,
          boxShadow: '0 0 12px rgba(0,212,255,0.35)',
          duration: 0.6,
          ease: 'back.out(2)',
          clearProps: 'transform,boxShadow',
        },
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

  // Keyboard shortcut: Space draws next ball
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
      'Iniciar uma nova rodada? As bolas sorteadas serão zeradas e novas cartelas serão distribuídas aos jogadores.',
    );
    if (!confirmed) return;
    await onResetRound(true);
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1440px] flex-col gap-4 px-4 py-4 sm:px-6">
      {/* Top Bar */}
      <header className="brintell-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_#00d4ff]" />
            <span className="font-display text-lg font-bold tracking-wider text-white">
              BRINTELL <span className="text-cyan-400">BINGO 3D</span>
            </span>
          </div>
          <span className="hidden h-5 w-px bg-white/15 sm:block" />
          <div className="flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1">
            <span className="text-[11px] uppercase tracking-wider text-cyan-200/80">Sala</span>
            <span className="font-mono text-base font-bold tracking-[0.2em] text-white">
              {room.code}
            </span>
          </div>
          <span className="rounded-lg bg-slate-900/80 px-2.5 py-1 font-mono text-xs text-slate-300">
            Rodada #{room.round}
          </span>
          <span
            title="Guarde este PIN caso precise recarregar o telão"
            className="hidden rounded-lg bg-slate-900/60 px-2.5 py-1 font-mono text-xs text-slate-400 md:inline-block"
          >
            PIN: {hostPin}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Regra de vitória"
            value={room.winPattern}
            onChange={(e) => void onSetPattern(e.target.value as WinPattern)}
            className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-100 outline-none focus:border-cyan-400"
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
            className="rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
          >
            QR Code / Convite
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="rounded-xl border border-white/15 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-white/30"
          >
            {muted ? '🔇 Mudo' : '🔊 Som'}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            Nova Rodada
          </button>

          <button
            type="button"
            onClick={onLeave}
            className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs text-slate-400 hover:text-white"
          >
            Sair
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Main 16:9 Stage Grid */}
      <main className="grid flex-1 gap-4 lg:grid-cols-12">
        {/* Left: 3D Stage & Primary Draw Controls */}
        <section className="brintell-glass relative flex flex-col justify-between overflow-hidden rounded-3xl p-4 sm:p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-cyan-400">
                Brintell Data Core • Ao Vivo
              </p>
              <p className="text-xs text-slate-400">
                {room.drawnNumbers.length} de 75 bolas sorteadas
              </p>
            </div>

            {currentBallInfo && (
              <div
                className="flex items-center gap-2 rounded-2xl border px-3.5 py-1.5 font-mono text-lg font-bold text-white"
                style={{
                  borderColor: `${getLetterColor(currentBallInfo.letter)}88`,
                  background: `${getLetterColor(currentBallInfo.letter)}22`,
                }}
              >
                <span>{currentBallInfo.label}</span>
              </div>
            )}
          </div>

          <div className="relative my-2 h-[330px] w-full sm:h-[400px] lg:flex-1 lg:min-h-[380px]">
            <StageCanvas
              currentBall={room.currentBall}
              drawPulseKey={drawPulseKey}
              celebrationKey={celebrationKey}
              className="h-full w-full rounded-2xl border border-cyan-400/15"
            />
          </div>

          {/* Recent balls + Draw CTA */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wider text-slate-400">
                Últimas bolas
              </span>
              <div className="flex items-center gap-2">
                {recentBalls.length === 0 ? (
                  <span className="text-xs text-slate-500">Nenhuma bola sorteada ainda</span>
                ) : (
                  recentBalls.map((num, idx) => {
                    const info = formatBall(num);
                    const accent = getLetterColor(info.letter);
                    return (
                      <span
                        key={num}
                        className={`rounded-xl px-2.5 py-1 font-mono text-xs font-bold ${
                          idx === 0
                            ? 'text-white ring-2'
                            : 'bg-slate-900/80 text-slate-300'
                        }`}
                        style={
                          idx === 0
                            ? { background: `${accent}33`, borderColor: accent }
                            : undefined
                        }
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
              className="brintell-btn-primary flex w-full items-center justify-center gap-3 rounded-2xl py-4 font-display text-lg font-bold tracking-wide text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>
                {room.drawnNumbers.length >= 75
                  ? 'Todas as 75 bolas foram sorteadas'
                  : drawingCooldown
                    ? 'Sorteando...'
                    : 'Sortear Próxima Bola'}
              </span>
              {room.drawnNumbers.length < 75 && (
                <kbd className="hidden rounded-lg bg-black/25 px-2 py-0.5 font-mono text-xs font-medium text-cyan-100 sm:inline">
                  Espaço
                </kbd>
              )}
            </button>
          </div>
        </section>

        {/* Right: 1-75 Master Board + Live Players */}
        <section className="flex flex-col gap-4 lg:col-span-6">
          {/* 1-75 Board */}
          <div ref={boardRef} className="brintell-glass rounded-3xl p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold uppercase tracking-widest text-slate-200">
                Painel Geral 1–75
              </h2>
              <span className="font-mono text-xs text-cyan-300">
                Regra: {PATTERN_LABELS[room.winPattern]}
              </span>
            </div>

            <div className="space-y-2">
              {BINGO_LETTERS.map((letter, rowIdx) => {
                const [min, max] = COLUMN_RANGES[rowIdx];
                const accent = getLetterColor(letter);
                const nums = Array.from({ length: max - min + 1 }, (_, i) => min + i);
                return (
                  <div key={letter} className="grid grid-cols-[2.2rem_1fr] items-center gap-2">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-lg font-display text-sm font-bold text-slate-950"
                      style={{ background: accent }}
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
                            className={`flex h-8 items-center justify-center rounded-lg font-mono text-xs font-bold transition ${
                              isCurrent
                                ? 'bg-white text-slate-950 ring-2 ring-cyan-300'
                                : isDrawn
                                  ? 'text-white'
                                  : 'bg-slate-950/60 text-slate-600'
                            }`}
                            style={
                              isDrawn && !isCurrent
                                ? {
                                    background: `${accent}30`,
                                    border: `1px solid ${accent}77`,
                                  }
                                : undefined
                            }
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

          {/* Players & Tension Monitor */}
          <div className="brintell-glass flex flex-1 flex-col rounded-3xl p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold uppercase tracking-widest text-slate-200">
                  Participantes ({onlinePlayers.length} online)
                </h2>
                {almostCount > 0 && (
                  <span className="animate-pulse rounded-full border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                    🔥 {almostCount} a 1 bola do BINGO!
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="text-xs font-semibold text-cyan-300 hover:underline"
              >
                {copied ? '✓ Link copiado!' : 'Copiar link da sala'}
              </button>
            </div>

            {room.players.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
                <p className="text-sm text-slate-300">
                  Compartilhe o código <span className="font-mono font-bold text-cyan-300">{room.code}</span> ou abra o QR Code para o time entrar.
                </p>
              </div>
            ) : (
              <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      p.missingToWin === 0
                        ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                        : p.missingToWin === 1
                          ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100'
                          : 'border-white/10 bg-slate-950/60 text-slate-200'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          p.connected ? 'bg-emerald-400' : 'bg-slate-600'
                        }`}
                      />
                      <span className="truncate font-medium">{p.name}</span>
                    </div>
                    {p.missingToWin === 1 && (
                      <span className="ml-1 shrink-0 font-mono text-[10px] font-bold text-amber-300">
                        -1!
                      </span>
                    )}
                    {p.missingToWin === 0 && (
                      <span className="ml-1 shrink-0 font-mono text-[10px] font-bold text-amber-200">
                        BINGO
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* QR Code Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="brintell-glass w-full max-w-md rounded-3xl p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-cyan-400">
              Brintell • Confraternização
            </p>
            <h3 className="mt-1 font-display text-2xl font-bold text-white">
              Aponte a câmera e jogue!
            </h3>
            {qrDataUrl && (
              <div className="mx-auto my-5 inline-block rounded-2xl bg-white p-3 shadow-[0_0_40px_rgba(0,212,255,0.3)]">
                <img src={qrDataUrl} alt={`QR Code da sala ${room.code}`} className="h-60 w-60" />
              </div>
            )}
            <div className="rounded-xl border border-cyan-400/30 bg-slate-950/80 px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-widest text-slate-400">Código da Sala</p>
              <p className="font-mono text-3xl font-bold tracking-[0.25em] text-cyan-300">
                {room.code}
              </p>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="brintell-btn-primary flex-1 rounded-xl py-2.5 text-sm font-bold text-white"
              >
                {copied ? '✓ Link Copiado!' : 'Copiar Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="rounded-xl border border-white/15 bg-slate-900 px-4 py-2.5 text-sm text-slate-300 hover:text-white"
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
