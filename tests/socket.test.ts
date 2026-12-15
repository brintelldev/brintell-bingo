import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type {
  ActionResult,
  BallDrawnPayload,
  CreateRoomResponse,
  JoinRoomResponse,
  RoomSnapshot,
  WinnerBroadcastPayload,
} from '../shared/protocol.js';
import { createAppServer } from '../server/index.js';

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<ActionResult<T>> {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res: ActionResult<T>) => resolve(res));
  });
}

function waitForEvent<T>(socket: Socket, event: string): Promise<T> {
  return new Promise((resolve) => {
    socket.once(event, (payload: T) => resolve(payload));
  });
}

describe('server/socket authoritative multiplayer flows', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function setupServerAndClients() {
    const appServer = createAppServer({ dbPath: ':memory:' });
    await new Promise<void>((resolve) => appServer.httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = appServer.httpServer.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    const sockets: Socket[] = [];
    const connect = async () => {
      const s = createClient(baseUrl, { transports: ['websocket'] });
      sockets.push(s);
      await new Promise<void>((resolve) => s.once('connect', resolve));
      return s;
    };

    cleanups.push(async () => {
      for (const s of sockets) s.disconnect();
      await new Promise<void>((resolve) => appServer.io.close(() => resolve()));
      appServer.store.close();
    });

    return { appServer, baseUrl, connect };
  }

  it('creates room, preserves card on player reconnect, and rejects false bingo claims', async () => {
    const { connect } = await setupServerAndClients();
    const host = await connect();
    const player = await connect();

    const created = await emitAck<CreateRoomResponse>(host, 'room:create', {
      winPattern: 'line',
      hostPin: '4321',
    });
    expect(created.ok).toBe(true);
    const roomCode = created.data!.room.code;

    const joined = await emitAck<JoinRoomResponse>(player, 'room:join', {
      roomCode,
      name: 'Mariana',
    });
    expect(joined.ok).toBe(true);
    const { playerToken, card } = joined.data!;
    expect(card[2][2]).toBe(0);

    // Reconnect with same token -> identical card, no duplicate player (Review Focus #2)
    player.disconnect();
    const playerReconnected = await connect();
    const rejoined = await emitAck<JoinRoomResponse>(playerReconnected, 'room:join', {
      roomCode,
      name: 'Mariana',
      playerToken,
    });
    expect(rejoined.ok).toBe(true);
    expect(rejoined.data!.card).toEqual(card);
    expect(rejoined.data!.room.players).toHaveLength(1);

    // False bingo claim before any draws must be rejected (Review Focus #3)
    const falseClaim = await emitAck(playerReconnected, 'player:claim-bingo', {
      roomCode,
      playerToken,
    });
    expect(falseClaim.ok).toBe(false);
    expect(falseClaim.error).toMatch(/ainda não completou/i);
  });

  it('draws balls cleanly up to 75, validates real bingo, and resets rounds atomically', async () => {
    const { appServer, connect } = await setupServerAndClients();
    const host = await connect();
    const player = await connect();

    const created = await emitAck<CreateRoomResponse>(host, 'room:create', {
      winPattern: 'four_corners',
      hostPin: '9999',
    });
    const roomCode = created.data!.room.code;

    const joined = await emitAck<JoinRoomResponse>(player, 'room:join', {
      roomCode,
      name: 'Rafael',
    });
    const { playerToken, card } = joined.data!;

    // Draw first ball and verify both host and player receive broadcast
    const playerBallPromise = waitForEvent<BallDrawnPayload>(player, 'ball:drawn');
    const drawRes = await emitAck<BallDrawnPayload>(host, 'host:draw', {
      roomCode,
      hostPin: '9999',
    });
    expect(drawRes.ok).toBe(true);
    const receivedByPlayer = await playerBallPromise;
    expect(receivedByPlayer.ball).toBe(drawRes.data!.ball);

    // Seed remaining corner numbers in store to test authoritative server-side win
    const corners = [card[0][0], card[0][4], card[4][0], card[4][4]];
    for (const num of corners) {
      appServer.store.appendDrawnNumber(roomCode, num);
    }

    const hostWinnerPromise = waitForEvent<WinnerBroadcastPayload>(host, 'bingo:winner');
    const claimRes = await emitAck<WinnerBroadcastPayload>(player, 'player:claim-bingo', {
      roomCode,
      playerToken,
    });
    expect(claimRes.ok).toBe(true);
    const winnerEvent = await hostWinnerPromise;
    expect(winnerEvent.winner.playerName).toBe('Rafael');
    expect(winnerEvent.winner.winningCells).toEqual([
      [0, 0],
      [0, 4],
      [4, 0],
      [4, 4],
    ]);

    // Reset round clears drawn numbers and winners atomically (Review Focus #4)
    const statePromise = waitForEvent<RoomSnapshot>(player, 'room:state');
    const resetRes = await emitAck<RoomSnapshot>(host, 'host:reset-round', {
      roomCode,
      hostPin: '9999',
      regenerateCards: true,
    });
    expect(resetRes.ok).toBe(true);
    const updatedRoom = await statePromise;
    expect(updatedRoom.drawnNumbers).toEqual([]);
    expect(updatedRoom.winners).toEqual([]);
    expect(updatedRoom.round).toBe(2);

    // Exhaust all 75 balls -> 76th draw returns clean error (Review Focus #1)
    for (let n = 1; n <= 75; n++) {
      appServer.store.appendDrawnNumber(roomCode, n);
    }
    const exhausted = await emitAck<BallDrawnPayload>(host, 'host:draw', {
      roomCode,
      hostPin: '9999',
    });
    expect(exhausted.ok).toBe(false);
    expect(exhausted.error).toMatch(/75 bolas/i);
  });

  it('removes player presence and stops old room broadcasts on room:leave', async () => {
    const { connect } = await setupServerAndClients();
    const host = await connect();
    const player = await connect();

    const created = await emitAck<CreateRoomResponse>(host, 'room:create', {
      winPattern: 'line',
      hostPin: '1111',
    });
    const roomCode = created.data!.room.code;

    const joined = await emitAck<JoinRoomResponse>(player, 'room:join', {
      roomCode,
      name: 'Lucas',
    });
    expect(joined.data!.room.players[0].connected).toBe(true);

    const hostStateAfterLeave = waitForEvent<RoomSnapshot>(host, 'room:state');
    const leaveRes = await emitAck(player, 'room:leave');
    expect(leaveRes.ok).toBe(true);

    const afterLeave = await hostStateAfterLeave;
    expect(afterLeave.players[0].connected).toBe(false);

    // Drawing in the old room must not reach the departed socket
    let receivedOldBall = false;
    player.once('ball:drawn', () => {
      receivedOldBall = true;
    });
    await emitAck<BallDrawnPayload>(host, 'host:draw', {
      roomCode,
      hostPin: '1111',
    });
    await new Promise((r) => setTimeout(r, 40));
    expect(receivedOldBall).toBe(false);
  });
});
