import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { WinPattern } from '../../shared/protocol.js';
import { StageCanvas } from './StageCanvas.js';

interface LobbyViewProps {
  connected: boolean;
  busy: boolean;
  error: string | null;
  onJoinRoom: (roomCode: string, name: string) => Promise<boolean>;
  onCreateRoom: (winPattern: WinPattern, hostPin?: string) => Promise<boolean>;
  onRejoinHost: (roomCode: string, hostPin: string) => Promise<boolean>;
  onClearError: () => void;
}

const PATTERN_OPTIONS: Array<{ value: WinPattern; label: string; desc: string }> = [
  { value: 'line', label: 'Linha, Coluna ou Diagonal', desc: 'Ritmo ágil e dinâmico' },
  { value: 'four_corners', label: 'Quatro Cantos', desc: 'Rodada relâmpago' },
  { value: 'full_house', label: 'Cartela Cheia', desc: 'Grande prêmio final' },
];

export function LobbyView({
  connected,
  busy,
  error,
  onJoinRoom,
  onCreateRoom,
  onRejoinHost,
  onClearError,
}: LobbyViewProps) {
  const initialRoomFromUrl = (() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('room') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  })();

  const [tab, setTab] = useState<'join' | 'host'>('join');
  const [roomCode, setRoomCode] = useState(initialRoomFromUrl);
  const [name, setName] = useState('');
  const [winPattern, setWinPattern] = useState<WinPattern>('line');
  const [hostPin, setHostPin] = useState('');
  const [hostRejoinMode, setHostRejoinMode] = useState(false);

  const heroRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!heroRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.lobby-stagger',
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.65, stagger: 0.08, ease: 'power3.out' },
      );
    }, heroRef);
    return () => ctx.revert();
  }, []);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onJoinRoom(roomCode, name);
  };

  const handleHostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hostRejoinMode) {
      await onRejoinHost(roomCode, hostPin);
    } else {
      await onCreateRoom(winPattern, hostPin);
    }
  };

  return (
    <div
      ref={heroRef}
      className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-4 py-8 sm:px-6 lg:px-8"
    >
      {/* Top brand bar */}
      <header className="lobby-stagger mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/40 bg-gradient-to-br from-cyan-400/20 via-blue-600/30 to-violet-600/30 shadow-[0_0_25px_rgba(0,212,255,0.2)]">
            <svg viewBox="0 0 32 32" className="h-6 w-6 text-cyan-300" fill="none">
              <polygon
                points="16,3 28,10 28,22 16,29 4,22 4,10"
                stroke="currentColor"
                strokeWidth="2"
              />
              <circle cx="16" cy="16" r="4" fill="currentColor" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold tracking-wider text-white">
                BRINTELL
              </span>
              <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-cyan-300">
                Labs • Bingo 3D
              </span>
            </div>
            <p className="text-xs text-slate-400">Do dado à decisão • Confraternização ao vivo</p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-300">
          <span
            className={`h-2 w-2 rounded-full ${
              connected
                ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                : 'bg-amber-400 animate-pulse'
            }`}
          />
          {connected ? 'Servidor Realtime Conectado' : 'Conectando...'}
        </div>
      </header>

      <div className="grid items-center gap-8 lg:grid-cols-12">
        {/* Left: Visual 3D preview & narrative */}
        <section className="lobby-stagger flex flex-col gap-5 lg:col-span-6">
          <div className="space-y-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.25em] text-cyan-400">
              Experiência Multiplayer em Tempo Real
            </p>
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              <span className="brintell-text-gradient">Bingo Clássico 3D</span>{' '}
              <span className="text-white">para toda a equipe</span>
            </h1>
            <p className="max-w-lg text-sm leading-relaxed text-slate-300 sm:text-base">
              Sincronize o telão da reunião com os celulares de todo o time em tempo real.
              Globo holográfico interativo, cartelas únicas 1–75 e validação automática de vitória.
            </p>
          </div>

          <div className="brintell-glass relative h-64 w-full overflow-hidden rounded-3xl sm:h-72">
            <StageCanvas
              currentBall={null}
              drawPulseKey={0}
              celebrationKey={0}
              compact
              className="h-full w-full"
            />
            <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] font-mono uppercase tracking-widest text-cyan-200/70">
              <span>Brintell Data Core</span>
              <span>1–75 • WebGL + GSAP</span>
            </div>
          </div>
        </section>

        {/* Right: Join or Host card */}
        <section className="lobby-stagger lg:col-span-6">
          <div className="brintell-glass rounded-3xl p-6 sm:p-8">
            <div className="mb-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-950/70 p-1.5">
              <button
                type="button"
                onClick={() => {
                  setTab('join');
                  onClearError();
                }}
                className={`rounded-xl py-2.5 font-display text-sm font-semibold transition ${
                  tab === 'join'
                    ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Entrar como Jogador
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('host');
                  onClearError();
                }}
                className={`rounded-xl py-2.5 font-display text-sm font-semibold transition ${
                  tab === 'host'
                    ? 'bg-violet-500/25 text-violet-100 ring-1 ring-violet-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Apresentador (Telão)
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            )}

            {tab === 'join' ? (
              <form onSubmit={handleJoinSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="join-code"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Código da Sala
                  </label>
                  <input
                    id="join-code"
                    type="text"
                    required
                    maxLength={8}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="Ex: BR7K2X"
                    className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-3 font-mono text-lg uppercase tracking-[0.22em] text-white outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="join-name"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Seu Nome
                  </label>
                  <input
                    id="join-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={28}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Como aparecerá no telão"
                    className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-3 text-base text-white outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!connected || busy}
                  className="brintell-btn-primary mt-2 w-full rounded-xl py-3.5 font-display text-base font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Gerando sua cartela...' : 'Receber Cartela e Entrar'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleHostSubmit} className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {hostRejoinMode
                      ? 'Reconecte-se a uma sala existente com seu PIN.'
                      : 'Crie uma nova sala para compartilhar no telão da chamada.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setHostRejoinMode((v) => !v);
                      onClearError();
                    }}
                    className="ml-2 shrink-0 font-semibold text-cyan-300 underline-offset-2 hover:underline"
                  >
                    {hostRejoinMode ? 'Criar nova' : 'Já tenho sala'}
                  </button>
                </div>

                {hostRejoinMode ? (
                  <div>
                    <label
                      htmlFor="host-room"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                    >
                      Código da Sala
                    </label>
                    <input
                      id="host-room"
                      type="text"
                      required
                      maxLength={8}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      placeholder="Ex: BR7K2X"
                      className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-3 font-mono text-lg uppercase tracking-[0.22em] text-white outline-none focus:border-cyan-400"
                    />
                  </div>
                ) : (
                  <div>
                    <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Regra de Vitória Inicial
                    </span>
                    <div className="grid gap-2">
                      {PATTERN_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setWinPattern(opt.value)}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                            winPattern === opt.value
                              ? 'border-cyan-400/60 bg-cyan-500/15 text-white'
                              : 'border-white/10 bg-slate-950/50 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span className="font-display text-sm font-semibold">{opt.label}</span>
                          <span className="text-xs text-slate-400">{opt.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="host-pin"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    PIN do Apresentador {hostRejoinMode ? '(obrigatório)' : '(opcional — gera automático)'}
                  </label>
                  <input
                    id="host-pin"
                    type="text"
                    required={hostRejoinMode}
                    maxLength={10}
                    value={hostPin}
                    onChange={(e) => setHostPin(e.target.value)}
                    placeholder="Ex: 2026"
                    className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-3 font-mono text-base text-white outline-none focus:border-violet-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!connected || busy}
                  className="brintell-btn-primary mt-2 w-full rounded-xl py-3.5 font-display text-base font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy
                    ? 'Preparando palco 3D...'
                    : hostRejoinMode
                      ? 'Reconectar ao Telão'
                      : 'Abrir Sala no Telão 3D'}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
