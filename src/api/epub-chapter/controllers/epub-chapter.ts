/**
 * epub-chapter controller
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreController('api::epub-chapter.epub-chapter' as any, ({ strapi }) => ({
  async find(ctx) {
    const { ebookId, page = '1', pageSize = '1' } = ctx.query as {
      ebookId?: string;
      page?: string;
      pageSize?: string;
    };

    const currentPage = Math.max(1, parseInt(page || '1', 10) || 1);
    const limit = Math.min(10, Math.max(1, parseInt(pageSize || '1', 10) || 1));
    const start = (currentPage - 1) * limit;

    const epubChapterUid = 'api::epub-chapter.epub-chapter';

    const where: Record<string, unknown> = {};

    if (ebookId) {
      where.ebook = {
        documentId: {
          $eq: String(ebookId),
        },
      };
    }

    const [results, total] = await Promise.all([
      (strapi.documents as any)(epubChapterUid).findMany({
        filters: where,
        sort: { order: 'asc' },
        start,
        limit,
      }),
      (strapi.documents as any)(epubChapterUid).count({
        filters: where,
      }),
    ]);

    ctx.body = {
      data: results,
      meta: {
        pagination: {
          page: currentPage,
          pageSize: limit,
          pageCount: Math.max(1, Math.ceil(total / limit)),
          total,
        },
      },
    };
  },

  async findOne(ctx) {
    const { id } = ctx.params as { id: string };

    const epubChapterUid = 'api::epub-chapter.epub-chapter';

    const entity = await (strapi.documents as any)(epubChapterUid).findOne({
      documentId: id,
    });

    if (!entity) {
      ctx.notFound('EPUB chapter not found');
      return;
    }

    ctx.body = {
      data: entity,
    };
  },
}));

