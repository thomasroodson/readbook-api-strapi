# ebooks-api

API em **Strapi 5** para gestão de ebooks, capítulos e liberação para usuários. Inclui integração com Nuvemshop (webhook de pedido pago), envio de emails por templates e pipeline automático de PDF (extração de texto, HTML e capítulos).

- **REST** e **GraphQL** em `/api` e `/graphql`
- **Webhook** Nuvemshop: pedido pago → criação/vinculação de usuário, liberação de ebooks, emails (criar senha / ebook liberado)
- **Lifecycles** do ebook: upload de PDF → extração (unpdf), geração de `html_content` e capítulos; exclusão em cascata
 
## Requisitos
 
- Node.js >= 20
- PostgreSQL
- Variáveis de ambiente: `DATABASE_*`, `NUVEMSHOP_*`, `FRONTEND_URL`, plugin email configurado
 
## Comandos
 
```bash
# Desenvolvimento (com reload)
npm run develop
 
# Produção
npm run build
npm run start
```
 
## Documentação da API para clientes
 
Para rotas, exemplos de requisições REST/GraphQL e detalhes de autenticação, consulte: **[DOCS-API-CLIENTE.md](./DOCS-API-CLIENTE.md)**.
