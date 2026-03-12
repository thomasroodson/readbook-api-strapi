/**
 * user-ebook service
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreService(
  'api::user-ebook.user-ebook',
  ({ strapi }) => ({
    async findUserEbooks(userId: number) {
      return await strapi.entityService.findMany(
        'api::user-ebook.user-ebook',
        {
          filters: {
            user: {
              id: userId,
            },
          },
          populate: ['ebook'],
        }
      );
    },
  })
);
