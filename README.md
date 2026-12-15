# Brintell Bingo 3D • Do dado à decisão

Aplicação web multiplayer em tempo real de **Bingo Clássico (1–75)** para a confraternização da **Brintell**, com globo holográfico 3D em **Three.js**, coreografia **GSAP**, áudio sintetizado via **Web Audio API**, persistência SQLite nativa (`node:sqlite`) e empacotamento pronto para **VPS**.

## Recursos Principais

- **Modo Apresentador (Telão 16:9):** Globo geodésico 3D *Brintell Data Core*, sorteio por botão ou tecla `Espaço`, painel geral `1–75`, lista de participantes online com alerta `"Falta 1!"`, QR Code expansível e controle de rodadas/padrões (`Linha/Coluna/Diagonal`, `Quatro Cantos`, `Cartela Cheia`).
- **Modo Jogador (Mobile-first & Desktop):** Entrada sem cadastro apenas com Código (ou QR Code) + Nome, cartela `5x5` única persistida contra F5/queda de Wi-Fi, animações táteis GSAP e botão **BINGO!** com validação autoritativa no servidor (antitrapaça).
- **Zero dependências externas pesadas (Ponytail):** SQLite embutido via `node:sqlite` (Node 24), `node:crypto` para sorteio seguro, texturas procedurais `CanvasTexture` e sons Web Audio API.

## Rodando Localmente (Desenvolvimento)

Requisito: **Node.js >= 24.0.0**

```bash
npm install
npm run dev
```

- Frontend (Vite): `http://localhost:5173`
- Backend Realtime (Socket.IO + API): `http://localhost:3000`

### Rodar em Modo Produção Local

```bash
npm run build
npm start
# Acesse http://localhost:3000
```

### Rodar Testes Automatizados

```bash
npm test
```

## Subindo na VPS com Docker Compose

1. Copie o projeto para sua VPS (via `git clone` ou `scp`).
2. Suba o container (o banco SQLite fica persistido em `./data/bingo.db`):

```bash
docker compose up -d --build
```

3. Verifique a saúde do serviço:

```bash
curl http://127.0.0.1:3000/api/health
```

### Exemplo de Reverse Proxy com HTTPS + WebSocket (Nginx)

```nginx
server {
    listen 443 ssl http2;
    server_name bingo.brintell.com.br;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

*(Se usar **Caddy**, basta `bingo.brintell.com.br { reverse_proxy 127.0.0.1:3000 }` — o suporte a WebSocket e HTTPS é automático.)*

## Personalização de Cores e Marca

Os tokens visuais ficam centralizados em `src/styles/brintell.css` (`--brintell-bg`, `--brintell-cyan`, `--brintell-blue`, `--brintell-violet`, `--brintell-amber`).
