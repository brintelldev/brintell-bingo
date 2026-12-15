# Brintell Bingo 3D — Design Specification

## 1. Overview
Aplicação web multiplayer em tempo real de **Bingo Clássico (1–75)** para a confraternização da **Brintell** (*"Do dado à decisão"* — Escritório de Inovação em Dados, IA e Software / Brintell Labs).

Projetada para impressionar visualmente com palco 3D interativo (**Three.js**) e animações cinematográficas (**GSAP**), funcionando simultaneamente no **telão compartilhado da reunião** (Host) e nos **celulares/navegadores dos participantes** (Players), pronta para rodar localmente ou subir em uma **VPS própria** com persistência em banco de dados.

## 2. Core Decisions & Global Constraints
- **Modalidade:** Apenas Bingo Clássico numérico `1–75` (colunas `B: 1–15`, `I: 16–30`, `N: 31–45` com centro livre `FREE`, `G: 46–60`, `O: 61–75`).
- **Infraestrutura VPS-first:** Servidor único Node.js (`>=24.0.0`) com Express + Socket.IO servindo a API realtime e o build estático Vite na mesma porta (`PORT`, padrão `3000`).
- **Banco de Dados:** SQLite embutido via biblioteca padrão `node:sqlite` (`DatabaseSync`, modo WAL) gravado em volume persistente (`DB_PATH`, padrão `./data/bingo.db`), encapsulado por uma interface `RoomStore` limpa para futura troca opcional por PostgreSQL.
- **Identidade Visual (Inspiração Brintell):**
  - Tema escuro tecnológico (*Spatial Cyber-Glass*): fundo `#060913`, superfícies glass `#0D1426`, acentos azul elétrico `#2563EB` / ciano de dados `#00D4FF`, violeta IA `#7C3AED` e dourado de vitória `#F59E0B`.
  - Assinatura visual *"Brintell • Confraternização"* e subtítulo *"Do dado à decisão"* com tokens CSS centralizados em `src/styles/brintell.css` para fácil ajuste de paleta/logo.
- **Filosofia Ponytail (Minimalismo Pragmático):**
  - Preferir APIs nativas: `node:sqlite` (persistência), `node:crypto` (`randomInt`, `randomUUID`), Web Audio API (efeitos sonoros sem arquivos MP3), `THREE.CanvasTexture` (geração procedural das 75 bolas sem assets `.glb` pesados).
  - Sem over-engineering, sem wrappers 3D pesados, sem autenticação complexa (entrada por Código da Sala + Nome para jogadores; PIN de 4 dígitos para o Host).
- **Dependências enxutas:**
  - Produção: `react`, `react-dom`, `three`, `gsap`, `express`, `socket.io`, `socket.io-client`, `qrcode`.
  - Desenvolvimento: `vite`, `@vitejs/plugin-react`, `typescript`, `tailwindcss`, `@tailwindcss/vite`, `vitest`, `@types/three`, `@types/express`, `@types/qrcode`, `tsx`.

## 3. Functional Requirements
1. **Criação e Gestão de Sala (Host):**
   - Criar sala gerando código curto legível (ex.: `BRIN-4821` ou 6 caracteres alfanuméricos sem ambiguidade) e PIN do Host.
   - Exibir **QR Code + link direto (`/?room=CODE`)** expansível no telão.
   - Escolher padrão de vitória: `line` (Linha, Coluna ou Diagonal), `four_corners` (Quatro Cantos) ou `full_house` (Cartela Cheia).
   - Sortear próxima bola (botão + atalho `Espaço`) com proteção contra duplo clique e término gracioso na bola 75.
   - Visualizar painel completo `1–75`, lista de participantes online em tempo real e indicador de quantos participantes estão a 1 número do Bingo.
   - Iniciar nova rodada mantendo os participantes conectados (com opção de gerar novas cartelas).
2. **Experiência do Jogador (Player):**
   - Entrar informando Código da Sala (pré-preenchido via URL do QR Code) e Nome.
   - Receber cartela `5x5` única, persistida no servidor e vinculada a um `playerToken` em `localStorage` para reconexão transparente após F5 ou queda de conexão.
   - Ver a bola atual em destaque 3D/animado e histórico das últimas bolas sorteadas.
   - Marcar células na cartela com animação tátil GSAP (somente números já sorteados podem ser marcados, prevenindo erros acidentais).
   - Receber feedback visual de *"Falta 1!"* quando estiver a um número de fechar o padrão.
   - Acionar **"BINGO!"** com validação estrita no servidor (antitrapaça).
3. **Palco 3D & Áudio:**
   - Globo geodésico holográfico em Three.js com anéis orbitais, núcleo de partículas "Data Core" e esferas internas animadas.
   - Coreografia GSAP no sorteio: zoom suave de câmera, aceleração orbital, ejeção da bola sorteada com textura `CanvasTexture` de alta nitidez e anel de energia.
   - Explosão de confetes/partículas 3D sincronizada em todas as telas quando um vencedor oficial é validado.
   - Efeitos sonoros sintetizados via Web Audio API com botão global de mudo.
   - Fallback elegante caso o navegador/dispositivo não suporte WebGL.
4. **Deploy em VPS:**
   - `Dockerfile` multi-stage baseado em `node:24-slim` e `docker-compose.yml` com volume `./data:/app/data` e healthcheck em `/api/health`.
   - Documentação objetiva de deploy com reverse proxy (Nginx/Caddy) habilitando WebSockets.
