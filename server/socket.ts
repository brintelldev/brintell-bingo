import { randomInt, randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  checkWin,
  countMissingToWin,
  generateCard,
  generateRoomCode,
} from '../shared/bingo.js';
import { PIN_LOCKED_ERROR } from '../shared/protocol.js';
import type {
  ActionResult,
  BallDrawnPayload,
  CreateRoomResponse,
  JoinRoomResponse,
  RoomSnapshot,
  WinPattern,
  WinnerBroadcastPayload,
  WinnerRecord,
} from '../shared/protocol.js';
import type { SqliteRoomStore } from './db.js';

const VALID_PATTERNS: readonly WinPattern[] = ['line', 'four_corners', 'full_house'];

interface SocketIdentity {
  roomCode: string;
  playerId: string;
  token: string;
}

function isValidPattern(value: unknown): value is WinPattern {
  return typeof value === 'string' && VALID_PATTERNS.includes(value as WinPattern);
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 28);
}

const MAX_PLAYERS_PER_ROOM = 100;
const MAX_ROOMS_PER_HOUR = 10;

function sanitizePin(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw).trim().slice(0, 12);
}

export function attachBingoSocket(io: Server, store: SqliteRoomStore): void {
  const socketIdentity = new Map<string, SocketIdentity>();
  const connectedPlayerSockets = new Map<string, Set<string>>();
  const drawingLocks = new Set<string>();
  // ponytail: contador em memória por sala (zera no restart); por IP exigiria confiar no proxy
  const pinGuesses = new Map<string, { failures: number; lockedUntil: number }>();

  function getConnectedPlayerIds(roomCode: string): Set<string> {
    const ids = new Set<string>();
    for (const identity of socketIdentity.values()) {
      if (identity.roomCode === roomCode) {
        ids.add(identity.playerId);
      }
    }
    return ids;
  }

  function buildSnapshot(roomCode: string): RoomSnapshot | null {
    const room = store.getRoom(roomCode);
    if (!room) return null;

    const connectedIds = getConnectedPlayerIds(room.code);
    const players = store.listPlayers(room.code).map((player) => ({
      id: player.id,
      name: player.name,
      connected: connectedIds.has(player.id),
      missingToWin: countMissingToWin(player.card, room.drawnNumbers, room.winPattern),
      eligible: room.round >= player.eligibleRound,
    }));

    const winners = store.listWinners(room.code);
    const currentBall =
      room.drawnNumbers.length > 0
        ? room.drawnNumbers[room.drawnNumbers.length - 1]
        : null;

    return {
      code: room.code,
      status: room.status,
      winPattern: room.winPattern,
      drawnNumbers: room.drawnNumbers,
      currentBall,
      players,
      winners,
      round: room.round,
    };
  }

  // ponytail: contador em memória por endereço (zera no restart e não expira entradas antigas)
  const roomsCreated = new Map<string, number[]>();

  function allowRoomCreation(socket: Socket): boolean {
    // X-Real-IP é sobrescrito pelo nginx; o container só escuta em 127.0.0.1
    const ip = String(socket.handshake.headers['x-real-ip'] || socket.handshake.address);
    const recent = (roomsCreated.get(ip) ?? []).filter((t) => Date.now() - t < 3_600_000);
    const allowed = recent.length < MAX_ROOMS_PER_HOUR;
    if (allowed) recent.push(Date.now());
    roomsCreated.set(ip, recent);
    return allowed;
  }

  function trackPlayerSocket(socket: Socket, identity: SocketIdentity): void {
    const previous = socketIdentity.get(socket.id);
    if (previous) {
      const prevSet = connectedPlayerSockets.get(previous.playerId);
      prevSet?.delete(socket.id);
      if (prevSet && prevSet.size === 0) {
        connectedPlayerSockets.delete(previous.playerId);
      }
    }
    socketIdentity.set(socket.id, identity);
    let set = connectedPlayerSockets.get(identity.playerId);
    if (!set) {
      set = new Set();
      connectedPlayerSockets.set(identity.playerId, set);
    }
    set.add(socket.id);
  }

  function untrackSocket(socket: Socket): string | null {
    const identity = socketIdentity.get(socket.id);
    if (!identity) return null;
    socketIdentity.delete(socket.id);
    const set = connectedPlayerSockets.get(identity.playerId);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) connectedPlayerSockets.delete(identity.playerId);
    }
    return identity.roomCode;
  }

  function leaveCurrentRooms(socket: Socket): void {
    const previousRoom = untrackSocket(socket);
    for (const roomName of socket.rooms) {
      if (roomName !== socket.id) {
        socket.leave(roomName);
      }
    }
    if (previousRoom) {
      const snapshot = buildSnapshot(previousRoom);
      if (snapshot) {
        io.to(previousRoom).emit('room:state', snapshot);
      }
    }
  }

  function verifyHost(socket: Socket, roomCodeRaw: unknown, hostPinRaw: unknown) {
    if (typeof roomCodeRaw !== 'string') {
      return { ok: false as const, error: 'Código da sala inválido.' };
    }
    const room = store.getRoom(roomCodeRaw);
    if (!room) {
      return { ok: false as const, error: 'Sala não encontrada.' };
    }
    const guesses = pinGuesses.get(room.code) ?? { failures: 0, lockedUntil: 0 };
    // Quem já provou o PIN nesta conexão não é travado: o telão continua sorteando durante um ataque
    if (socket.data.hostOf !== room.code && guesses.lockedUntil > Date.now()) {
      return { ok: false as const, error: PIN_LOCKED_ERROR };
    }
    const pin = sanitizePin(hostPinRaw);
    if (!pin || pin !== room.hostPin) {
      if (++guesses.failures >= 10) {
        guesses.failures = 0;
        guesses.lockedUntil = Date.now() + 60_000;
      }
      pinGuesses.set(room.code, guesses);
      return { ok: false as const, error: 'PIN do apresentador inválido.' };
    }
    socket.data.hostOf = room.code;
    return { ok: true as const, room };
  }

  io.on('connection', (socket) => {
    // Todo evento é (payload, ack?): descarta ack que não seja função, senão o processo cai
    socket.use((packet, next) => {
      if (packet.length > 2 && typeof packet[2] !== 'function') packet.splice(2);
      next();
    });

    socket.on(
      'room:create',
      (
        payload: { winPattern?: WinPattern; hostPin?: string } | undefined,
        ack?: (res: ActionResult<CreateRoomResponse>) => void,
      ) => {
        const winPattern: WinPattern = isValidPattern(payload?.winPattern)
          ? payload.winPattern
          : 'line';
        const hostPin =
          sanitizePin(payload?.hostPin) || String(randomInt(1000, 10000));

        let code = generateRoomCode(() => randomInt(0, 1_000_000) / 1_000_000);
        for (let attempt = 0; attempt < 10 && store.getRoom(code); attempt++) {
          code = generateRoomCode(() => randomInt(0, 1_000_000) / 1_000_000);
        }

        if (!allowRoomCreation(socket)) {
          ack?.({ ok: false, error: 'Muitas salas criadas a partir desta rede. Tente de novo em uma hora.' });
          return;
        }

        leaveCurrentRooms(socket);
        store.createRoom(code, hostPin, winPattern);
        socket.join(code);
        socket.data.hostOf = code;
        const snapshot = buildSnapshot(code)!;

        ack?.({ ok: true, data: { room: snapshot, hostPin } });
      },
    );

    socket.on(
      'host:auth',
      (
        payload: { roomCode?: string; hostPin?: string } | undefined,
        ack?: (res: ActionResult<RoomSnapshot>) => void,
      ) => {
        const auth = verifyHost(socket, payload?.roomCode, payload?.hostPin);
        if (!auth.ok) {
          ack?.({ ok: false, error: auth.error });
          return;
        }
        leaveCurrentRooms(socket);
        socket.join(auth.room.code);
        ack?.({ ok: true, data: buildSnapshot(auth.room.code)! });
      },
    );

    socket.on(
      'room:join',
      (
        payload: { roomCode?: string; name?: string; playerToken?: string } | undefined,
        ack?: (res: ActionResult<JoinRoomResponse>) => void,
      ) => {
        const roomCode =
          typeof payload?.roomCode === 'string'
            ? payload.roomCode.trim().toUpperCase()
            : '';
        const name = sanitizeName(payload?.name);

        if (!roomCode) {
          ack?.({ ok: false, error: 'Informe o código da sala.' });
          return;
        }
        if (name.length < 2) {
          ack?.({ ok: false, error: 'Informe seu nome (mínimo 2 caracteres).' });
          return;
        }

        const room = store.getRoom(roomCode);
        if (!room) {
          ack?.({ ok: false, error: 'Sala não encontrada. Confira o código com o apresentador.' });
          return;
        }

        const sent = typeof payload?.playerToken === 'string' ? payload.playerToken.trim() : '';
        const token = sent && sent.length <= 64 ? sent : randomUUID();

        if (
          !store.getPlayerByToken(room.code, token) &&
          store.listPlayers(room.code).length >= MAX_PLAYERS_PER_ROOM
        ) {
          ack?.({ ok: false, error: `Sala cheia (${MAX_PLAYERS_PER_ROOM} participantes).` });
          return;
        }

        const card = generateCard(() => randomInt(0, 1_000_000) / 1_000_000);
        const player = store.upsertPlayer(room.code, token, name, card);

        leaveCurrentRooms(socket);
        socket.join(room.code);
        trackPlayerSocket(socket, {
          roomCode: room.code,
          playerId: player.id,
          token: player.token,
        });

        const snapshot = buildSnapshot(room.code)!;
        io.to(room.code).emit('room:state', snapshot);

        ack?.({
          ok: true,
          data: {
            room: snapshot,
            playerId: player.id,
            playerToken: player.token,
            playerName: player.name,
            card: player.card,
          },
        });
      },
    );

    socket.on(
      'host:draw',
      (
        payload: { roomCode?: string; hostPin?: string } | undefined,
        ack?: (res: ActionResult<BallDrawnPayload>) => void,
      ) => {
        const auth = verifyHost(socket, payload?.roomCode, payload?.hostPin);
        if (!auth.ok) {
          ack?.({ ok: false, error: auth.error });
          return;
        }

        const code = auth.room.code;
        if (drawingLocks.has(code)) {
          ack?.({ ok: false, error: 'Sorteio já em andamento.' });
          return;
        }

        drawingLocks.add(code);
        try {
          const freshRoom = store.getRoom(code);
          if (!freshRoom) {
            ack?.({ ok: false, error: 'Sala não encontrada.' });
            return;
          }

          const drawnSet = new Set(freshRoom.drawnNumbers);
          const remaining: number[] = [];
          for (let n = 1; n <= 75; n++) {
            if (!drawnSet.has(n)) remaining.push(n);
          }

          if (remaining.length === 0) {
            ack?.({ ok: false, error: 'Todas as 75 bolas já foram sorteadas nesta rodada.' });
            return;
          }

          const ball = remaining[randomInt(0, remaining.length)];
          store.appendDrawnNumber(code, ball);

          const snapshot = buildSnapshot(code)!;
          const eventPayload: BallDrawnPayload = { room: snapshot, ball };
          io.to(code).emit('ball:drawn', eventPayload);
          ack?.({ ok: true, data: eventPayload });
        } finally {
          drawingLocks.delete(code);
        }
      },
    );

    socket.on(
      'host:set-pattern',
      (
        payload: { roomCode?: string; hostPin?: string; winPattern?: WinPattern } | undefined,
        ack?: (res: ActionResult<RoomSnapshot>) => void,
      ) => {
        const auth = verifyHost(socket, payload?.roomCode, payload?.hostPin);
        if (!auth.ok) {
          ack?.({ ok: false, error: auth.error });
          return;
        }
        if (!isValidPattern(payload?.winPattern)) {
          ack?.({ ok: false, error: 'Padrão de vitória inválido.' });
          return;
        }

        store.updateRoomPattern(auth.room.code, payload.winPattern);
        const snapshot = buildSnapshot(auth.room.code)!;
        io.to(auth.room.code).emit('room:state', snapshot);
        ack?.({ ok: true, data: snapshot });
      },
    );

    socket.on(
      'host:reset-round',
      (
        payload:
          | { roomCode?: string; hostPin?: string; regenerateCards?: boolean }
          | undefined,
        ack?: (res: ActionResult<RoomSnapshot>) => void,
      ) => {
        const auth = verifyHost(socket, payload?.roomCode, payload?.hostPin);
        if (!auth.ok) {
          ack?.({ ok: false, error: auth.error });
          return;
        }

        const shouldRegenerate = Boolean(payload?.regenerateCards);
        store.resetRound(
          auth.room.code,
          shouldRegenerate
            ? () => generateCard(() => randomInt(0, 1_000_000) / 1_000_000)
            : undefined,
        );

        if (shouldRegenerate) {
          const players = store.listPlayers(auth.room.code);
          for (const player of players) {
            const sockets = connectedPlayerSockets.get(player.id);
            if (!sockets) continue;
            for (const sid of sockets) {
              io.to(sid).emit('player:card-updated', { card: player.card });
            }
          }
        }

        const snapshot = buildSnapshot(auth.room.code)!;
        io.to(auth.room.code).emit('room:state', snapshot);
        ack?.({ ok: true, data: snapshot });
      },
    );

    socket.on(
      'player:claim-bingo',
      (
        payload: { roomCode?: string; playerToken?: string } | undefined,
        ack?: (res: ActionResult<WinnerBroadcastPayload>) => void,
      ) => {
        const roomCode =
          typeof payload?.roomCode === 'string'
            ? payload.roomCode.trim().toUpperCase()
            : '';
        const token =
          typeof payload?.playerToken === 'string' ? payload.playerToken.trim() : '';

        const room = store.getRoom(roomCode);
        if (!room) {
          ack?.({ ok: false, error: 'Sala não encontrada.' });
          return;
        }

        const player = store.getPlayerByToken(room.code, token);
        if (!player) {
          ack?.({ ok: false, error: 'Jogador não registrado nesta sala.' });
          return;
        }

        if (room.round < player.eligibleRound) {
          ack?.({ ok: false, error: 'Sua cartela entrou com a rodada em andamento e vale a partir da próxima rodada.' });
          return;
        }

        const result = checkWin(player.card, room.drawnNumbers, room.winPattern);
        if (!result.won) {
          const missing = countMissingToWin(player.card, room.drawnNumbers, room.winPattern);
          ack?.({
            ok: false,
            error: `Sua cartela ainda não completou o padrão atual (falta${missing === 1 ? '' : 'm'} ${missing}).`,
          });
          return;
        }

        const winner: WinnerRecord = {
          playerId: player.id,
          playerName: player.name,
          pattern: room.winPattern,
          winningCells: result.winningCells,
          claimedAt: new Date().toISOString(),
        };

        const inserted = store.addWinner(room.code, winner);
        if (!inserted) {
          ack?.({ ok: false, error: 'Seu BINGO já foi registrado nesta rodada!' });
          return;
        }

        const snapshot = buildSnapshot(room.code)!;
        const broadcast: WinnerBroadcastPayload = { room: snapshot, winner };
        io.to(room.code).emit('bingo:winner', broadcast);
        ack?.({ ok: true, data: broadcast });
      },
    );

    socket.on('room:leave', (_payload: unknown, ack?: (res: ActionResult) => void) => {
      leaveCurrentRooms(socket);
      ack?.({ ok: true });
    });

    socket.on('disconnect', () => {
      const roomCode = untrackSocket(socket);
      if (roomCode) {
        const snapshot = buildSnapshot(roomCode);
        if (snapshot) {
          io.to(roomCode).emit('room:state', snapshot);
        }
      }
    });
  });
}
