import { factories } from '@strapi/strapi';

export default factories.createCoreController(
    'api::user-ebook.user-ebook',
    ({ strapi }) => ({
      async me(ctx) {
        const user = ctx.state.user;
  
        if (!user) {
          return ctx.unauthorized();
        }
  
        const data = await strapi
          .service('api::user-ebook.user-ebook')
          .findUserEbooks(user.id);
  
        return this.transformResponse(data);
      },
    })
  );