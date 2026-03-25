# BJJ Score - Gerenciamento de Inscrições

Projeto mínimo para gerenciar inscrições de atletas em campeonatos de Jiu Jitsu.

# BJJ Score - Gerenciamento de Inscrições

Projeto mínimo para gerenciar inscrições de atletas em campeonatos de Jiu Jitsu.

Instalação e execução:

```powershell
npm install
npm start
# abrir http://localhost:3000
```

Descrição rápida:
- `server.js` serve API e frontend estático
- `db.js` inicializa banco SQLite (`data.sqlite` será criado)
- `public/` contém a UI em React carregada via CDN

Autenticação:
- Endpoints: `POST /api/signup` e `POST /api/login` retornam um token JWT.
- Defina a variável de ambiente `JWT_SECRET` para alterar a chave de assinatura (padrão: `change_this_secret`).
- O endpoint `POST /api/registrations` agora requer um header `Authorization: Bearer <token>`; o `athleteId` é obtido do usuário autenticado.

Seed admin:
- Um usuário admin é criado automaticamente na primeira execução se a tabela `users` estiver vazia.
- Credenciais: `admin@bjj.local` / `adminpass` (troque em produção).

Frontend:
- A página principal possui um formulário de login (email/senha). Após login, o token é armazenado em `localStorage` e usado para autorizar a inscrição.
- Você ainda pode criar uma conta ao preencher o formulário de inscrição — isso cria o `athlete` e a `user` automaticamente.

Admin panel:
- Usuários com `role=admin` (seed: `admin@bjj.local` / `adminpass`) verão um painel admin na UI onde é possível filtrar inscrições por competição, categoria e escola, ver uma tabela com detalhes e exportar CSV.

Testes rápidos:
- Um script de smoke tests está em `tests/api-smoke.js`. Execute `npm test` após iniciar o servidor para validar endpoints básicos (assume o admin seed padrão).

- O endpoint `GET /api/admin/registrations` aceita query params `page` e `limit` e retorna `{ total, rows, page, limit }`.
- O painel admin agora mostra controles de paginação e permite escolher quantos itens por página.
- A exportação CSV aceita `page` e `limit` e exporta a página atual quando esses parâmetros são usados.
Paginação no painel admin:
- O endpoint `GET /api/admin/registrations` aceita query params `page` e `limit` e retorna `{ total, rows, page, limit }`.
- O painel admin agora mostra controles de paginação e permite escolher quantos itens por página.
- A exportação CSV aceita `page` e `limit` e exporta a página atual quando esses parâmetros são usados.

Admin — informações e backup:
- `GET /api/admin/dbinfo` (admin) retorna `{ mode: 'sqlite'|'postgres' }` indicando o backend usado.
- `GET /api/admin/backup` (admin) permite baixar o arquivo `data.sqlite` como backup quando em modo `sqlite`.

Pagamentos:
- Nova migration: `migrations/20260325_add_payments.js` adiciona tabela `payments`.
- Endpoints:
   - `POST /api/payments/create` (autenticado) — cria pagamento em `pending` para uma `registrationId` (simulado/offline).
   - `POST /api/payments/confirm` (autenticado) — marca um pagamento como `paid` (simula confirmação de provedor).
   - `GET /api/admin/payments` (admin) — lista pagamentos com filtros `status`, `athleteId`, `page`, `limit`.

No painel admin da UI há uma seção básica para carregar pagamentos e filtrar por status.

   Integração Stripe (opcional):
   - Para ativar pagamentos reais com Stripe defina as variáveis de ambiente:
      - `STRIPE_SECRET` — chave secreta da API Stripe
      - `STRIPE_WEBHOOK_SECRET` — segredo do webhook (opcional, para validação)
   - Endpoints disponíveis quando `STRIPE_SECRET` está definido:
      - `POST /api/payments/stripe-create` — cria um `PaymentIntent` no Stripe e retorna `clientSecret` e `paymentId`.
      - `POST /api/payments/webhook` — endpoint para receber webhooks Stripe e marcar pagamentos como `paid` quando `payment_intent.succeeded`.
   - Se `STRIPE_SECRET` não estiver definido, continue usando o fluxo local (`/api/payments/create` e `/api/payments/confirm`).
- O endpoint `GET /api/admin/registrations` aceita query params `page` e `limit` e retorna `{ total, rows, page, limit }`.
- O painel admin agora mostra controles de paginação e permite escolher quantos itens por página.
- A exportação CSV aceita `page` e `limit` e exporta a página atual quando esses parâmetros são usados.

Modo de desenvolvimento
- Para executar com recarga automática use:

```powershell
npm install
npm run dev
# ou inicie o servidor manualmente: node server.js
```

Parar servidor iniciados como job no PowerShell:

```powershell
Get-Job | Stop-Job
Get-Job | Remove-Job
Get-Process -Name node -ErrorAction SilentlyContinue | Stop-Process
```

Integração contínua
- Workflow GitHub Actions: `.github/workflows/ci.yml` roda `npm test` em pushes/pull requests.

Deploy básico:
1. Defina variáveis de ambiente em produção:
   - `PORT` (opcional)
   - `JWT_SECRET` (muito importante — não use o padrão em produção)
2. Instale dependências e execute com um process manager (PM2 ou systemd). Exemplo com PM2:

```powershell
npm install --production
npm install -g pm2
pm2 start server.js --name bjj-score
```

3. Segurança e escala:
- SQLite é simples para começar; para produção com muitos acessos, considere migrar para PostgreSQL.
- Use HTTPS (reverse proxy como Nginx) e firewall.

4. Export/backup:
- Faça backup do arquivo `data.sqlite` regularmente.

Rodando com Docker
1. Copie `.env.example` para `.env` e ajuste valores.
2. Construir e subir com compose:

```powershell
docker compose build
docker compose up -d
```

Observações:
- O `docker-compose.yml` inclui um serviço `db` (Postgres) para facilitar migrações futuras; atualmente a aplicação usa SQLite por padrão.
- Para usar o Postgres será necessário adaptar `db.js` para suportar a nova conexão e migrações.
Migrations (Knex)
- Este projeto inclui `knex` e uma migration inicial em `migrations/`.
- Para executar migrations localmente (usa SQLite por padrão):

```powershell
npm install
npx knex --knexfile knexfile.js migrate:latest --env development
```

- Para executar contra Postgres (quando configurado no `.env`):

```powershell
npx knex --knexfile knexfile.js migrate:latest --env postgres
```
