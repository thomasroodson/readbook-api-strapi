# Contexto do projeto — ebooks-api

API em **Strapi 5** para gestão de ebooks, capítulos e liberação para usuários. Inclui webhook Nuvemshop (pedido pago), envio de emails por templates e pipeline automático para PDF e EPUB (extração de texto/HTML/capítulos para PDF; apenas contagem de páginas para EPUB).

---

## 1. Stack e requisitos

| Item | Detalhe |
|------|--------|
| **Runtime** | Node.js >= 20 (até 24.x) |
| **Framework** | Strapi 5.37.x |
| **Banco** | PostgreSQL (ou SQLite/MySQL via config) |
| **Linguagem** | TypeScript |
| **APIs** | REST (`/api/*`) e GraphQL (`/graphql`) |

### Dependências principais

- `@strapi/strapi`, `@strapi/plugin-graphql`, `@strapi/plugin-users-permissions`
- `unpdf` — extração de texto e páginas de PDF
- `epub2` — leitura de EPUB para contagem de páginas
- `pg` — driver PostgreSQL
- React/admin: `react`, `react-dom`, `react-router-dom`, `styled-components`

---

## 2. Estrutura do projeto

```
ebooks-api/
├── config/                 # Configuração Strapi
│   ├── api.ts              # REST: defaultLimit 25, maxLimit 100
│   ├── database.ts         # DB (postgres/mysql/sqlite)
│   ├── server.ts           # HOST, PORT, APP_KEYS
│   ├── plugins.ts          # i18n (pt-BR), cloud
│   ├── admin.ts
│   └── middlewares.ts
├── src/
│   ├── index.ts            # Bootstrap/register (vazios)
│   ├── types/
│   │   └── nuvemshop.ts    # NuvemshopWebhookPayload
│   ├── services/
│   │   └── email/
│   │       └── email-services.ts   # sendTemplate (templates + plugin email)
│   ├── utils/
│   │   └── logger.ts
│   ├── extensions/
│   │   ├── graphql/
│   │   │   └── strapi-server.ts    # Query myEbooks (JWT)
│   │   └── users-permissions/
│   │       └── content-types/user/
│   │           └── schema.json     # user + relation user_ebooks
│   └── api/
│       ├── ebook/
│       │   ├── content-types/ebook/
│       │   │   ├── schema.json
│       │   │   └── lifecycles.ts   # PDF + EPUB + beforeDelete
│       │   ├── controllers/ebook.ts
│       │   ├── routes/ebook.ts
│       │   ├── services/ebook.ts
│       │   ├── services/pdf-extract.ts
│       │   ├── services/epub-extract.ts   # total_pages do EPUB
│       │   ├── services/html-builder.ts
│       │   ├── services/chapter-parser.ts
│       │   ├── services/extract-summary.ts
│       │   └── services/split-content-by-chapter.ts
│       ├── chapter/
│       │   ├── content-types/chapter/schema.json
│       │   ├── controllers, routes, services
│       ├── user-ebook/
│       │   ├── content-types/user-ebook/schema.json
│       │   ├── controllers (me), routes (me + core), services
│       ├── webhook/
│       │   ├── controllers/webhook.ts   # nuvemshop HMAC + processNuvemshopOrder
│       │   ├── routes/webhook.ts       # POST /webhooks/nuvemshop
│       │   └── services/webhook.ts, nuvemshop.ts
│       ├── webhook-event/
│       │   └── content-types/webhook-event/schema.json
│       └── email-template/
│           └── content-types/email-template/schema.json + controllers, routes, services
├── .env / .env.example
├── package.json
└── README.md
```

---

## 3. Content types (modelos de dados)

### 3.1 Ebook (`api::ebook.ebook`)

| Atributo | Tipo | Descrição |
|----------|------|-----------|
| title | string (required) | Título |
| description | richtext | Descrição |
| cover | media (images) | Capa (obrigatório) |
| slug | uid (target: title) | Slug único |
| sku | string (required, unique) | SKU do produto |
| pdf_original | media (files) | Arquivo PDF original |
| epub_original | media (files) | Arquivo EPUB original |
| html_content | text | HTML gerado a partir do PDF (somente PDF) |
| total_pages | integer | Total de páginas (preenchido por PDF ou EPUB) |
| user_ebooks | relation 1:N → user-ebook | Liberações por usuário |
| chapters | relation 1:N → chapter | Capítulos (gerados a partir do PDF) |

- **Draft & Publish**: habilitado.
- **Lifecycles** (ver seção 5): após create/update, processa PDF (extração + HTML + capítulos) e EPUB (apenas `total_pages`); antes de delete, remove chapters e user_ebooks relacionados.

### 3.2 Chapter (`api::chapter.chapter`)

| Atributo | Tipo | Descrição |
|----------|------|-----------|
| title | string | Título do capítulo |
| content | text | Conteúdo |
| order | integer | Ordem |
| initialPage | integer | Página inicial (opcional) |
| ebook | relation N:1 → ebook | Ebook pai |

- Gerado automaticamente pelo lifecycle do Ebook quando há PDF.

### 3.3 User Ebook (`api::user-ebook.user-ebook`)

| Atributo | Tipo | Descrição |
|----------|------|-----------|
| ebook | relation N:1 → ebook | Ebook liberado |
| user | relation N:1 → plugin::users-permissions.user | Usuário |
| progress_percentage | integer | Progresso (%) |
| last_page_read | integer | Última página lida |
| is_completed | boolean | Concluído |
| last_read_at | datetime | Última leitura |

- Vincula usuário ao ebook (liberação de acesso).

### 3.4 User (extensão `plugin::users-permissions.user`)

- Campos padrão: username, email, password, confirmed, blocked, role, etc.
- **Extensão**: relation `user_ebooks` (oneToMany → `api::user-ebook.user-ebook`).

### 3.5 Webhook Event (`api::webhook-event.webhook-event`)

- provider, event, external_id, processed, processed_at, payload (JSON).
- Índice único (provider, external_id) para idempotência.

### 3.6 Email Template (`api::email-template.email-template`)

- name (uid), subject, html (richtext). Opcional: text.
- Variáveis no HTML/text: `{{ nome_var }}`. Usado por `email-services.sendTemplate`.

---

## 4. APIs e rotas

### 4.1 REST

- **Ebook**: CRUD padrão + custom `getHomepageWidget` (lista publicados com paginação, populate cover).
- **Chapter**: CRUD padrão.
- **User Ebook**: CRUD padrão + **GET /api/user-ebooks/me** (lista ebooks do usuário autenticado).
- **Webhook**: **POST /api/webhooks/nuvemshop** (sem auth; validação HMAC).
- **Email Template**: CRUD padrão (admin).

Config REST global: `defaultLimit: 25`, `maxLimit: 100`, `withCount: true`.

### 4.2 GraphQL

- **Query `myEbooks`**: retorna lista de ebooks do usuário autenticado (JWT). Resolver usa `strapi.db.query('api::user-ebook.user-ebook')` com `user: user.id` e `populate: ['ebook']`.

---

## 5. Lifecycles do Ebook (fluxo PDF e EPUB)

Arquivo: `src/api/ebook/content-types/ebook/lifecycles.ts`.

### 5.1 afterCreate / afterUpdate

1. **extractPdfIfNeeded(result)**  
   - Se não houver `pdf_original`, sai.  
   - Se já existir `html_content` e `total_pages`, sai.  
   - Lê o arquivo PDF do disco (`public` + url do `pdf_original`).  
   - Usa `api::ebook.pdf-extract` (unpdf): `extractFromBuffer` / `extractFromBufferByPage`.  
   - Gera `html_content` com `buildHtml(text)` e atualiza o documento com `html_content` e `total_pages`.  
   - Cria/atualiza capítulos (Chapter) via `createChaptersForEbook` (sumário ou chapter-parser).

2. **extractEpubIfNeeded(result)**  
   - Se já existir `total_pages` (ex.: preenchido pelo PDF), sai.  
   - Se não houver `epub_original`, sai.  
   - Busca o documento com `populate: { epub_original: true }`, monta o caminho do arquivo em `public`, lê o EPUB.  
   - Chama `api::ebook.epub-extract.extractFromBuffer(buffer)` → retorna `{ totalPages }`.  
   - Atualiza apenas `total_pages` no documento.  
   - Não extrai conteúdo nem gera HTML/capítulos do EPUB; serve só para informar quantidade de páginas ao front.

### 5.2 beforeDelete

- Remove todos os **chapters** e **user_ebooks** relacionados ao ebook (por `documentId`).

### 5.3 Serviço EPUB (`api::ebook.epub-extract`)

- **Arquivo**: `src/api/ebook/services/epub-extract.ts`.  
- **Função**: `extractFromBuffer(buffer: Buffer): Promise<{ totalPages: number }>`.  
- Se a lib `epub2` estiver disponível: abre o EPUB, percorre capítulos, concatena texto e estima páginas (ex.: ~1800 caracteres por página).  
- Fallback: estimativa por tamanho do arquivo em bytes.  
- O front usa o campo `total_pages` do ebook (REST/GraphQL) para exibir a quantidade de páginas.

---

## 6. Webhook Nuvemshop

- **Rota**: POST `/api/webhooks/nuvemshop`.  
- **Autenticação**: header `x-linkedstore-hmac-sha256` com HMAC-SHA256 do body usando `NUVEMSHOP_WEBHOOK_SECRET`.  
- **Evento tratado**: `order/paid`.  
- **Fluxo** (em `api::webhook.webhook`):  
  1. Cria registro em `api::webhook-event.webhook-event` (provider, event, external_id, payload).  
  2. Busca pedido na API Nuvemshop (`api::webhook.nuvemshop.getOrder`).  
  3. **handleOrderBusinessLogic**: obtém email do cliente; cria usuário (users-permissions) se não existir; para cada produto do pedido, busca ebook por `external_id` (ou mapeamento equivalente) e cria `user-ebook` se não existir.  
  4. Atualiza pedido na Nuvemshop (note/tags).  
  5. Marca webhook_event como processado.  
  6. **sendEmails**: se usuário novo, envia template `create_password` com link de criar senha (`FRONTEND_URL/criar-senha?token=...`); se houver ebooks liberados, envia template `ebook_released` com lista de ebooks.

**Nota**: O serviço de webhook usa `strapi.db.query` e busca ebook por `external_id`. O schema atual do Ebook tem `sku` (unique); se a integração Nuvemshop usar ID do produto como referência, é necessário ter um campo `external_id` no Ebook ou mapear `product_id` ↔ `sku` no código.

---

## 7. Emails

- **Serviço**: `src/services/email/email-services.ts` (registrado como `api::email.email-service` ou equivalente).  
- **Método**: `sendTemplate(templateName, to, variables)`.  
- Busca template por `name` em `api::email-template.email-template`, substitui `{{ var }}` em `html`/`text`, envia via `strapi.plugin('email').service('email').send(...)`.  
- Templates usados no webhook: `create_password`, `ebook_released`.

---

## 8. Variáveis de ambiente (referência)

| Variável | Uso |
|----------|-----|
| HOST, PORT | Servidor (ex.: 0.0.0.0, 1337) |
| APP_KEYS, API_TOKEN_SALT, ADMIN_JWT_SECRET, JWT_SECRET, etc. | Strapi secrets |
| DATABASE_* | Conexão PostgreSQL (ou SQLite/MySQL) |
| NUVEMSHOP_WEBHOOK_SECRET | HMAC do webhook |
| NUVEMSHOP_API_BASE, NUVEMSHOP_ACCESS_TOKEN | API Nuvemshop (getOrder, updateOrder) |
| FRONTEND_URL | Base do front (ex.: link criar senha) |

Configuração do plugin de email (provider SMTP etc.) é feita no painel ou em config do Strapi.

---

## 9. Comandos

```bash
npm run develop   # Strapi em modo desenvolvimento
npm run build     # Build para produção
npm run start     # Iniciar em produção
npm run test:pdf  # Teste do pipeline PDF (tsx)
npm run test:summary  # Teste do pipeline de sumário
```

---

## 10. Resumo das alterações recentes (EPUB)

- **Objetivo**: ao enviar/salvar um ebook com `epub_original`, o sistema passa a calcular e gravar **apenas** o total de páginas em `total_pages`, para o front exibir essa informação (sem extração de conteúdo/HTML/capítulos do EPUB).
- **Implementação**:  
  - Novo serviço `epub-extract.ts` usando `epub2` para ler o EPUB e estimar páginas (texto concatenado / heurística); fallback por tamanho do arquivo.  
  - Em `lifecycles.ts`, após `extractPdfIfNeeded`, é chamado `extractEpubIfNeeded`: só preenche `total_pages` se ainda estiver vazio e houver `epub_original`.  
- **Prioridade**: se o PDF já tiver preenchido `total_pages`, o EPUB não sobrescreve.

Este documento descreve o estado atual do projeto após essas alterações.
