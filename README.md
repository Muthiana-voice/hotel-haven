# LUV CONECT — Hotel Haven

Plataforma de descoberta e reserva de hotéis em Moçambique. A aplicação utiliza TanStack Start, Vite, React e Supabase. Os preços são apresentados em meticais (MZN). O fluxo de pagamento actualmente definido é o pagamento directamente no hotel; pagamentos online ainda não estão implementados.

## Requisitos

- Node.js 22 (verificado pelo campo `engines` em `package.json`).
- Bun, para instalar as dependências de acordo com o `bun.lock`.

## Desenvolvimento local

1. Clone o repositório e entre na pasta:

   ```sh
   git clone https://github.com/Muthiana-voice/hotel-haven.git
   cd hotel-haven
   ```

2. Instale as dependências:

   ```sh
   bun install --frozen-lockfile
   ```

3. Crie o ficheiro local de ambiente a partir do exemplo e preencha-o com as credenciais do seu projecto Supabase:

   ```sh
   cp .env.example .env.local
   ```

4. Inicie o servidor de desenvolvimento:

   ```sh
   bun run dev
   ```

5. Para validar o projecto:

   ```sh
   bunx tsc --noEmit
   bun run lint
   bun run test
   bun run build
   ```

O servidor de produção é iniciado com `bun run start` (ou `npm run start`), depois de executar o build.

## Variáveis de ambiente

Defina as seguintes variáveis no ficheiro `.env.local` para desenvolvimento e no painel **Environment** do Render para produção. O ficheiro `.env.example` contém apenas os nomes e exemplos de formato; não coloque credenciais reais no Git.

| Variável | Finalidade |
| --- | --- |
| `VITE_SUPABASE_URL` | URL do projecto Supabase disponibilizado ao cliente |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do Supabase para o cliente |
| `SUPABASE_URL` | URL do projecto Supabase usado no servidor |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de serviço, exclusivamente no servidor; manter secreta |

Nunca use a chave `SUPABASE_SERVICE_ROLE_KEY` em código executado no navegador, nem a publique em ficheiros, logs, commits ou documentação.

## Deploy no Render

O repositório inclui `render.yaml`, com um serviço Web Node.js ligado à branch `main`, deploy automático e os comandos de build e arranque. Para configurar:

1. No Render, crie um **Blueprint** e seleccione este repositório.
2. Reveja o serviço definido em `render.yaml` e confirme a região e o plano antes de aplicar.
3. Preencha no painel do Render os valores das variáveis de ambiente indicadas acima. Os valores não são guardados no repositório.
4. O Render executa o build e inicia a aplicação. Os pushes para `main` desencadeiam novos deploys automaticamente.

O comando de arranque usa `node .output/server/index.mjs`, o artefacto de servidor produzido pelo preset Nitro `node-server` configurado em `vite.config.ts`.

## Integração contínua

O workflow `.github/workflows/ci.yml` executa build, verificação TypeScript, lint e testes em cada push para `main` e em pull requests. O build corre antes do typecheck porque actualiza a árvore de rotas gerada.

## Documentação

- [Roteiro e decisões do projecto](docs/ROADMAP.md)
- [Termos de Utilização — rascunho](docs/legal/termos.md)
- [Política de Privacidade — rascunho](docs/legal/privacidade.md)
