# ebooks-api

API em **Strapi 5** para gestão de ebooks, capítulos e liberação de acesso para usuários. O projeto integra:

- **Strapi 5 (Node.js)** como backend
- **PostgreSQL** como banco de dados
- **Nuvemshop** como origem de pedidos pagos (webhook)
- Pipeline de **PDF/EPUB** para extração de conteúdo e criação de capítulos

---

## Mapa de fluxo (alto nível)

```text
Compra na Nuvemshop
        │
        ▼
Webhook de pedido pago (Nuvemshop → /api/webhook)
        │
        ▼
Serviço de webhook
  ├─ Cria / vincula usuário (Strapi Users)
  ├─ Mapeia itens do pedido → ebooks
  └─ Cria vínculos user-ebook
        │
        ▼
Liberação de acesso
  ├─ Usuário autenticado (JWT)
  └─ Pode listar e ler capítulos dos ebooks liberados

Upload de PDF (admin → content-type ebook)
        │
        ▼
Lifecycle do ebook
  ├─ Extrai texto/HTML do PDF
  ├─ Gera html_content e resumo
  └─ Divide conteúdo em capítulos (chapter / epub-chapter)
        │
        ▼
API de leitura (REST/GraphQL)
  └─ Frontend consome lista de ebooks e capítulos,
     respeitando vínculos user-ebook e autenticação
```

---

## Visão geral

- **Autenticação e usuários**
  - Usuários autenticam via endpoints padrão do Strapi (`/api/auth/*`).
  - A role de usuários da aplicação é baseada em `Authenticated`.
  - Dados de permissão de leitura de ebooks/capítulos ficam associados à entidade de vínculo `user-ebook`.

- **Gestão de ebooks**
  - Conteúdo principal em `ebook`:
    - Metadados (título, slug, etc.)
    - Arquivo PDF original
    - Conteúdos derivados (`html_content`, resumo, capítulos).
  - Lifecycles do content-type `ebook` coordenam o pipeline de extração ao salvar/remover registros.

- **Capítulos**
  - **PDF**: capítulos são gerados a partir do conteúdo extraído (texto/HTML) e divididos por regras de capítulo.
  - **EPUB**: capítulos são servidos a partir do content-type `epub-chapter`, ligado ao ebook.

- **Liberação de acesso**
  - Entidade `user-ebook` representa a relação entre um usuário e um ebook liberado.
  - Todos os checks de “pode ler este ebook/capítulo?” passam por este vínculo.

- **Webhooks Nuvemshop**
  - Recebe eventos de **pedido pago**.
  - Cria ou vincula usuário a partir dos dados do pedido.
  - Libera ebooks comprados (criando registros `user-ebook`).
  - Dispara emails (por template) para criação de senha e notificação de ebook liberado.

---

## Fluxos principais

### 1. Fluxo de compra (Nuvemshop → acesso ao ebook)

1. Cliente realiza a compra na Nuvemshop.
2. Nuvemshop envia **webhook de pedido pago** para este backend.
3. O serviço de webhook:
   - Localiza ou cria o usuário no Strapi.
   - Mapeia os itens do pedido para ebooks configurados.
   - Cria registros `user-ebook` para cada ebook adquirido.
4. São enfileirados/envia-se emails:
   - Criação/definição de senha (para novos usuários).
   - Confirmação de liberação dos ebooks.

### 2. Fluxo de upload de ebook (PDF)

1. Admin faz upload de um PDF no content-type `ebook`.
2. O lifecycle do `ebook` detecta o novo arquivo.
3. O serviço de extração:
   - Usa a ferramenta de extração (por exemplo, `unpdf`) para obter texto/HTML.
   - Gera `html_content` consolidado.
   - Dispara o serviço de divisão em **capítulos** (por headings ou regras configuradas).
4. Capítulos gerados ficam disponíveis para leitura através da API (REST/GraphQL) respeitando as permissões de `user-ebook`.

### 3. Fluxo de leitura de capítulos

1. O cliente (frontend/app) envia requisições autenticadas com JWT de usuário.
2. A API verifica:
   - Se o usuário está autenticado.
   - Se existe `user-ebook` para o ebook solicitado.
3. Sendo autorizado, retorna:
   - Lista de capítulos do ebook.
   - Conteúdo de um capítulo específico (PDF extraído ou EPUB).

---

## Estrutura de pastas (resumo)

- `config/`
  - Configurações padrão do Strapi: banco de dados, plugins, server, middlewares, etc.
- `src/index.ts`
  - Ponto de entrada do Strapi.
- `src/api/ebook/`
  - `content-types/ebook/` – schema e lifecycles do ebook.
  - `services/` – serviços de extração (`pdf-extract`, `epub-extract`), construção de HTML, divisão em capítulos e resumo.
  - `controllers/` e `routes/` – endpoints REST para ebooks.
- `src/api/epub-chapter/`
  - Content-type para capítulos EPUB vinculados a ebooks.
- `src/api/chapter/`
  - Content-type para capítulos gerados a partir de PDFs.
- `src/api/user-ebook/`
  - Modelagem da relação usuário ↔ ebook.
  - Rotas para consultar ebooks liberados e dados “meus ebooks”.
- `src/api/webhook/`
  - Recebimento e tratamento de webhooks (ex.: Nuvemshop).
- `src/services/email/`
  - Serviços utilitários para envio de emails via plugin de email configurado.
- `tests/`
  - Scripts de teste/manual para pipeline de extração (por exemplo, `epub-extract.run.ts`, `pdf-extract.run.ts`, etc.).

---

## Requisitos

- **Node.js** >= 20
- **PostgreSQL**
- Plugin de email do Strapi configurado
- Variáveis de ambiente:
  - `DATABASE_*`
  - `NUVEMSHOP_*`
  - `FRONTEND_URL`

---

## Comandos de desenvolvimento

```bash
# Desenvolvimento (com reload)
npm run develop

# Build de produção
npm run build

# Servidor em produção
npm run start
```
