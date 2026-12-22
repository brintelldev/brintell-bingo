import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  ActionResult,
  BallDrawnPayload,
  BingoCard,
  CreateRoomResponse,
  JoinRoomResponse,
  RoomSnapshot,
  WinPattern,
  WinnerBroadcastPayload,
  WinnerRecord,
} from '../../shared/protocol.js';
import { PIN_LOCKED_ERROR } from '../../shared/protocol.js';
import { soundEngine } from '../engine3d/audio.js';

const STORAGE_KEY = 'brintell_bingo_session_v1';
const ACK_TIMEOUT_MS = 8000;
// Sobrevive ao "Sair": voltar para a sala devolve a mesma cartela
const tokenKey = (roomCode: string) => `brintell_bingo_token_${roomCode}`;

interface SavedSession {
  role: 'host' | 'player';
  roomCode: string;
  hostPin?: string;
  playerToken?: string;
  playerName?: string;
  markedNumbers?: number[];
  round?: number;
}

function loadSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedSession) : null;
  } catch {
    return null;
  }
}

function saveSession(session: SavedSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore private-mode storage restrictions
  }
}

function getRoomCodeFromUrl(): string {
  try {
    return (new URLSearchParams(window.location.search).get('room') || '')
      .trim()
      .toUpperCase();
  } catch {
    return '';
  }
}

export function useBingoSocket() {
  const socketRef = useRef<Socket | null>(null);
  const sessionRef = useRef<SavedSession | null>(loadSession());
  const roomRef = useRef<RoomSnapshot | null>(null);
  const markedNumbersRef = useRef<number[]>([]);

  const [connected, setConnected] = useState(false);
  const [role, setRole] = useState<'lobby' | 'host' | 'player'>('lobby');
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [hostPin, setHostPin] = useState<string>('');
  const [playerId, setPlayerId] = useState<string>('');
  const [playerName, setPlayerName] = useState<string>('');
  const [playerCard, setPlayerCard] = useState<BingoCard | null>(null);
  const [markedNumbers, setMarkedNumbers] = useState<number[]>([]);
  const [drawPulseKey, setDrawPulseKey] = useState(0);
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [activeWinner, setActiveWinner] = useState<WinnerRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const emitAck = useCallback(
    <T,>(event: string, payload?: unknown): Promise<ActionResult<T>> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve({ ok: false, error: 'Sem conexão com o servidor.' });
          return;
        }
        socket.timeout(ACK_TIMEOUT_MS).emit(
          event,
          payload,
          (err: Error | null, res: ActionResult<T>) => {
            if (err) {
              resolve({ ok: false, error: 'Tempo esgotado ao falar com o servidor.' });
              return;
            }
            resolve(res);
          },
        );
      }),
    [],
  );

  const resetLocalState = useCallback(() => {
    sessionRef.current = null;
    roomRef.current = null;
    markedNumbersRef.current = [];
    saveSession(null);
    setRole('lobby');
    setRoom(null);
    setHostPin('');
    setPlayerId('');
    setPlayerName('');
    setPlayerCard(null);
    setMarkedNumbers([]);
    setDrawPulseKey(0);
    setCelebrationKey(0);
    setActiveWinner(null);
  }, []);

  const applyRoomUpdate = useCallback((nextRoom: RoomSnapshot) => {
    const prev = roomRef.current;
    // Ignore broadcasts from rooms we are no longer participating in
    if (prev && prev.code !== nextRoom.code) return;

    if (prev && prev.round !== nextRoom.round) {
      markedNumbersRef.current = [];
      setMarkedNumbers([]);
      setActiveWinner(null);
      if (sessionRef.current) {
        const updated: SavedSession = {
          ...sessionRef.current,
          markedNumbers: [],
          round: nextRoom.round,
        };
        sessionRef.current = updated;
        saveSession(updated);
      }
    }
    roomRef.current = nextRoom;
    setRoom(nextRoom);
  }, []);

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socketRef.current = socket;

    const restoreSavedSession = () => {
      const saved = sessionRef.current;
      if (!saved) return;

      // Respect QR code ?room=CODE if it points to a different room than stale localStorage
      const urlRoom = getRoomCodeFromUrl();
      if (urlRoom && urlRoom !== saved.roomCode) {
        return;
      }

      if (saved.role === 'host' && saved.hostPin) {
        socket.timeout(ACK_TIMEOUT_MS).emit(
          'host:auth',
          { roomCode: saved.roomCode, hostPin: saved.hostPin },
          (err: Error | null, res: ActionResult<RoomSnapshot>) => {
            if (!err && res?.ok && res.data) {
              const roundChanged = saved.round !== res.data.round;
              roomRef.current = res.data;
              setRole('host');
              setHostPin(saved.hostPin!);
              setRoom(res.data);
              if (roundChanged) {
                setActiveWinner(null);
                const updated: SavedSession = { ...saved, round: res.data.round };
                sessionRef.current = updated;
                saveSession(updated);
              }
            } else if (!err && res?.error !== PIN_LOCKED_ERROR) {
              resetLocalState();
            }
          },
        );
      } else if (saved.role === 'player' && saved.playerToken && saved.playerName) {
        socket.timeout(ACK_TIMEOUT_MS).emit(
          'room:join',
          {
            roomCode: saved.roomCode,
            name: saved.playerName,
            playerToken: saved.playerToken,
          },
          (err: Error | null, res: ActionResult<JoinRoomResponse>) => {
            if (!err && res?.ok && res.data) {
              const sameRound = saved.round === res.data.room.round;
              const drawnSet = new Set(res.data.room.drawnNumbers);
              const restoredMarks = sameRound
                ? (saved.markedNumbers || []).filter((n) => drawnSet.has(n))
                : [];

              roomRef.current = res.data.room;
              markedNumbersRef.current = restoredMarks;
              setRole('player');
              setRoom(res.data.room);
              setPlayerId(res.data.playerId);
              setPlayerName(res.data.playerName);
              setPlayerCard(res.data.card);
              setMarkedNumbers(restoredMarks);
              if (!sameRound) {
                setActiveWinner(null);
                const updated: SavedSession = {
                  ...saved,
                  markedNumbers: [],
                  round: res.data.room.round,
                };
                sessionRef.current = updated;
                saveSession(updated);
              }
            } else if (!err) {
              resetLocalState();
            }
          },
        );
      }
    };

    socket.on('connect', () => {
      setConnected(true);
      restoreSavedSession();
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (snapshot: RoomSnapshot) => {
      if (!roomRef.current) return;
      applyRoomUpdate(snapshot);
    });

    socket.on('ball:drawn', (payload: BallDrawnPayload) => {
      if (!roomRef.current || roomRef.current.code !== payload.room.code) return;
      applyRoomUpdate(payload.room);
      setDrawPulseKey((k) => k + 1);
      soundEngine.playSpin();
      window.setTimeout(() => soundEngine.playReveal(), 260);
    });

    socket.on('player:card-updated', (payload: { card: BingoCard }) => {
      if (!roomRef.current) return;
      markedNumbersRef.current = [];
      setPlayerCard(payload.card);
      setMarkedNumbers([]);
    });

    socket.on('bingo:winner', (payload: WinnerBroadcastPayload) => {
      if (!roomRef.current || roomRef.current.code !== payload.room.code) return;
      applyRoomUpdate(payload.room);
      setActiveWinner(payload.winner);
      setCelebrationKey((k) => k + 1);
      soundEngine.playBingoFanfare();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [applyRoomUpdate, resetLocalState]);

  const createRoom = useCallback(
    async (winPattern: WinPattern, customPin?: string) => {
      setBusy(true);
      setError(null);
      const res = await emitAck<CreateRoomResponse>('room:create', {
        winPattern,
        hostPin: customPin?.trim() || undefined,
      });
      setBusy(false);

      if (!res.ok || !res.data) {
        setError(res.error || 'Não foi possível criar a sala.');
        return false;
      }

      roomRef.current = res.data.room;
      setRole('host');
      setRoom(res.data.room);
      setHostPin(res.data.hostPin);
      setDrawPulseKey(0);
      setCelebrationKey(0);
      setActiveWinner(null);
      const saved: SavedSession = {
        role: 'host',
        roomCode: res.data.room.code,
        hostPin: res.data.hostPin,
        round: res.data.room.round,
      };
      sessionRef.current = saved;
      saveSession(saved);
      return true;
    },
    [emitAck],
  );

  const rejoinHost = useCallback(
    async (roomCode: string, pin: string) => {
      setBusy(true);
      setError(null);
      const res = await emitAck<RoomSnapshot>('host:auth', {
        roomCode: roomCode.trim().toUpperCase(),
        hostPin: pin.trim(),
      });
      setBusy(false);

      if (!res.ok || !res.data) {
        setError(res.error || 'Não foi possível autenticar como apresentador.');
        return false;
      }

      roomRef.current = res.data;
      setRole('host');
      setRoom(res.data);
      setHostPin(pin.trim());
      setDrawPulseKey(0);
      setCelebrationKey(0);
      setActiveWinner(null);
      const saved: SavedSession = {
        role: 'host',
        roomCode: res.data.code,
        hostPin: pin.trim(),
        round: res.data.round,
      };
      sessionRef.current = saved;
      saveSession(saved);
      return true;
    },
    [emitAck],
  );

  const joinRoom = useCallback(
    async (roomCode: string, name: string) => {
      setBusy(true);
      setError(null);
      const normalized = roomCode.trim().toUpperCase();
      let existingToken: string | undefined;
      try {
        existingToken = localStorage.getItem(tokenKey(normalized)) ?? undefined;
      } catch {
        // Ignore private-mode storage restrictions
      }

      const res = await emitAck<JoinRoomResponse>('room:join', {
        roomCode: normalized,
        name,
        playerToken: existingToken,
      });
      setBusy(false);

      if (!res.ok || !res.data) {
        setError(res.error || 'Não foi possível entrar na sala.');
        return false;
      }

      roomRef.current = res.data.room;
      markedNumbersRef.current = [];
      setRole('player');
      setRoom(res.data.room);
      setPlayerId(res.data.playerId);
      setPlayerName(res.data.playerName);
      setPlayerCard(res.data.card);
      setMarkedNumbers([]);
      setDrawPulseKey(0);
      setCelebrationKey(0);
      setActiveWinner(null);

      const saved: SavedSession = {
        role: 'player',
        roomCode: res.data.room.code,
        playerToken: res.data.playerToken,
        playerName: res.data.playerName,
        markedNumbers: [],
        round: res.data.room.round,
      };
      sessionRef.current = saved;
      saveSession(saved);
      try {
        localStorage.setItem(tokenKey(saved.roomCode), res.data.playerToken);
      } catch {
        // Ignore private-mode storage restrictions
      }
      return true;
    },
    [emitAck],
  );

  const drawBall = useCallback(async () => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !hostPin) return false;
    setError(null);
    const res = await emitAck<BallDrawnPayload>('host:draw', {
      roomCode: activeRoom.code,
      hostPin,
    });
    if (!res.ok) {
      setError(res.error || 'Falha ao sortear bola.');
      return false;
    }
    return true;
  }, [emitAck, hostPin]);

  const setPattern = useCallback(
    async (winPattern: WinPattern) => {
      const activeRoom = roomRef.current;
      if (!activeRoom || !hostPin) return false;
      setError(null);
      const res = await emitAck<RoomSnapshot>('host:set-pattern', {
        roomCode: activeRoom.code,
        hostPin,
        winPattern,
      });
      if (!res.ok) {
        setError(res.error || 'Falha ao alterar padrão.');
        return false;
      }
      return true;
    },
    [emitAck, hostPin],
  );

  const resetRound = useCallback(
    async (regenerateCards: boolean) => {
      const activeRoom = roomRef.current;
      if (!activeRoom || !hostPin) return false;
      setError(null);
      const res = await emitAck<RoomSnapshot>('host:reset-round', {
        roomCode: activeRoom.code,
        hostPin,
        regenerateCards,
      });
      if (!res.ok) {
        setError(res.error || 'Falha ao iniciar nova rodada.');
        return false;
      }
      setActiveWinner(null);
      return true;
    },
    [emitAck, hostPin],
  );

  const toggleMark = useCallback(
    (num: number): 'marked' | 'unmarked' | 'not-drawn' => {
      const activeRoom = roomRef.current;
      if (!activeRoom || num === 0) return 'not-drawn';
      if (!activeRoom.drawnNumbers.includes(num)) {
        return 'not-drawn';
      }

      const prev = markedNumbersRef.current;
      const exists = prev.includes(num);
      const next = exists ? prev.filter((n) => n !== num) : [...prev, num];

      markedNumbersRef.current = next;
      setMarkedNumbers(next);

      if (sessionRef.current) {
        const updated: SavedSession = {
          ...sessionRef.current,
          markedNumbers: next,
          round: activeRoom.round,
        };
        sessionRef.current = updated;
        saveSession(updated);
      }

      return exists ? 'unmarked' : 'marked';
    },
    [],
  );

  const claimBingo = useCallback(async () => {
    const activeRoom = roomRef.current;
    const token = sessionRef.current?.playerToken;
    if (!activeRoom || !token) return { ok: false, error: 'Sessão inválida.' };
    setError(null);
    const res = await emitAck<WinnerBroadcastPayload>('player:claim-bingo', {
      roomCode: activeRoom.code,
      playerToken: token,
    });
    if (!res.ok) {
      setError(res.error || 'Cartela ainda não vencedora.');
    }
    return res;
  }, [emitAck]);

  const leaveRoom = useCallback(() => {
    socketRef.current?.emit('room:leave');
    resetLocalState();
    setError(null);
  }, [resetLocalState]);

  return {
    connected,
    role,
    room,
    hostPin,
    playerId,
    playerName,
    playerCard,
    markedNumbers,
    drawPulseKey,
    celebrationKey,
    activeWinner,
    error,
    busy,
    createRoom,
    rejoinHost,
    joinRoom,
    drawBall,
    setPattern,
    resetRound,
    toggleMark,
    claimBingo,
    leaveRoom,
    dismissWinner: () => setActiveWinner(null),
    clearError: () => setError(null),
  };
}
