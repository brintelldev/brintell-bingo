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
import { soundEngine } from '../engine3d/audio.js';

const STORAGE_KEY = 'brintell_bingo_session_v1';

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

export function useBingoSocket() {
  const socketRef = useRef<Socket | null>(null);
  const sessionRef = useRef<SavedSession | null>(loadSession());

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
        socket.emit(event, payload, (res: ActionResult<T>) => resolve(res));
      }),
    [],
  );

  const applyRoomUpdate = useCallback((nextRoom: RoomSnapshot) => {
    setRoom((prev) => {
      if (prev && prev.round !== nextRoom.round) {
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
      return nextRoom;
    });
  }, []);

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socketRef.current = socket;

    const restoreSavedSession = async () => {
      const saved = sessionRef.current;
      if (!saved) return;

      if (saved.role === 'host' && saved.hostPin) {
        socket.emit(
          'host:auth',
          { roomCode: saved.roomCode, hostPin: saved.hostPin },
          (res: ActionResult<RoomSnapshot>) => {
            if (res.ok && res.data) {
              setRole('host');
              setHostPin(saved.hostPin!);
              setRoom(res.data);
            } else {
              sessionRef.current = null;
              saveSession(null);
            }
          },
        );
      } else if (saved.role === 'player' && saved.playerToken && saved.playerName) {
        socket.emit(
          'room:join',
          {
            roomCode: saved.roomCode,
            name: saved.playerName,
            playerToken: saved.playerToken,
          },
          (res: ActionResult<JoinRoomResponse>) => {
            if (res.ok && res.data) {
              setRole('player');
              setRoom(res.data.room);
              setPlayerId(res.data.playerId);
              setPlayerName(res.data.playerName);
              setPlayerCard(res.data.card);
              const sameRound = saved.round === res.data.room.round;
              const drawnSet = new Set(res.data.room.drawnNumbers);
              const restoredMarks = sameRound
                ? (saved.markedNumbers || []).filter((n) => drawnSet.has(n))
                : [];
              setMarkedNumbers(restoredMarks);
            } else {
              sessionRef.current = null;
              saveSession(null);
            }
          },
        );
      }
    };

    socket.on('connect', () => {
      setConnected(true);
      void restoreSavedSession();
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (snapshot: RoomSnapshot) => {
      applyRoomUpdate(snapshot);
    });

    socket.on('ball:drawn', (payload: BallDrawnPayload) => {
      applyRoomUpdate(payload.room);
      setDrawPulseKey((k) => k + 1);
      soundEngine.playSpin();
      window.setTimeout(() => soundEngine.playReveal(), 260);
    });

    socket.on('player:card-updated', (payload: { card: BingoCard }) => {
      setPlayerCard(payload.card);
      setMarkedNumbers([]);
    });

    socket.on('bingo:winner', (payload: WinnerBroadcastPayload) => {
      applyRoomUpdate(payload.room);
      setActiveWinner(payload.winner);
      setCelebrationKey((k) => k + 1);
      soundEngine.playBingoFanfare();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [applyRoomUpdate]);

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

      setRole('host');
      setRoom(res.data.room);
      setHostPin(res.data.hostPin);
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

      setRole('host');
      setRoom(res.data);
      setHostPin(pin.trim());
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
      const existingToken =
        sessionRef.current?.role === 'player' &&
        sessionRef.current.roomCode === normalized
          ? sessionRef.current.playerToken
          : undefined;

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

      setRole('player');
      setRoom(res.data.room);
      setPlayerId(res.data.playerId);
      setPlayerName(res.data.playerName);
      setPlayerCard(res.data.card);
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
      return true;
    },
    [emitAck],
  );

  const drawBall = useCallback(async () => {
    if (!room || !hostPin) return false;
    setError(null);
    const res = await emitAck<BallDrawnPayload>('host:draw', {
      roomCode: room.code,
      hostPin,
    });
    if (!res.ok) {
      setError(res.error || 'Falha ao sortear bola.');
      return false;
    }
    return true;
  }, [emitAck, hostPin, room]);

  const setPattern = useCallback(
    async (winPattern: WinPattern) => {
      if (!room || !hostPin) return false;
      setError(null);
      const res = await emitAck<RoomSnapshot>('host:set-pattern', {
        roomCode: room.code,
        hostPin,
        winPattern,
      });
      if (!res.ok) {
        setError(res.error || 'Falha ao alterar padrão.');
        return false;
      }
      return true;
    },
    [emitAck, hostPin, room],
  );

  const resetRound = useCallback(
    async (regenerateCards: boolean) => {
      if (!room || !hostPin) return false;
      setError(null);
      const res = await emitAck<RoomSnapshot>('host:reset-round', {
        roomCode: room.code,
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
    [emitAck, hostPin, room],
  );

  const toggleMark = useCallback(
    (num: number): 'marked' | 'unmarked' | 'not-drawn' => {
      if (!room || num === 0) return 'not-drawn';
      if (!room.drawnNumbers.includes(num)) {
        return 'not-drawn';
      }
      let result: 'marked' | 'unmarked' = 'marked';
      setMarkedNumbers((prev) => {
        const exists = prev.includes(num);
        result = exists ? 'unmarked' : 'marked';
        const next = exists ? prev.filter((n) => n !== num) : [...prev, num];
        if (sessionRef.current) {
          const updated: SavedSession = {
            ...sessionRef.current,
            markedNumbers: next,
            round: room.round,
          };
          sessionRef.current = updated;
          saveSession(updated);
        }
        return next;
      });
      return result;
    },
    [room],
  );

  const claimBingo = useCallback(async () => {
    const token = sessionRef.current?.playerToken;
    if (!room || !token) return { ok: false, error: 'Sessão inválida.' };
    setError(null);
    const res = await emitAck<WinnerBroadcastPayload>('player:claim-bingo', {
      roomCode: room.code,
      playerToken: token,
    });
    if (!res.ok) {
      setError(res.error || 'Cartela ainda não vencedora.');
    }
    return res;
  }, [emitAck, room]);

  const leaveRoom = useCallback(() => {
    sessionRef.current = null;
    saveSession(null);
    setRole('lobby');
    setRoom(null);
    setHostPin('');
    setPlayerId('');
    setPlayerName('');
    setPlayerCard(null);
    setMarkedNumbers([]);
    setActiveWinner(null);
    setError(null);
  }, []);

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
