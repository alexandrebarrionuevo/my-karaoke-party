# My Karaoke Party · versão em português

Esta versão deriva de [empz/my-karaoke-party](https://github.com/empz/my-karaoke-party) e mantém a licença AGPL-3.0. Inclui controles pelo celular, pareamento por QR com confirmação na TV, fila justa ou manual, limites por festa, busca por link e cache Redis.

## Rodar com Docker Compose

No Linux ou WSL, na raiz do projeto, crie um arquivo .env com PG_PASSWORD e YOUTUBE_API_KEY. Para uma instalação nova, o comando abaixo gera a senha local sem sobrescrever um arquivo existente.

```sh
test -e .env || (umask 077 && printf 'PG_PASSWORD=%s\nYOUTUBE_API_KEY=\n' "$(openssl rand -hex 24)" > .env)
```

Preencha YOUTUBE_API_KEY com uma chave restrita à YouTube Data API v3. Execute `docker compose up -d --build` e abra [localhost:3000](http://localhost:3000). A configuração local usa as portas 3000 e 1999 no loopback. PostgreSQL e Redis ficam na rede do Compose.

## Usar a festa

Crie a festa no navegador da TV. Selecione **Vincular administrador**, leia o QR privado no celular e confirme o nome na TV. O convite expira em 60 segundos. Use o QR de convidados para os demais participantes. O acesso fica vinculado ao navegador. Limpar os dados do site apaga o acesso daquele dispositivo.

O cantor controla a própria faixa. O administrador também pode ajustar o volume, mover músicas, pausar pedidos e encerrar a sala. Alguns navegadores exigem interação na TV para iniciar o som.

## Testar

Com a aplicação local ativa e Node.js 22, rode `node tests/room.mjs`. O teste cria uma sala, usa a API real do YouTube e verifica pareamento, permissões, limites, fila e encerramento. Pode consumir cota.

## Servidor

A implantação de referência usa compose.server.yaml, Dockerfile.server e karaoke.caddy. Para outro domínio, ajuste o endereço público nos arquivos de implantação e nos metadados do site. Configure um .env próprio no servidor. Exponha pelo proxy apenas o Next.js e o upgrade de WebSocket do PartyKit. Mantenha as demais requisições do PartyKit na rede interna. O servidor de salas usa o comando de desenvolvimento do PartyKit com armazenamento persistente.

---

## Projeto original

![image](https://github.com/user-attachments/assets/45a1f009-d93a-487f-ada7-2b79b60dc416)

YouTube-based karaoke party web app with remote searching and queuing from QR code.

- Host a party.
- Join existing party via link or QR.
- Search karaoke videos on YouTube and add them to the queue.
- Queue is sorted by "fairness" to avoid mic hogs.
- The host can reorder the queue by hand (drag a song or use the arrows), which pauses the fair sorting until it is switched back on.

## Stack

Based on T3 App (https://create.t3.gg/)

- Next.js 14
- Postgres
- Prisma
- Tailwind
- PartyKit

## Development

1. Run `pnpm install` to install dependencies.
1. Copy .env.example to .env and fill in the values.
1. Run `pnpm db:push` to create the database.
1. Run `pnpm dev:pk` to start the PartyKit development server.
1. Run `pnpm dev` to start the development server.

## Contribution

I don't have time to work on this at the moment but I'll happy take in PRs and deploy changes to the live site at https://www.mykaraoke.party.
