// import type { Core } from '@strapi/strapi';

export default {
  /**
   * An asynchronous register function that runs before
   * your application is initialized.
   *
   * This gives you an opportunity to extend code.
   */
    register({ strapi }) {
      const extensionService = strapi.plugin("graphql").service("extension");
  
      extensionService.use(() => ({
        typeDefs: `
          type Query {
            myChapter(documentId: ID!): Chapter
          }
        `,
        resolvers: {
          Query: {
            myChapter: async (_parent, args, ctx) => {
  
              const user = ctx.state.user;
              if (!user) throw new Error("Usuário não autenticado");
  
              const { documentId } = args;
  
              const chapter = await strapi.db
                .query("api::chapter.chapter")
                .findOne({
                  where: { documentId },
                  populate: { ebook: true }
                });
  
              if (!chapter) {
                throw new Error("Capítulo não encontrado");
              }
  
              const access = await strapi.db
                .query("api::user-ebook.user-ebook")
                .findOne({
                  where: {
                    user: user.id,
                    ebook: chapter.ebook.id
                  }
                });
  
              if (!access) {
                throw new Error("Sem acesso a este ebook");
              }
  
              return chapter;
            }
          }
        },
        resolversConfig: {
          "Query.myChapter": {
            auth: true
          }
        }
      }));
    },
  /**
   * An asynchronous bootstrap function that runs before
   * your application gets started.
   *
   * This gives you an opportunity to set up your data model,
   * run jobs, or perform some special logic.
   */
  bootstrap(/* { strapi }: { strapi: Core.Strapi } */) {},
};
