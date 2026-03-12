/**
 * epub-chapter router
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreRouter('api::epub-chapter.epub-chapter' as any, {
  config: {
    find: {
      policies: [],
      middlewares: [],
    },
    findOne: {
      policies: [],
      middlewares: [],
    },
  },
});

