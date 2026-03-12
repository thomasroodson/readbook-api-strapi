/**
 * ebook controller
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreController('api::ebook.ebook', ({ strapi }) => ({
  async getHomepageWidget(ctx) {
    const uid = 'api::ebook.ebook' as const;
    const page = Math.max(1, Number(ctx.query?.page) || 1);
    const pageSize = Math.min(25, Math.max(1, Number(ctx.query?.pageSize) || 10));

    const filters = { publishedAt: { $notNull: true } };
    const start = (page - 1) * pageSize;

    const [results, total] = await Promise.all([
      strapi.documents(uid).findMany({
        filters,
        sort: ['publishedAt:desc' as const],
        start,
        limit: pageSize,
        populate: { cover: true },
      }),
      strapi.documents(uid).count({ filters }),
    ]);

    const pageCount = Math.ceil(total / pageSize) || 1;

    ctx.body = {
      data: results,
      meta: {
        pagination: {
          page,
          pageSize,
          pageCount,
          total,
        },
      },
    };
  },
}));
