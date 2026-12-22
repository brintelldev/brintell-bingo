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
  await expect(page.getByText('Servidor conectado')).toBeVisible();

  await page.getByRole('button', { name: 'Abrir telão' }).click();
  if (options?.patternLabel) {
    await page.getByRole('button', { name: new RegExp(options.patternLabel, 'i') }).click();
  }
  const pin = options?.pin ?? '2026';
  await page.locator('#host-pin').fill(pin);
  await page.getByRole('button', { name: 'Abrir sala no telão' }).click();

  await expect(page.getByText('Quadro 1–75')).toBeVisible();
  const roomCode = (await page.getByTestId('room-code').innerText()).trim();
  expect(roomCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

  return { roomCode, hostPin: pin };
}

async function readPlayerCardNumbers(page: Page): Promise<string[]> {
  const buttons = page.getByTestId('player-card-grid').locator('button');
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

    await expect(page.getByText('Brintell', { exact: true })).toBeVisible();
    await expect(page.getByText('Bingo de confraternização')).toBeVisible();
    await expect(page.getByText('Servidor conectado')).toBeVisible();

    const stage = page.locator('[aria-label^="Palco 3D"]').first();
    await expect(stage).toBeVisible();
    const box = await stage.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(200);
    expect(box!.height).toBeGreaterThan(150);

    const { roomCode } = await createHostRoom(page, {
      patternLabel: 'Quatro cantos',
      pin: '2026',
    });

    await expect(page.getByText('Rodada 1')).toBeVisible();

    // O PIN não pode aparecer na projeção sem o apresentador pedir
    await expect(page.getByText('2026')).toHaveCount(0);
    await page.getByRole('button', { name: 'Mostrar PIN' }).click();
    await expect(page.getByText('PIN 2026')).toBeVisible();
    await page.getByRole('button', { name: 'Ocultar PIN' }).click();
    await expect(page.getByText('2026')).toHaveCount(0);
    await expect(page.getByText('0 de 75 bolas sorteadas')).toBeVisible();
    await expect(page.locator('[data-ball="1"]')).toBeVisible();
    await expect(page.locator('[data-ball="75"]')).toBeVisible();

    await page.getByRole('button', { name: 'QR Code' }).click();
    const qrImg = page.getByAltText(`QR Code da sala ${roomCode}`);
    await expect(qrImg).toBeVisible();
    const src = await qrImg.getAttribute('src');
    expect(src).toMatch(/^data:image\/png;base64,/);

    await page.getByRole('button', { name: 'Fechar' }).last().click();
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
        patternLabel: 'Linha, coluna ou diagonal',
        pin: '4242',
      });

      await playerPage.goto(`${baseURL}/?room=${roomCode}`);
      await expect(playerPage.getByText('Servidor conectado')).toBeVisible();
      await expect(playerPage.locator('#join-code')).toHaveValue(roomCode);

      await playerPage.locator('#join-name').fill('Ana Brintell');
      await playerPage.getByRole('button', { name: 'Receber cartela e entrar' }).click();

      await expect(playerPage.getByText('Sua cartela')).toBeVisible();
      await expect(playerPage.getByText('FREE')).toBeVisible();

      const hasOverflow = await playerPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasOverflow).toBe(false);

      await expect(hostPage.getByText('Participantes (1 online)')).toBeVisible();
      await expect(hostPage.getByText('Ana Brintell')).toBeVisible();

      const cardBeforeReload = await readPlayerCardNumbers(playerPage);

      // Host draws via Space shortcut
      await hostPage.locator('h2:has-text("Quadro 1–75")').click();
      await hostPage.keyboard.press('Space');

      await expect(hostPage.getByText('1 de 75 bolas sorteadas')).toBeVisible();
      const drawnLabel = (await hostPage.getByTestId('host-current-ball').innerText()).trim();
      expect(drawnLabel).toMatch(/^[BINGO]-\d{2}$/);
      const drawnNum = Number(drawnLabel.split('-')[1]);

      await expect(playerPage.getByTestId('player-current-ball')).toHaveText(drawnLabel);

      // Clicking undrawn cell shows feedback
      const cardButtons = playerPage.getByTestId('player-card-grid').locator('button');
      for (let i = 0; i < 25; i++) {
        if (i === 12) continue;
        const txt = (await cardButtons.nth(i).innerText()).trim();
        if (Number(txt) !== drawnNum) {
          await cardButtons.nth(i).click();
          await expect(playerPage.getByText(/ainda não foi sorteada/i)).toBeVisible();
          break;
        }
      }

      // Premature BINGO claim rejected authoritatively
      await playerPage.getByRole('button', { name: /Gritar Bingo/i }).click();
      await expect(playerPage.getByText(/ainda não completou/i).first()).toBeVisible();
      await expect(hostPage.getByRole('dialog')).toHaveCount(0);

      // F5 reload preserves exact 5x5 card
      await playerPage.reload();
      await expect(playerPage.getByText('Sua cartela')).toBeVisible();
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
        patternLabel: 'Linha, coluna ou diagonal',
        pin: '7777',
      });

      await playerPage.goto(`${baseURL}/?room=${roomCode}`);
      await playerPage.locator('#join-name').fill('Carlos Tech');
      await playerPage.getByRole('button', { name: 'Receber cartela e entrar' }).click();
      await expect(playerPage.getByText('Sua cartela')).toBeVisible();

      const cardTexts = await readPlayerCardNumbers(playerPage);
      const grid: number[][] = Array.from({ length: 5 }, (_, r) =>
        Array.from({ length: 5 }, (_, c) => {
          const idx = r * 5 + c;
          return idx === 12 ? 0 : Number(cardTexts[idx]);
        }),
      );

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

      const winBtn = playerPage.getByRole('button', { name: 'Gritar Bingo agora' });
      await expect(winBtn).toBeVisible();
      await winBtn.click();

      await expect(hostPage.getByRole('heading', { name: 'Bingo validado' })).toBeVisible();
      await expect(hostPage.getByText('Parabéns, Carlos Tech!')).toBeVisible();
      await expect(playerPage.getByRole('heading', { name: 'Bingo validado' })).toBeVisible();

      await hostPage.getByRole('button', { name: 'Iniciar nova rodada' }).click();

      await expect(hostPage.getByRole('dialog')).toHaveCount(0);
      await expect(playerPage.getByRole('dialog')).toHaveCount(0);
      await expect(hostPage.getByText('Rodada 2')).toBeVisible();
      await expect(hostPage.getByText('0 de 75 bolas sorteadas')).toBeVisible();
      await expect(playerPage.getByText('Rodada 2')).toBeVisible();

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
      await playerPage.getByRole('button', { name: 'Receber cartela e entrar' }).click();
      await expect(hostPage.getByText('Participantes (1 online)')).toBeVisible();

      await playerPage.getByRole('button', { name: 'Sair' }).click();
      await expect(playerPage.getByRole('button', { name: 'Receber cartela e entrar' })).toBeVisible();
      await expect(hostPage.getByText('Participantes (0 online)')).toBeVisible();

      await playerPage.locator('#join-code').fill(roomA.roomCode);
      await playerPage.locator('#join-name').fill('Bruno QA');
      await playerPage.getByRole('button', { name: 'Receber cartela e entrar' }).click();
      await expect(playerPage.getByText('Sua cartela')).toBeVisible();

      await hostPage.close();

      const hostContextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const hostPageB = await hostContextB.newPage();
        const roomB = await createHostRoom(hostPageB, { pin: '2222' });

        await playerPage.goto(`${baseURL}/?room=${roomB.roomCode}`);
        await expect(playerPage.locator('#join-code')).toHaveValue(roomB.roomCode);
        await expect(playerPage.getByRole('button', { name: 'Receber cartela e entrar' })).toBeVisible();
      } finally {
        await hostContextB.close();
      }
    } finally {
      await hostContext.close();
      await playerContext.close();
    }
  });

  test('leaving and rejoining the same room keeps the same card', async ({ browser, baseURL }) => {
    const hostContext = await browser.newContext();
    const playerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const { roomCode } = await createHostRoom(await hostContext.newPage());
      const playerPage = await playerContext.newPage();
      const join = async () => {
        await playerPage.goto(`${baseURL}/?room=${roomCode}`);
        await playerPage.locator('#join-name').fill('Ana');
        await playerPage.getByRole('button', { name: 'Receber cartela e entrar' }).click();
        await expect(playerPage.getByText('Sua cartela')).toBeVisible();
        return readPlayerCardNumbers(playerPage);
      };
      const first = await join();
      await playerPage.getByRole('button', { name: 'Sair' }).click();
      expect(await join()).toEqual(first);
    } finally {
      await hostContext.close();
      await playerContext.close();
    }
  });
});
