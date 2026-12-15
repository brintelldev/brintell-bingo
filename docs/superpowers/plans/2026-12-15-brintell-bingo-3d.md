# Brintell Bingo 3D Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir uma aplicação web multiplayer em tempo real de Bingo Clássico (1–75) com palco 3D em Three.js, animações GSAP, identidade visual inspirada na Brintell e deploy containerizado pronto para VPS com SQLite nativo.

**Architecture:** Aplicação TypeScript única contendo motor de regras compartilhado (`shared/`), servidor autoritativo Express + Socket.IO + `node:sqlite` (`server/`) que também serve o SPA em produção, e frontend React + Tailwind + Three.js + GSAP (`src/`) com visões dedicadas para Apresentador (Telão 16:9) e Participante (Mobile-first).

**Tech Stack:** Node.js 24 (`node:sqlite`, `node:crypto`), TypeScript, Express, Socket.IO, React 19, Vite, Tailwind CSS v4, Three.js, GSAP, `qrcode`, Vitest, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-15-brintell-bingo-3d-design.md`

## Global Constraints

- Modalidade estritamente **Bingo Clássico 1–75** (`B: 1–15`, `I: 16–30`, `N: 31–45` com `[2][2] = 0` FREE, `G: 46–60`, `O: 61–75`).
- Node.js `>=24.0.0` (binário local em `/Users/caiocouto/.nvm/versions/node/v24.15.0/bin`); persistência via `node:sqlite` (`DatabaseSync`) sem drivers C++ externos.
- Regras **Ponytail** obrigatórias: usar APIs nativas (`node:sqlite`, `node:crypto`, Web Audio API, `CanvasTexture`), evitar abstrações ociosas e manter arquivos focados com responsabilidade única.
- Identidade visual inspirada na **Brintell** (*"Brintell • Confraternização"*, *"Do dado à decisão"*) com tokens CSS em `src/styles/brintell.css` (`#060913`, `#0D1426`, `#2563EB`, `#00D4FF`, `#7C3AED`, `#F59E0B`).
- Validação de vitória (`player:claim-bingo`) é **sempre autoritativa no servidor** contra `drawnNumbers` persistidos.
- Zero vazamento WebGL: toda cena Three.js deve liberar geometrias, materiais, texturas e renderer no `dispose()`.

## Review Focus

1. **Duplo-clique no sorteio ou sala com 75 bolas esgotadas:** `host:draw` após 75 bolas retorna erro controlado sem mutar o banco; chamadas simultâneas não duplicam números (testado na Task 3).
2. **Reconexão do jogador após F5 / queda de Wi-Fi:** `room:join` com `playerToken` existente devolve exatamente a mesma cartela 5x5 e não cria jogador duplicado na lista de presença (testado na Task 3).
3. **Tentativa de Bingo falso (trapaça ou erro):** `player:claim-bingo` com números ainda não sorteados é rejeitado com `bingo:invalid` apenas para o solicitante e não grava vencedor (testado na Task 3).
4. **Reset de rodada limpa estado atomicamente:** `host:reset-round` zera `drawnNumbers` e `winners` no SQLite, regenera cartelas quando solicitado e sincroniza snapshot atualizado para todos os clientes conectados (testado na Task 3).
5. **Dispositivo sem WebGL ou redimensionamento/unmount:** `BingoStage3D` captura falha de criação de contexto WebGL retornando estado `webglSupported: false` para fallback visual sem quebrar a página, e `dispose()` limpa listeners/RAF (testado na Task 4).

---

## File Map

| Arquivo | Responsabilidade |
| :--- | :--- |
| `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html` | Configuração do projeto TypeScript, Vite, Tailwind v4 e Vitest |
| `PONYTAIL.md` | Regras de minimalismo pragmático (Decision Ladder) aplicadas ao repo |
| `shared/bingo.ts` | Regras puras do Bingo 1–75: geração de cartela, formatação, validação de vitória e contagem "falta 1" |
| `shared/protocol.ts` | Tipos compartilhados de estado, padrões de vitória e eventos Socket.IO |
| `server/db.ts` | Persistência SQLite (`node:sqlite`, WAL) implementando `RoomStore` |
| `server/socket.ts` | Handlers Socket.IO autoritativos (sala, presença, sorteio, validação de Bingo, reset) |
| `server/index.ts` | Bootstrap Express + HTTP + Socket.IO + `/api/health` + entrega do `dist/` |
| `src/styles/brintell.css` | Tokens de marca Brintell, tipografia, glassmorphism e utilitários visuais |
| `src/engine3d/ballTexture.ts` | Geração procedural de `CanvasTexture` em alta definição para bolas 1–75 |
| `src/engine3d/audio.ts` | Sintetizador Web Audio API (spin, reveal, mark, almost, fanfare, mute) |
| `src/engine3d/BingoStage3D.ts` | Motor Three.js + GSAP: globo holográfico, partículas, sorteio, confetes 3D, fallback e `dispose` |
| `src/hooks/useBingoSocket.ts` | Gerenciamento de conexão Socket.IO, reconexão e estado persistente em `localStorage` |
| `src/components/StageCanvas.tsx` | Componente React que hospeda `BingoStage3D` com fallback gracioso se WebGL falhar |
| `src/components/LobbyView.tsx` | Entrada por código/URL (`?room=`) e criação de sala pelo Host |
| `src/components/HostView.tsx` | Modo Telão (16:9): palco 3D, painel 1–75, QR Code, jogadores online, controles e atalho `Espaço` |
| `src/components/PlayerView.tsx` | Modo Jogador (mobile-first): destaque 3D, histórico recente, cartela 5x5 GSAP e botão BINGO |
| `src/components/WinnerOverlay.tsx` | Celebração global sincronizada com nome do vencedor e cartela destacada |
| `src/App.tsx`, `src/main.tsx` | Roteamento de visões (Lobby / Host / Player) e montagem React |
| `Dockerfile`, `docker-compose.yml`, `README.md` | Empacotamento VPS em `node:24-slim` com volume SQLite e guia de proxy WebSocket |

---

### Task 1: Project Scaffold, Ponytail Rules & Shared Bingo Core (TDD)

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `PONYTAIL.md`
- Create: `shared/protocol.ts`
- Create: `shared/bingo.ts`
- Test: `tests/bingo.test.ts`

**Interfaces:**
- Produces in `shared/protocol.ts`:
  - `WinPattern = 'line' | 'four_corners' | 'full_house'`
  - `BingoCard = number[][]` (5x5, `[2][2] === 0`)
  - `BallInfo = { letter: 'B' | 'I' | 'N' | 'G' | 'O'; number: number; label: string }`
  - `PlayerSummary = { id: string; name: string; connected: boolean; missingToWin: number }`
  - `WinnerRecord = { playerId: string; playerName: string; pattern: WinPattern; winningCells: [number, number][]; claimedAt: string }`
  - `RoomSnapshot = { code: string; status: 'waiting' | 'playing' | 'finished'; winPattern: WinPattern; drawnNumbers: number[]; currentBall: number | null; players: PlayerSummary[]; winners: WinnerRecord[]; round: number }`
- Produces in `shared/bingo.ts`:
  - `formatBall(num: number): BallInfo`
  - `generateCard(randomFn?: () => number): BingoCard`
  - `generateRoomCode(randomFn?: () => number): string`
  - `checkWin(card: BingoCard, drawnNumbers: Iterable<number>, pattern: WinPattern): { won: boolean; winningCells: [number, number][] }`
  - `countMissingToWin(card: BingoCard, drawnNumbers: Iterable<number>, pattern: WinPattern): number`

- [ ] **Step 1: Inicializar repositório e dependências**
  Criar `package.json` (ESM `"type": "module"`, scripts `dev`, `dev:server`, `dev:client`, `build`, `start`, `test`), `tsconfig.json`, `vite.config.ts` (com proxy `/socket.io` e `/api` para `localhost:3000` em dev), `index.html` (fontes Google `Space Grotesk`, `Inter`, `JetBrains Mono`) e `PONYTAIL.md`. Executar `npm install`.

- [ ] **Step 2: Escrever tipos em `shared/protocol.ts` e testes falhando em `tests/bingo.test.ts`**
  Cobrir:
  - `generateCard` retorna matriz 5x5 válida com faixas corretas por coluna (`B: 1-15`, `I: 16-30`, `N: 31-45`, `G: 46-60`, `O: 61-75`), `[2][2] === 0` e sem números repetidos.
  - `formatBall(7)` retorna `{ letter: 'B', number: 7, label: 'B-07' }` e `formatBall(75)` retorna `{ letter: 'O', number: 75, label: 'O-75' }`; lança erro fora de `1..75`.
  - `checkWin` valida linha horizontal (incluindo linha 2 com `FREE`), coluna vertical, ambas as diagonais, `four_corners` e `full_house`; rejeita cartela incompleta.
  - `countMissingToWin` retorna `1` quando falta um número na melhor linha/padrão e `0` quando já venceu.

- [ ] **Step 3: Rodar Vitest e confirmar falha inicial**
  Run: `npx vitest run tests/bingo.test.ts`
  Expected: FAIL (`shared/bingo.ts` ausente).

- [ ] **Step 4: Implementar `shared/bingo.ts`**
  Implementar as funções puras com validação de limites e código enxuto.

- [ ] **Step 5: Rodar Vitest e verificar aprovação**
  Run: `npx vitest run tests/bingo.test.ts`
  Expected: PASS (100% dos testes).

- [ ] **Step 6: Commit**
  `git init && git add -A && git commit -m "feat: scaffold project and add classic 1-75 bingo core"`

---

### Task 2: SQLite Persistence Layer (`node:sqlite`)

**Files:**
- Create: `server/db.ts`
- Test: `tests/db.test.ts`

**Interfaces:**
- Consumes: `RoomSnapshot`, `BingoCard`, `WinPattern`, `WinnerRecord` from `shared/protocol.ts`
- Produces in `server/db.ts`:
  - `interface StoredPlayer { id: string; token: string; roomCode: string; name: string; card: BingoCard; createdAt: string }`
  - `interface StoredRoom { code: string; hostPin: string; status: 'waiting' | 'playing' | 'finished'; winPattern: WinPattern; drawnNumbers: number[]; round: number; createdAt: string }`
  - `class SqliteRoomStore` com métodos:
    - `constructor(dbPath: string)` (aceita `:memory:` para testes; cria diretório pai se necessário; ativa `PRAGMA journal_mode = WAL`)
    - `createRoom(code: string, hostPin: string, winPattern: WinPattern): StoredRoom`
    - `getRoom(code: string): StoredRoom | null`
    - `updateRoomPattern(code: string, winPattern: WinPattern): StoredRoom | null`
    - `appendDrawnNumber(code: string, num: number): StoredRoom | null`
    - `resetRound(code: string, regenerateCards?: (player: StoredPlayer) => BingoCard): StoredRoom | null`
    - `upsertPlayer(roomCode: string, token: string, name: string, card: BingoCard): StoredPlayer`
    - `getPlayerByToken(roomCode: string, token: string): StoredPlayer | null`
    - `listPlayers(roomCode: string): StoredPlayer[]`
    - `addWinner(roomCode: string, record: WinnerRecord): boolean` (retorna `false` se o jogador já ganhou nesta rodada)
    - `listWinners(roomCode: string): WinnerRecord[]`
    - `close(): void`

- [ ] **Step 1: Escrever testes falhando em `tests/db.test.ts` usando `:memory:`**
  Testar criação de sala, persistência de bolas sorteadas em ordem, `upsertPlayer` idempotente pelo mesmo `token` (mantendo cartela original), `addWinner` deduplicado, e `resetRound` limpando bolas/vencedores e incrementando `round`.

- [ ] **Step 2: Rodar Vitest e confirmar falha**
  Run: `npx vitest run tests/db.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implementar `server/db.ts` com `node:sqlite`**
  Criar tabelas `rooms`, `players` e `winners` com chaves estrangeiras e índices simples; usar transações para `resetRound`.

- [ ] **Step 4: Rodar Vitest e confirmar aprovação**
  Run: `npx vitest run tests/db.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add server/db.ts tests/db.test.ts && git commit -m "feat: add node:sqlite room store with WAL persistence"`

---

### Task 3: Autoritativo Realtime Server (Express + Socket.IO)

**Files:**
- Create: `server/socket.ts`
- Create: `server/index.ts`
- Test: `tests/socket.test.ts`

**Interfaces:**
- Consumes: `SqliteRoomStore` from `server/db.ts`, `generateCard`, `generateRoomCode`, `checkWin`, `countMissingToWin` from `shared/bingo.ts`
- Produces in `server/socket.ts`:
  - `attachBingoSocket(io: Server, store: SqliteRoomStore): void`
- Produces in `server/index.ts`:
  - `createAppServer(options?: { dbPath?: string; staticDir?: string }): { app: Express; httpServer: HttpServer; io: Server; store: SqliteRoomStore }`

- [ ] **Step 1: Escrever testes de integração multiplayer em `tests/socket.test.ts`**
  Subir `createAppServer({ dbPath: ':memory:' })` em porta efêmera (`0`) e conectar clientes reais `socket.io-client`:
  - `host` cria sala (`room:create`), recebe código e snapshot inicial.
  - `player` entra (`room:join`), recebe `playerToken` e cartela `5x5`; reconectar com o mesmo `playerToken` devolve a **mesma cartela** e mantém contagem de jogadores em `1` *(Review Focus #2)*.
  - `host:draw` sorteia bola via `crypto.randomInt`, persiste no SQLite e entrega `ball:drawn` simultaneamente ao Host e ao Player; após 75 bolas retorna erro controlado sem quebrar *(Review Focus #1)*.
  - `player:claim-bingo` com cartela incompleta retorna `{ ok: false }` (`bingo:invalid`) e não emite `bingo:winner` *(Review Focus #3)*.
  - `player:claim-bingo` com padrão completo valida no servidor e emite `bingo:winner` para todos os sockets da sala.
  - `host:reset-round` zera bolas e vencedores no banco, incrementa rodada e emite `room:state` para todos *(Review Focus #4)*.

- [ ] **Step 2: Rodar Vitest e confirmar falha**
  Run: `npx vitest run tests/socket.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implementar `server/socket.ts` e `server/index.ts`**
  Validar PIN do Host em `host:auth`, `host:draw`, `host:set-pattern` e `host:reset-round`; rastrear presença online em memória (`Map<roomCode, Set<playerId>>`) combinada com dados persistidos no `SqliteRoomStore`; expor `/api/health` e servir `dist/` em produção com fallback SPA.

- [ ] **Step 4: Rodar Vitest e confirmar aprovação**
  Run: `npx vitest run tests/socket.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add server/socket.ts server/index.ts tests/socket.test.ts && git commit -m "feat: add authoritative Socket.IO server and multiplayer tests"`

---

### Task 4: Motor 3D Three.js + Coreografia GSAP + Áudio Web Audio

**Files:**
- Create: `src/engine3d/ballTexture.ts`
- Create: `src/engine3d/audio.ts`
- Create: `src/engine3d/BingoStage3D.ts`
- Create: `src/components/StageCanvas.tsx`
- Test: `tests/engine3d.test.ts`

**Interfaces:**
- Produces in `src/engine3d/ballTexture.ts`:
  - `getLetterColor(letter: BallInfo['letter']): string` (B: `#00D4FF`, I: `#3B82F6`, N: `#8B5CF6`, G: `#10B981`, O: `#F59E0B`)
  - `createBallCanvasTexture(ballNumber: number): THREE.CanvasTexture`
- Produces in `src/engine3d/audio.ts`:
  - `class SoundEngine`: `setMuted(muted: boolean)`, `isMuted(): boolean`, `playSpin()`, `playReveal()`, `playMark()`, `playAlmost()`, `playBingoFanfare()`
- Produces in `src/engine3d/BingoStage3D.ts`:
  - `class BingoStage3D`:
    - `static isWebGLAvailable(): boolean`
    - `constructor(container: HTMLElement, options?: { compact?: boolean })`
    - `triggerDraw(ballNumber: number): void`
    - `setCurrentBall(ballNumber: number | null): void`
    - `triggerCelebration(): void`
    - `resize(): void`
    - `dispose(): void`

- [ ] **Step 1: Escrever testes unitários em `tests/engine3d.test.ts`**
  Validar `getLetterColor` para as 5 letras, comportamento seguro de `SoundEngine` em ambiente sem `AudioContext` (SSR/jsdom) e `BingoStage3D.isWebGLAvailable()` retornando `false` sem lançar exceção quando WebGL não existe *(Review Focus #5)*.

- [ ] **Step 2: Rodar Vitest e confirmar falha**
  Run: `npx vitest run tests/engine3d.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implementar `ballTexture.ts`, `audio.ts`, `BingoStage3D.ts` e `StageCanvas.tsx`**
  - Em `BingoStage3D.ts`: montar cena com iluminação de três pontos (azul Brintell + ciano + rim violeta), gaiola icosaédrica geodésica wireframe + 3 anéis orbitais + 16 bolas internas flutuantes + nuvem de partículas "Brintell Data Core".
  - `triggerDraw(ballNumber)`: timeline GSAP coordenando aceleração dos anéis, zoom suave da câmera, surgimento/rotação da bola principal com textura procedural nítida e anel de pulso luminoso.
  - `triggerCelebration()`: explosão de partículas/confetes 3D coloridos com gravidade suave.
  - Em `StageCanvas.tsx`: se WebGL falhar, renderizar fallback elegante em CSS 3D/glassmorphism exibindo a bola atual animada com GSAP para que nenhum celular quebre.

- [ ] **Step 4: Rodar Vitest e confirmar aprovação**
  Run: `npx vitest run tests/engine3d.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/engine3d src/components/StageCanvas.tsx tests/engine3d.test.ts && git commit -m "feat: add Three.js holographic bingo cage, GSAP choreography, and Web Audio"`

---

### Task 5: Brand Design System, Realtime Hook & Complete UI (Lobby, Host, Player, Winner)

**Files:**
- Create: `src/styles/brintell.css`
- Create: `src/hooks/useBingoSocket.ts`
- Create: `src/components/LobbyView.tsx`
- Create: `src/components/HostView.tsx`
- Create: `src/components/PlayerView.tsx`
- Create: `src/components/WinnerOverlay.tsx`
- Create: `src/App.tsx`
- Create: `src/main.tsx`

**Interfaces:**
- Consumes: `StageCanvas` from `src/components/StageCanvas.tsx`, `soundEngine` from `src/engine3d/audio.ts`, `shared/bingo.ts`, `shared/protocol.ts`
- Produces in `src/hooks/useBingoSocket.ts`:
  - `useBingoSocket()` retornando `{ connected, role, room, playerCard, playerName, markedNumbers, error, createRoom, joinRoom, drawBall, setPattern, resetRound, toggleMark, claimBingo, leaveRoom, clearError }`

- [ ] **Step 1: Criar `src/styles/brintell.css` e `src/main.tsx`**
  Definir tokens CSS da paleta Brintell (dark navy/obsidian, glass cards, glow ciano/azul elétrico, tipografia `Space Grotesk` + `Inter` + `JetBrains Mono`) e animações sutis de grid tecnológico.

- [ ] **Step 2: Implementar `src/hooks/useBingoSocket.ts`**
  Gerenciar sessão no `localStorage`, auto-reconexão de jogador (`playerToken`) e host (`hostPin`), e bloqueio de marcação local para números não sorteados (com feedback imediato).

- [ ] **Step 3: Implementar `LobbyView.tsx`, `HostView.tsx`, `PlayerView.tsx`, `WinnerOverlay.tsx` e `App.tsx`**
  - `LobbyView`: cabeçalho **Brintell • Confraternização** (*"Do dado à decisão"*), leitura automática de `?room=CODE`, formulário de entrada do jogador e aba de criação de sala do apresentador.
  - `HostView`: layout telão 16:9 com `StageCanvas` principal, botão **"Sortear Bola"** (+ atalho `Espaço` com cooldown), histórico completo 1–75 com animação GSAP na bola recém-sorteada, modal **QR Code** gerado via `qrcode`, lista de participantes online com badge pulsante `"Falta 1!"`, seletor de padrão (`Linha`, `4 Cantos`, `Cartela Cheia`), botão de som e `"Nova Rodada"`.
  - `PlayerView`: layout mobile-first com `StageCanvas` compacto da bola atual, últimas 5 bolas, cartela `5x5` interativa (célula central `BRINTELL FREE`, flip/pulso GSAP ao marcar), banner de tensão `"Falta 1 número!"` e botão **"GRITAR BINGO!"** pulsante quando `missingToWin === 0`.
  - `WinnerOverlay`: celebração global com GSAP mostrando vencedor(es), padrão fechado e cartela destacada.

- [ ] **Step 4: Validar build TypeScript + Vite**
  Run: `npm run build`
  Expected: Build limpo em `dist/` sem erros de TypeScript ou bundler.

- [ ] **Step 5: Commit**
  `git add src && git commit -m "feat: implement Brintell-inspired Lobby, Host Telão, and Player interfaces"`

---

### Task 6: VPS Deployment Packaging & End-to-End Verification

**Files:**
- Create: `Dockerfile`
- Create: `docker-compose.yml`
- Create: `.dockerignore`
- Create: `README.md`

- [ ] **Step 1: Criar `Dockerfile`, `docker-compose.yml`, `.dockerignore` e `README.md`**
  - `Dockerfile` multi-stage em `node:24-slim` compilando o frontend Vite e executando `server/index.ts` com `NODE_ENV=production` e `PORT=3000`.
  - `docker-compose.yml` montando volume persistente `./data:/app/data`, healthcheck `/api/health` e restart policy `unless-stopped`.
  - `README.md` em português com instruções passo a passo para rodar localmente e subir na VPS (incluindo snippet de proxy Nginx/Caddy com WebSocket para HTTPS).

- [ ] **Step 2: Rodar suíte completa de testes e build de produção**
  Run: `npm test && npm run build`
  Expected: Todos os testes passando e build de produção sem erros.

- [ ] **Step 3: Verificação real do servidor em produção + smoke test HTTP/Socket**
  Subir o servidor em modo produção (`NODE_ENV=production PORT=3456`), verificar `/api/health`, HTML servido na raiz e fluxo de criação de sala + entrada + sorteio. Encerrar servidor de teste ao final.

- [ ] **Step 4: Commit final**
  `git add Dockerfile docker-compose.yml .dockerignore README.md && git commit -m "chore: add Docker VPS deployment setup and documentation"`
