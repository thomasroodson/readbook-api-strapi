/**
 * Lifecycles do content-type Ebook.
 *
 * - PDF: ao criar/atualizar com pdf_original, extrai texto, formata HTML,
 *   preenche html_content/total_pages e cria capítulos (Chapter).
 * - EPUB: ao criar/atualizar com epub_original, apenas calcula e grava total_pages
 *   (sem extração de conteúdo; o leitor usa o arquivo diretamente).
 * - Exclusão: beforeDelete remove chapters e user_ebooks relacionados.
 */

import type { Core } from '@strapi/strapi';
import * as path from 'node:path';
import { readFile, mkdir, rename } from 'node:fs/promises';
import { buildHtml } from '../../services/html-builder';
import { parseChapters } from '../../services/chapter-parser';
import { extractSummaryFromPages } from '../../services/extract-summary';
import { splitContentByChapter } from '../../services/split-content-by-chapter';

type EbookResult = {
  documentId?: string;
  id?: number;
  pdf_original?: unknown;
  epub_original?: unknown;
  html_content?: string | null;
  total_pages?: number | null;
  pdf_internal_path?: string | null;
  epub_internal_path?: string | null;
};

type BeforeDeleteParams = {
  documentId?: string;
  where?: { documentId?: string; id?: number };
  id?: number;
};

export default {
  async afterCreate(event: { result: EbookResult }) {
    await extractPdfIfNeeded(event.result);
    await extractEpubIfNeeded(event.result);
  },

  async afterUpdate(event: { result: EbookResult }) {
    await extractPdfIfNeeded(event.result);
    await extractEpubIfNeeded(event.result);
  },

  async beforeDelete(event: { params?: BeforeDeleteParams }) {
    await deleteRelatedOnEbookDelete(event.params);
  },
};

function getDocumentIdFromParams(params?: BeforeDeleteParams): string | null {
  if (!params) return null;
  const id =
    params.documentId ??
    params.where?.documentId ??
    (params.where?.id != null ? String(params.where.id) : null) ??
    (params.id != null ? String(params.id) : null);
  return id || null;
}

async function deleteRelatedOnEbookDelete(params?: BeforeDeleteParams): Promise<void> {
  const strapi = (global as any).strapi as Core.Strapi;
  if (!strapi) return;

  const documentId = getDocumentIdFromParams(params);
  if (!documentId) return;

  const chapterUid = 'api::chapter.chapter';
  const userEbookUid = 'api::user-ebook.user-ebook';

  try {
    const chapters = await (strapi.documents as any)(chapterUid).findMany({
      filters: { ebook: { documentId: { $eq: documentId } } },
    });
    for (const ch of chapters as { documentId: string }[]) {
      await (strapi.documents as any)(chapterUid).delete({ documentId: ch.documentId });
    }
  } catch (e) {
    strapi.log.warn(
      `[ebook lifecycles] Erro ao excluir capítulos: ${(e as Error).message}`
    );
  }

  try {
    const userEbooks = await (strapi.documents as any)(userEbookUid).findMany({
      filters: { ebook: { documentId: { $eq: documentId } } },
    });
    for (const ue of userEbooks as { documentId: string }[]) {
      await (strapi.documents as any)(userEbookUid).delete({ documentId: ue.documentId });
    }
  } catch (e) {
    strapi.log.warn(
      `[ebook lifecycles] Erro ao excluir user_ebooks: ${(e as Error).message}`
    );
  }
}

async function extractPdfIfNeeded(result: EbookResult): Promise<void> {
  const strapi = (global as any).strapi as Core.Strapi;
  if (!strapi) return;

  const pdfOriginalId = result.pdf_original;
  if (!pdfOriginalId) return;

  const hasContent =
    result.html_content != null &&
    String(result.html_content).trim() !== '' &&
    result.total_pages != null;

  if (hasContent) return;

  const docId = result.documentId ?? result.id;
  if (docId == null) return;

  const uid = 'api::ebook.ebook' as const;
  const doc = await strapi.documents(uid).findOne({
    documentId: String(docId),
    populate: { pdf_original: true },
  });
  const docWithPdf = doc as typeof doc & { pdf_original?: { url?: string; id?: number } };
  if (!docWithPdf || !docWithPdf.pdf_original) return;

  const file = docWithPdf.pdf_original;
  const url = file?.url;
  if (!url || typeof url !== 'string') return;

  const existingInternalPath = result.pdf_internal_path || null;

  const publicDir = path.join(process.cwd(), 'public');
  const filePath = path.join(publicDir, url.replace(/^\//, ''));
  const storageDir = path.join(process.cwd(), 'storage', 'ebooks');
  let internalPath = existingInternalPath || null;

  let buffer: Buffer;
  try {
    if (internalPath) {
      buffer = await readFile(internalPath);
    } else {
      buffer = await readFile(filePath);

      try {
        await mkdir(storageDir, { recursive: true });
        const filename = path.basename(url);
        const targetPath = path.join(storageDir, filename);
        await rename(filePath, targetPath);
        internalPath = targetPath;
      } catch (moveErr) {
        strapi.log.warn(
          `[ebook lifecycles] Não foi possível mover o PDF para storage interno (${filePath}): ${
            (moveErr as Error).message
          }`
        );
        internalPath = filePath;
      }
    }
  } catch (e) {
    strapi.log.warn(
      `[ebook lifecycles] Não foi possível ler o PDF (${internalPath || filePath}): ${
        (e as Error).message
      }`
    );
    return;
  }

  const pdfExtract = strapi.service('api::ebook.pdf-extract') as {
    extractFromBuffer: (buffer: Buffer) => Promise<{ text: string; totalPages: number }>;
    extractFromBufferByPage: (
      buffer: Buffer
    ) => Promise<{ pages: string[]; totalPages: number }>;
  };
  if (!pdfExtract?.extractFromBuffer) {
    strapi.log.warn('[ebook lifecycles] Serviço api::ebook.pdf-extract não encontrado.');
    return;
  }

  let text: string;
  let totalPages: number;
  let pages: string[] | null = null;

  try {
    const byPage = await pdfExtract.extractFromBufferByPage?.(buffer);
    if (byPage?.pages?.length) {
      pages = byPage.pages;
      totalPages = byPage.totalPages;
      text = pages.join('\n\n');
    } else {
      const extracted = await pdfExtract.extractFromBuffer(buffer);
      text = extracted.text;
      totalPages = extracted.totalPages;
    }
  } catch (e) {
    strapi.log.error(
      `[ebook lifecycles] Erro ao extrair PDF do ebook ${docId}:`,
      e
    );
    return;
  }

  const htmlContent = buildHtml(text);

  try {
    await strapi.documents(uid).update({
      documentId: String(docId),
      data: {
        pdf_internal_path: internalPath,
        html_content: htmlContent,
        total_pages: totalPages,
      },
    });
  } catch (e) {
    strapi.log.error(
      `[ebook lifecycles] Erro ao atualizar html_content/total_pages do ebook ${docId}:`,
      e
    );
    return;
  }

  await createChaptersForEbook(strapi, String(docId), text, pages, totalPages);
}

async function extractEpubIfNeeded(result: EbookResult): Promise<void> {
  const strapi = (global as any).strapi as Core.Strapi;
  if (!strapi) return;

  const epubOriginalId = result.epub_original;
  if (!epubOriginalId) return;

  const docId = result.documentId ?? result.id;
  if (docId == null) return;

  const uid = 'api::ebook.ebook' as const;

  let doc: unknown;
  try {
    doc = await strapi.documents(uid).findOne({
      documentId: String(docId),
      populate: { epub_original: true },
    });
  } catch (e) {
    strapi.log.warn(
      `[ebook lifecycles] Não foi possível carregar o documento para EPUB (${docId}): ${
        (e as Error).message
      }`
    );
    return;
  }

  const docWithEpub = doc as typeof doc & { epub_original?: { url?: string; id?: number } };
  if (!docWithEpub || !docWithEpub.epub_original) return;

  const file = docWithEpub.epub_original;
  const url = file?.url;
  if (!url || typeof url !== 'string') return;

  const existingInternalPath = result.epub_internal_path || null;

  const publicDir = path.join(process.cwd(), 'public');
  const filePath = path.join(publicDir, url.replace(/^\//, ''));
  const storageDir = path.join(process.cwd(), 'storage', 'ebooks');
  let internalPath = existingInternalPath || null;

  let buffer: Buffer;
  try {
    if (internalPath) {
      buffer = await readFile(internalPath);
    } else {
      buffer = await readFile(filePath);

      try {
        await mkdir(storageDir, { recursive: true });
        const filename = path.basename(url);
        const targetPath = path.join(storageDir, filename);
        await rename(filePath, targetPath);
        internalPath = targetPath;
      } catch (moveErr) {
        strapi.log.warn(
          `[ebook lifecycles] Não foi possível mover o EPUB para storage interno (${filePath}): ${
            (moveErr as Error).message
          }`
        );
        internalPath = filePath;
      }
    }
  } catch (e) {
    strapi.log.warn(
      `[ebook lifecycles] Não foi possível ler o EPUB (${internalPath || filePath}): ${
        (e as Error).message
      }`
    );
    return;
  }

  const epubExtract = strapi.service('api::ebook.epub-extract') as {
    extractFromBuffer: (
      buffer: Buffer
    ) => Promise<{ totalPages: number; chapters?: { title: string; contentHtml: string; href?: string; order: number }[] }>;
  };

  if (!epubExtract?.extractFromBuffer) {
    strapi.log.warn('[ebook lifecycles] Serviço api::ebook.epub-extract não encontrado.');
    return;
  }

  let totalPages: number;
  let chapters:
    | { title: string; contentHtml: string; href?: string; order: number }[]
    | undefined;

  try {
    const extracted = await epubExtract.extractFromBuffer(buffer);
    totalPages = extracted.totalPages;
    chapters = extracted.chapters;
  } catch (e) {
    strapi.log.error(
      `[ebook lifecycles] Erro ao extrair total de páginas do EPUB do ebook ${docId}:`,
      e
    );
    return;
  }

  if (!Number.isFinite(totalPages) || totalPages <= 0) {
    strapi.log.warn(
      `[ebook lifecycles] Total de páginas inválido (${totalPages}) ao processar EPUB do ebook ${docId}.`
    );
    return;
  }

  try {
    await strapi.documents(uid).update({
      documentId: String(docId),
      data: {
        epub_internal_path: internalPath,
        total_pages: totalPages,
      },
    });
  } catch (e) {
    strapi.log.error(
      `[ebook lifecycles] Erro ao atualizar total_pages via EPUB do ebook ${docId}:`,
      e
    );
  }

  if (chapters && chapters.length > 0) {
    await createEpubChaptersForEbook(strapi, String(docId), chapters);
  }
}

async function createEpubChaptersForEbook(
  strapi: Core.Strapi,
  ebookDocumentId: string,
  chapters: { title: string; contentHtml: string; href?: string; order: number }[]
): Promise<void> {
  const epubChapterUid = 'api::epub-chapter.epub-chapter';

  try {
    const existing = await (strapi.documents as any)(epubChapterUid).findMany({
      filters: { ebook: { documentId: { $eq: ebookDocumentId } } },
    });
    for (const ch of existing as { documentId: string }[]) {
      await (strapi.documents as any)(epubChapterUid).delete({
        documentId: ch.documentId,
      });
    }
  } catch (e) {
    strapi.log.warn(
      `[ebook lifecycles] Ao remover EPUB capítulos antigos (pode não existir): ${
        (e as Error).message
      }`
    );
  }

  for (const ch of chapters) {
    try {
      await (strapi.documents as any)(epubChapterUid).create({
        data: {
          title: ch.title,
          content_html: ch.contentHtml,
          order: ch.order,
          resource_href: ch.href ?? null,
          ebook: { connect: [{ documentId: ebookDocumentId }] },
        },
      });
    } catch (e) {
      strapi.log.error(
        `[ebook lifecycles] Erro ao criar EPUB capítulo "${ch.title}":`,
        e
      );
    }
  }
}

async function createChaptersForEbook(
  strapi: Core.Strapi,
  ebookDocumentId: string,
  rawText: string,
  pages: string[] | null,
  totalPages: number
): Promise<void> {
  const chapterUid = 'api::chapter.chapter';

  try {
    const existing = await (strapi.documents as any)(chapterUid).findMany({
      filters: { ebook: { documentId: { $eq: ebookDocumentId } } },
    });
    for (const ch of existing as { documentId: string }[]) {
      await (strapi.documents as any)(chapterUid).delete({
        documentId: ch.documentId,
      });
    }
  } catch (e) {
    strapi.log.warn(
      `[ebook lifecycles] Ao remover capítulos antigos (pode não existir): ${(e as Error).message}`
    );
  }

  let chapters: { title: string; content: string; order: number; initialPage?: number }[];

  if (pages?.length) {
    const entries = extractSummaryFromPages(pages);
    if (entries.length > 0) {
      chapters = splitContentByChapter(pages, entries, totalPages);
    } else {
      chapters = parseChapters(rawText);
    }
  } else {
    chapters = parseChapters(rawText);
  }

  for (const ch of chapters) {
    try {
      await (strapi.documents as any)(chapterUid).create({
        data: {
          title: ch.title,
          content: ch.content,
          order: ch.order,
          initialPage: ch.initialPage ?? null,
          ebook: { connect: [{ documentId: ebookDocumentId }] },
        },
      });
    } catch (e) {
      strapi.log.error(
        `[ebook lifecycles] Erro ao criar capítulo "${ch.title}":`,
        e
      );
    }
  }
}
