# Documentação de Consumo da API – REST e GraphQL

API em Strapi 5 para autenticação, gestão de usuários, liberação de ebooks e leitura por capítulos (PDF/EPUB).

- URL base (exemplo): `https://sua-api.com`
- REST: prefixo `/api/*`
- GraphQL: endpoint único `/graphql`

---

## 1. Autenticação (REST – Users & Permissions)

Mesmo usando GraphQL para dados, a forma mais simples de autenticar é via REST do plugin `users-permissions`.

### 1.1 Registro de usuário

**Endpoint**

- `POST /api/auth/local/register`

> **Importante – quem cria usuários**  
> - O app **não** cria usuários diretamente; a criação é feita apenas pelo **painel admin** do Strapi ou por **integrações backend** (ex.: Nuvemshop, jobs internos) usando credenciais/tokens próprios.  
> - O front **nunca envia o campo `role`**. O backend sempre define o role correto.  

**Request**

```http
POST /api/auth/local/register
Content-Type: application/json

{
  "username": "joao",
  "email": "joao@example.com",
  "password": "minha-senha-forte"
}
```

**Resposta (principal)**

```json
{
  "jwt": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "username": "joao",
    "email": "joao@example.com"
  }
}
```

> **Observação sobre roles**  
> - Configure no painel do Strapi a **role padrão de registro** como `Authenticated`.  
> - Se criar usuários via código (webhook/admin), associe explicitamente a role `Authenticated` (ou outra role autenticada apropriada).  
> - Nenhum usuário do app deve utilizar a role `Public` para navegação normal; `Public` serve apenas para endpoints realmente públicos (que neste projeto não incluem leitura de ebooks).

### 1.2 Login

**Endpoint**

- `POST /api/auth/local`

**Request**

```http
POST /api/auth/local
Content-Type: application/json

{
  "identifier": "joao@example.com",
  "password": "minha-senha-forte"
}
```

**Resposta**

Igual ao registro: `jwt` + `user`.

Esse `jwt` deve ser enviado em TODAS as requests autenticadas (REST e GraphQL):

```http
Authorization: Bearer <JWT>
```

---

## 2. Fluxo REST principal

### 2.1 Listar ebooks do usuário (REST)

Existe um atalho REST para listar as liberações (`user-ebook`) do usuário autenticado.

**Endpoint**

- `GET /api/user-ebooks/me`

**Headers**

```http
GET /api/user-ebooks/me
Authorization: Bearer <JWT>
```

**Resposta (exemplo simplificado)**

```json
{
  "data": [
    {
      "id": 10,
      "attributes": {
        "progress_percentage": 35,
        "last_page_read": 42,
        "is_completed": false,
        "ebook": {
          "data": {
            "id": 5,
            "attributes": {
              "title": "Meu Ebook",
              "slug": "meu-ebook",
              "cover": {
                "data": {
                  "attributes": {
                    "url": "/uploads/capas/meu-ebook.jpg"
                  }
                }
              },
              "total_pages": 120
            }
          }
        }
      }
    }
  ]
}
```

### 2.2 REST para capítulos (uso interno/backend)

> **Importante:** os endpoints REST de capítulos são pensados para **uso interno/backend/admin**.  
> O front público **não deve** consumir diretamente `/api/chapters` ou `/api/epub-chapters`.  
> O acesso deve ser protegido por Roles & Permissions e, se necessário, policies que verifiquem a existência de um `user-ebook` para o par usuário/ebook.

Se em algum momento você expuser esses endpoints REST para automações internas, mantenha as permissões assim:

- **Role `Public`**: nenhuma permissão em `chapter`/`epub-chapter`.  
- **Role `Authenticated`**: apenas o mínimo necessário e, preferencialmente, sem `find`/`findOne` genéricos expostos ao front.  

O caminho recomendado para leitura no front é via **GraphQL** usando as queries que verificam o JWT e o vínculo em `user-ebook` (por exemplo, `myEbooks` + queries de ebook/capítulos), em vez de chamadas REST diretas a capítulos.

---

## 3. GraphQL – visão geral

- Endpoint único: `POST /graphql`
- Headers:

```http
POST /graphql
Content-Type: application/json
Authorization: Bearer <JWT>
```

**Formato da request**

```json
{
  "query": "query MyQuery { ... }",
  "variables": { "...": "..." }
}
```

---

## 4. GraphQL – Ebooks do usuário (query `myEbooks`)

Há uma query custom `myEbooks` que retorna os ebooks aos quais o usuário autenticado tem acesso, baseada na coleção `user-ebook`.

### 4.1 Query `myEbooks`

```graphql
query MyEbooks {
  myEbooks {
    id
    progress_percentage
    last_page_read
    is_completed
    last_read_at
    ebook {
      id
      title
      slug
      cover {
        url
      }
      total_pages
    }
  }
}
```

**Uso típico no front**

1. Após login (REST), guardar o `jwt`.
2. Chamar `myEbooks` com o header `Authorization: Bearer <JWT>`.
3. Montar a “estante” do usuário com base na lista retornada.

---

## 5. GraphQL – Permitir acesso a um livro (criar `user-ebook`)

Normalmente isso é feito pelo backend (webhook Nuvemshop, painel admin, etc.), não pelo cliente final. Ainda assim, segue o formato de mutation:

### 5.1 Mutation `createUserEbook`

```graphql
mutation GrantEbookToUser($data: UserEbookInput!) {
  createUserEbook(data: $data) {
    data {
      id
      attributes {
        progress_percentage
        is_completed
        ebook {
          data {
            id
            attributes {
              title
              slug
            }
          }
        }
        user {
          data {
            id
            attributes {
              username
              email
            }
          }
        }
      }
    }
  }
}
```

**Variables (exemplo)**

```json
{
  "data": {
    "ebook": 5,
    "user": 1,
    "progress_percentage": 0,
    "last_page_read": 0,
    "is_completed": false
  }
}
```

---

## 6. GraphQL – Abrir um ebook (metadados + índice)

Para montar a tela de leitura, o fluxo recomendado é:

1. Carregar o ebook com seus capítulos (PDF: `chapters`; EPUB: `epub_chapters`).
2. A partir do índice, buscar o conteúdo capítulo a capítulo.

### 6.1 Query `ebook` com capítulos

```graphql
query GetEbookWithChapters($id: ID!) {
  ebook(id: $id) {
    data {
      id
      attributes {
        title
        description
        total_pages
        chapters {
          data {
            id
            attributes {
              title
              order
              initialPage
            }
          }
        }
        epub_chapters {
          data {
            id
            attributes {
              title
              order
            }
          }
        }
      }
    }
  }
}
```

**Variables**

```json
{
  "id": "5"
}
```

O front pode usar:

- `chapters` → leitura baseada no texto do PDF.
- `epub_chapters` → leitura baseada no HTML do EPUB (com imagens/estilos).

---

## 7. GraphQL – Carregar conteúdo de um capítulo (EPUB)

Depois de ter o índice (`epub_chapters`), o leitor abre um capítulo de cada vez:

### 7.1 Query `epubChapter`

```graphql
query GetEpubChapter($id: ID!) {
  epubChapter(id: $id) {
    data {
      id
      attributes {
        title
        order
        content_html
        resource_href
      }
    }
  }
}
```

**Uso no front**

- Renderizar `content_html` em um container seguro (por exemplo, usando um componente que trate de sanitização).
- Usar `order` para navegar anterior/próximo.

---

## 8. GraphQL – Atualizar progresso de leitura (`user-ebook`)

O progresso de leitura é rastreado em `user-ebook`:

- `progress_percentage` (0–100)
- `last_page_read`
- `is_completed`
- `last_read_at`

### 8.1 Mutation `updateUserEbook`

```graphql
mutation UpdateReadingProgress($id: ID!, $data: UserEbookInput!) {
  updateUserEebook(id: $id, data: $data) {
    data {
      id
      attributes {
        progress_percentage
        last_page_read
        is_completed
        last_read_at
      }
    }
  }
}
```

> Atenção: o nome exato da mutation (`updateUserEebook` vs `updateUserEbook`) depende do schema GraphQL gerado pelo Strapi; verifique no Playground/SDL.

**Variables (exemplo)**

```json
{
  "id": "10",
  "data": {
    "progress_percentage": 35,
    "last_page_read": 42,
    "is_completed": false
  }
}
```

**Fluxo típico**

1. Obter o `id` do `user-ebook` via `myEbooks`.
2. Ao trocar de capítulo/página, recalcular o progresso.
3. Enviar a mutation com os novos valores.

---

## 9. Resumo dos fluxos do Front-end

### 9.1 Fluxo completo – do login à leitura

1. **Registro/Login (REST)**  
   - `POST /api/auth/local/register` ou `POST /api/auth/local` → salvar `jwt`.

2. **Carregar estante do usuário (GraphQL)**  
   - `query MyEbooks` → lista de `user-ebooks` + dados básicos do `ebook`.

3. **Abrir um ebook**  
   - `query GetEbookWithChapters(id)` → obter índice (`chapters` / `epub_chapters`).

4. **Ler um capítulo (EPUB)**  
   - `query GetEpubChapter(id)` → obter `content_html`.

5. **Marcar progresso**  
   - `mutation UpdateReadingProgress(idUserEbook, data)` → atualizar `progress_percentage`, `last_page_read`, `is_completed`.

Com esses endpoints REST e operações GraphQL, o front-end consegue implementar autenticação, liberação de acesso, listagem de ebooks do usuário, leitura por capítulos (PDF/EPUB) e rastreamento de progresso de forma segura, sem expor os arquivos originais (PDF/EPUB) para download direto.

