import { expect, test, type Page } from '@playwright/test';
import { io as createSocketClient } from 'socket.io-client';
import type { ActionResult, BallDrawnPayload } from '../shared/protocol.js';

function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function createHostRoom(
  page: Page,
  options?: { patternLabel?: string; pin?: string },
): Promise<{ roomCode: string; hostPin: string }> {
  await page.goto('/');
  await expect(page.getByText('Servidor Realtime Conectado')).toBeVisible();

  await page.getByRole('button', { name: 'Apresentador (Telão)' }).click();
  if (options?.patternLabel) {
    await page.getByRole('button', { name: new RegExp(options.patternLabel, 'i') }).click();
  }
  const pin = options?.pin ?? '2026';
  await page.locator('#host-pin').fill(pin);
  await page.getByRole('button', { name: 'Abrir Sala no Telão 3D' }).click();

  await expect(page.getByText('Painel Geral 1–75')).toBeVisible();
  // Read the 6-char room code from the header badge
  const roomBadge = page.locator('header .font-mono.text-base').first();
  const roomCode = (await roomBadge.innerText()).trim();
  expect(roomCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

  return { roomCode, hostPin: pin };
}

async function readPlayerCardNumbers(page: Page): Promise<string[]> {
  const buttons = page.locator('section:has-text("Sua Cartela Oficial") .grid.grid-cols-5').nth(1).locator('button');
  await expect(buttons).toHaveCount(25);
  return buttons.allInnerTexts();
}

test.describe('Brintell Bingo 3D — Frontend E2E', () => {
  test('renders Lobby 3D stage, creates Host Telão room, and displays QR Code modal cleanly', async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page.getByText('BRINTELL', { exact: true })).toBeVisible();
    await expect(page.getByText('Bingo Clássico 3D')).toBeVisible();
    await expect(page.getByText('Servidor Realtime Conectado')).toBeVisible();

    // Verify 3D WebGL canvas (or graceful fallback) is rendered with real dimensions
    const stage = page.locator('[aria-label^="Palco 3D"]').first();
    await expect(stage).toBeVisible();
    const box = await stage.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(200);
    expect(box!.height).toBeGreaterThan(150);

    const { roomCode } = await createHostRoom(page, {
      patternLabel: 'Quatro Cantos',
      pin: '2026',
    });

    await expect(page.getByText('Rodada #1')).toBeVisible();
    await expect(page.getByText('0 de 75 bolas sorteadas')).toBeVisible();
    await expect(page.locator('[data-ball="1"]')).toBeVisible();
    await expect(page.locator('[data-ball="75"]')).toBeVisible();

    // Open QR Code modal and verify generated data URL image
    await page.getByRole('button', { name: 'QR Code / Convite' }).click();
    const qrImg = page.getByAltText(`QR Code da sala ${roomCode}`);
    await expect(qrImg).toBeVisible();
    const src = await qrImg.getAttribute('src');
    expect(src).toMatch(/^data:image\/png;base64,/);

    await page.getByRole('button', { name: 'Fechar' }).click();
    await expect(qrImg).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('synchronizes Host Telão and Mobile Player via QR URL, validates marks/anti-cheat, and persists across F5', async ({
    browser,
    baseURL,
  }) => {
    const hostContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const playerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });

    const hostPage = await hostContext.newPage();
    const playerPage = await playerContext.newPage();
    const hostErrors = trackPageErrors(hostPage);
    const playerErrors = trackPageErrors(playerPage);

    try {
      const { roomCode } = await createHostRoom(hostPage, {
        patternLabel: 'Linha, Coluna ou Diagonal',
        pin: '4242',
      });

      // Player scans QR code URL -> room code pre-filled automatically
      await playerPage.goto(`${baseURL}/?room=${roomCode}`);
      await expect(playerPage.getByText('Servidor Realtime Conectado')).toBeVisible();
      await expect(playerPage.locator('#join-code')).toHaveValue(roomCode);

      await playerPage.locator('#join-name').fill('Ana Brintell');
      await playerPage.getByRole('button', { name: 'Receber Cartela e Entrar' }).click();

      await expect(playerPage.getByText('Sua Cartela Oficial')).toBeVisible();
      await expect(playerPage.getByText('FREE')).toBeVisible();

      // Mobile layout sanity: no horizontal overflow
      const hasOverflow = await playerPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasOverflow).toBe(false);

      // Host sees player online in real time
      await expect(hostPage.getByText('Participantes (1 online)')).toBeVisible();
      await expect(hostPage.getByText('Ana Brintell')).toBeVisible();

      const cardBeforeReload = await readPlayerCardNumbers(playerPage);

      // Host draws a ball using keyboard shortcut Space
      await hostPage.locator('h2:has-text("Painel Geral")').click();
      await hostPage.keyboard.press('Space');

      await expect(hostPage.getByText('1 de 75 bolas sorteadas')).toBeVisible();
      // Read drawn ball label on Host and assert Player received the exact same ball
      const hostBallBadge = hostPage.locator('section .font-mono.text-lg.font-bold').first();
      const drawnLabel = (await hostBallBadge.innerText()).trim();
      expect(drawnLabel).toMatch(/^[BINGO]-\d{2}$/);
      const drawnNum = Number(drawnLabel.split('-')[1]);

      await expect(playerPage.getByText(drawnLabel).first()).toBeVisible();

      // Try clicking an undrawn cell on Player's card -> rejected with friendly toast
      const cardButtons = playerPage
        .locator('section:has-text("Sua Cartela Oficial") .grid.grid-cols-5')
        .nth(1)
        .locator('button');
      for (let i = 0; i < 25; i++) {
        if (i === 12) continue; // FREE
        const txt = (await cardButtons.nth(i).innerText()).trim();
        if (Number(txt) !== drawnNum) {
          await cardButtons.nth(i).click();
          await expect(playerPage.getByText(/ainda não foi sorteada/i)).toBeVisible();
          break;
        }
      }

      // Premature BINGO claim -> rejected by authoritative server, no winner overlay
      await playerPage.getByRole('button', { name: /BINGO!/i }).click();
      await expect(playerPage.getByText(/ainda não completou/i).first()).toBeVisible();
      await expect(hostPage.getByText('Vitória Oficial Validada')).toHaveCount(0);

      // F5 reload preserves exact 5x5 card and room membership
      await playerPage.reload();
      await expect(playerPage.getByText('Sua Cartela Oficial')).toBeVisible();
      const cardAfterReload = await readPlayerCardNumbers(playerPage);
      expect(cardAfterReload).toEqual(cardBeforeReload);
      await expect(hostPage.getByText('Participantes (1 online)')).toBeVisible();

      expect(hostErrors).toEqual([]);
      expect(playerErrors).toEqual([]);
    } finally {
      await hostContext.close();
      await playerContext.close();
    }
  });

  test('celebrates authoritative BINGO win on both Host and Player screens and resets cleanly on Nova Rodada', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const hostContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const playerContext = await browser.newContext({ viewport: { width: 430, height: 932 } });

    const hostPage = await hostContext.newPage();
    const playerPage = await playerContext.newPage();
    const hostErrors = trackPageErrors(hostPage);
    const playerErrors = trackPageErrors(playerPage);

    const helperSocket = createSocketClient(baseURL!, { transports: ['websocket'] });

    try {
      await new Promise<void>((resolve) => helperSocket.once('connect', resolve));

      const { roomCode, hostPin } = await createHostRoom(hostPage, {
        patternLabel: 'Linha, Coluna ou Diagonal',
        pin: '7777',
      });

      await playerPage.goto(`${baseURL}/?room=${roomCode}`);
      await playerPage.locator('#join-name').fill('Carlos Tech');
      await playerPage.getByRole('button', { name: 'Receber Cartela e Entrar' }).click();
      await expect(playerPage.getByText('Sua Cartela Oficial')).toBeVisible();

      // Read player's 5x5 card to know exactly when any line/column/diagonal is completed
      const cardTexts = await readPlayerCardNumbers(playerPage);
      const grid: number[][] = Array.from({ length: 5 }, (_, r) =>
        Array.from({ length: 5 }, (_, c) => {
          const idx = r * 5 + c;
          return idx === 12 ? 0 : Number(cardTexts[idx]);
        }),
      );

      // Draw via authoritative host:draw events until any line wins (middle row/col/diagonals only need 4 numbers)
      const drawn = new Set<number>();
      const hasLineWin = () => {
        for (let r = 0; r < 5; r++) {
          if (grid[r].every((n) => n === 0 || drawn.has(n))) return true;
        }
        for (let c = 0; c < 5; c++) {
          if ([0, 1, 2, 3, 4].every((r) => grid[r][c] === 0 || drawn.has(grid[r][c]))) return true;
        }
        if ([0, 1, 2, 3, 4].every((i) => grid[i][i] === 0 || drawn.has(grid[i][i]))) return true;
        if ([0, 1, 2, 3, 4].every((i) => grid[i][4 - i] === 0 || drawn.has(grid[i][4 - i]))) return true;
        return false;
      };

      while (!hasLineWin()) {
        const res = await new Promise<ActionResult<BallDrawnPayload>>((resolve) => {
          helperSocket.emit('host:draw', { roomCode, hostPin }, resolve);
        });
        expect(res.ok).toBe(true);
        drawn.add(res.data!.ball);
      }

      // Player's BINGO CTA turns into winning call-to-action
      const winBtn = playerPage.getByRole('button', { name: /GRITAR BINGO AGORA!/i });
      await expect(winBtn).toBeVisible();
      await winBtn.click();

      // Both Host Telão and Player see the official synchronized WinnerOverlay
      await expect(hostPage.getByText('Vitória Oficial Validada • Brintell')).toBeVisible();
      await expect(hostPage.getByText('Parabéns, Carlos Tech!')).toBeVisible();
      await expect(playerPage.getByText('Vitória Oficial Validada • Brintell')).toBeVisible();

      // Host starts a new round directly from the celebration overlay
      await hostPage.getByRole('button', { name: 'Iniciar Nova Rodada' }).click();

      await expect(hostPage.getByText('Vitória Oficial Validada • Brintell')).toBeHidden();
      await expect(playerPage.getByText('Vitória Oficial Validada • Brintell')).toBeHidden();
      await expect(hostPage.getByText('Rodada #2')).toBeVisible();
      await expect(hostPage.getByText('0 de 75 bolas sorteadas')).toBeVisible();
      await expect(playerPage.getByText(/Rodada #2/)).toBeVisible();

      expect(hostErrors).toEqual([]);
      expect(playerErrors).toEqual([]);
    } finally {
      helperSocket.disconnect();
      await hostContext.close();
      await playerContext.close();
    }
  });

  test('cleanly leaves a room without ghost broadcasts and lets QR ?room= override stale sessions', async ({
    browser,
    baseURL,
  }) => {
    const hostContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const playerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });

    const hostPage = await hostContext.newPage();
    const playerPage = await playerContext.newPage();

    try {
      const roomA = await createHostRoom(hostPage, { pin: '1111' });

      await playerPage.goto(`${baseURL}/?room=${roomA.roomCode}`);
      await playerPage.locator('#join-name').fill('Bruno QA');
      await playerPage.getByRole('button', { name: 'Receber Cartela e Entrar' }).click();
      await expect(hostPage.getByText('Participantes (1 online)')).toBeVisible();

      // Leave Room A -> Host updates to 0 online immediately and Player returns to Lobby
      await playerPage.getByRole('button', { name: 'Sair' }).click();
      await expect(playerPage.getByRole('button', { name: 'Receber Cartela e Entrar' })).toBeVisible();
      await expect(hostPage.getByText('Participantes (0 online)')).toBeVisible();

      // Re-join Room A to store a valid localStorage session, then open QR URL for a brand-new Room B
      await playerPage.locator('#join-code').fill(roomA.roomCode);
      await playerPage.locator('#join-name').fill('Bruno QA');
      await playerPage.getByRole('button', { name: 'Receber Cartela e Entrar' }).click();
      await expect(playerPage.getByText('Sua Cartela Oficial')).toBeVisible();

      // Close Host A tab before spinning up Host B to avoid 3 simultaneous CPU WebGL contexts
      await hostPage.close();

      // Host creates Room B in an independent browser context (separate localStorage)
      const hostContextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const hostPageB = await hostContextB.newPage();
        const roomB = await createHostRoom(hostPageB, { pin: '2222' });

        // Scanning Room B's QR URL must open Lobby pre-filled with Room B (NOT hijack back into Room A)
        await playerPage.goto(`${baseURL}/?room=${roomB.roomCode}`);
        await expect(playerPage.locator('#join-code')).toHaveValue(roomB.roomCode);
        await expect(playerPage.getByRole('button', { name: 'Receber Cartela e Entrar' })).toBeVisible();
      } finally {
        await hostContextB.close();
      }
    } finally {
      await hostContext.close();
      await playerContext.close();
    }
  });
});
