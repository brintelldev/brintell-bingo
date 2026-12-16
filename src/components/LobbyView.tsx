import { useState } from 'react';
import type { WinPattern } from '../../shared/protocol.js';
import { BrintellMark } from './Icons.js';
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
  { value: 'line', label: 'Linha, coluna ou diagonal', desc: 'Ritmo ágil' },
  { value: 'four_corners', label: 'Quatro cantos', desc: 'Rodada rápida' },
  { value: 'full_house', label: 'Cartela cheia', desc: 'Prêmio principal' },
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
    <div className="flex min-h-screen flex-col bg-[#0A0B0E]">
      {/* Minimal Studio Header */}
      <header className="border-b border-white/8">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <BrintellMark className="h-7 w-7 text-[#F4F5F7]" />
            <span className="text-base font-semibold tracking-tight text-[#F4F5F7]">
              Brintell
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#9BA3B4]">
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? 'bg-[#34D399]' : 'bg-[#E5A93B]'
              }`}
            />
            <span>{connected ? 'Servidor conectado' : 'Reconectando'}</span>
          </div>
        </div>
      </header>

      {/* Main Split Stage: Borderless 3D Artifact on left, Focused Entry on right */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-5 py-8 sm:px-8 lg:grid-cols-12 lg:gap-12">
        <section className="flex flex-col lg:col-span-7">
          <div className="h-[300px] w-full sm:h-[380px] lg:h-[430px]">
            <StageCanvas
              currentBall={null}
              drawPulseKey={0}
              celebrationKey={0}
              compact
              className="h-full w-full"
            />
          </div>

          <div className="mt-2 max-w-lg space-y-2.5">
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[#F4F5F7] sm:text-4xl">
              Bingo de confraternização
            </h1>
            <p className="text-base leading-relaxed text-[#9BA3B4]">
              Acompanhe o sorteio ao vivo no telão da reunião e marque sua cartela 1–75 direto do
              celular ou navegador, com validação automática de vitória.
            </p>
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="studio-panel rounded-2xl p-6 sm:p-7">
            {/* Underlined mode tabs — clean, architectural */}
            <div className="mb-6 flex border-b border-white/10">
              <button
                type="button"
                onClick={() => {
                  setTab('join');
                  onClearError();
                }}
                className={`flex-1 border-b-2 pb-3 text-sm font-medium transition ${
                  tab === 'join'
                    ? 'border-[#2E6BFF] text-[#F4F5F7]'
                    : 'border-transparent text-[#9BA3B4] hover:text-[#F4F5F7]'
                }`}
              >
                Entrar na sala
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('host');
                  onClearError();
                }}
                className={`flex-1 border-b-2 pb-3 text-sm font-medium transition ${
                  tab === 'host'
                    ? 'border-[#2E6BFF] text-[#F4F5F7]'
                    : 'border-transparent text-[#9BA3B4] hover:text-[#F4F5F7]'
                }`}
              >
                Abrir telão
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-[#F06565]/35 bg-[#F06565]/10 px-3.5 py-2.5 text-sm text-[#FCA5A5]"
              >
                {error}
              </div>
            )}

            {tab === 'join' ? (
              <form onSubmit={handleJoinSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="join-code"
                    className="mb-1.5 block text-sm font-medium text-[#D1D6E0]"
                  >
                    Código da sala
                  </label>
                  <input
                    id="join-code"
                    type="text"
                    required
                    maxLength={8}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="BR7K2X"
                    className="w-full rounded-xl border border-white/12 bg-[#1A1D26] px-4 py-3 font-mono text-base uppercase tracking-[0.18em] text-[#F4F5F7] placeholder:text-[#666E80] focus:border-[#2E6BFF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="join-name"
                    className="mb-1.5 block text-sm font-medium text-[#D1D6E0]"
                  >
                    Seu nome
                  </label>
                  <input
                    id="join-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={28}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Como aparecerá na lista"
                    className="w-full rounded-xl border border-white/12 bg-[#1A1D26] px-4 py-3 text-base text-[#F4F5F7] placeholder:text-[#666E80] focus:border-[#2E6BFF]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!connected || busy}
                  className="studio-btn-primary mt-2 w-full rounded-xl py-3.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Gerando cartela...' : 'Receber cartela e entrar'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleHostSubmit} className="space-y-4">
                <div className="flex items-center justify-between gap-2 text-sm text-[#9BA3B4]">
                  <span>
                    {hostRejoinMode
                      ? 'Informe o código e o PIN para retomar o telão.'
                      : 'Crie uma sala para compartilhar na reunião.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setHostRejoinMode((v) => !v);
                      onClearError();
                    }}
                    className="shrink-0 font-medium text-[#6B9BFF] underline-offset-4 hover:underline"
                  >
                    {hostRejoinMode ? 'Criar nova' : 'Retomar sala'}
                  </button>
                </div>

                {hostRejoinMode ? (
                  <div>
                    <label
                      htmlFor="host-room"
                      className="mb-1.5 block text-sm font-medium text-[#D1D6E0]"
                    >
                      Código da sala
                    </label>
                    <input
                      id="host-room"
                      type="text"
                      required
                      maxLength={8}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      placeholder="BR7K2X"
                      className="w-full rounded-xl border border-white/12 bg-[#1A1D26] px-4 py-3 font-mono text-base uppercase tracking-[0.18em] text-[#F4F5F7] placeholder:text-[#666E80]"
                    />
                  </div>
                ) : (
                  <div>
                    <span className="mb-2 block text-sm font-medium text-[#D1D6E0]">
                      Regra da rodada
                    </span>
                    <div className="grid gap-2">
                      {PATTERN_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setWinPattern(opt.value)}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                            winPattern === opt.value
                              ? 'border-[#2E6BFF] bg-[#2E6BFF]/14 text-[#F4F5F7]'
                              : 'border-white/10 bg-[#1A1D26]/65 text-[#D1D6E0] hover:border-white/20'
                          }`}
                        >
                          <span className="text-sm font-medium">{opt.label}</span>
                          <span className="text-xs text-[#9BA3B4]">{opt.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="host-pin"
                    className="mb-1.5 block text-sm font-medium text-[#D1D6E0]"
                  >
                    PIN do apresentador{' '}
                    <span className="font-normal text-[#9BA3B4]">
                      {hostRejoinMode ? '(obrigatório)' : '(opcional)'}
                    </span>
                  </label>
                  <input
                    id="host-pin"
                    type="text"
                    required={hostRejoinMode}
                    maxLength={10}
                    value={hostPin}
                    onChange={(e) => setHostPin(e.target.value)}
                    placeholder="2026"
                    className="w-full rounded-xl border border-white/12 bg-[#1A1D26] px-4 py-3 font-mono text-base text-[#F4F5F7] placeholder:text-[#666E80]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!connected || busy}
                  className="studio-btn-primary mt-2 w-full rounded-xl py-3.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy
                    ? 'Preparando sala...'
                    : hostRejoinMode
                      ? 'Reconectar ao telão'
                      : 'Abrir sala no telão'}
                </button>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
