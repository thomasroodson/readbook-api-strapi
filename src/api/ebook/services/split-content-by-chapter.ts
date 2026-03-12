/**
 * Divide o conteúdo do PDF em capítulos com base nas entradas do sumário.
 * Usa o array de páginas e as entradas extraídas do sumário.
 */

import type { SummaryEntry } from './extract-summary';

export interface ChapterWithContent {
  title: string;
  content: string;
  order: number;
  initialPage: number;
}

function normalizeSpacing(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Divide o conteúdo por capítulo usando as entradas do sumário.
 * Cada capítulo inclui o texto das páginas entre initialPage e a initialPage do próximo.
 */
export function splitContentByChapter(
  pages: string[],
  entries: SummaryEntry[],
  totalPages: number
): ChapterWithContent[] {
  if (!pages?.length || !entries?.length) return [];

  const chapters: ChapterWithContent[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const startPage = Math.max(1, Math.min(entry.initialPage, totalPages));
    const endPage =
      i + 1 < entries.length
        ? Math.max(startPage, Math.min(entries[i + 1].initialPage - 1, totalPages))
        : totalPages;

    const pageTexts: string[] = [];
    for (let p = startPage; p <= endPage; p++) {
      const idx = p - 1;
      if (idx >= 0 && idx < pages.length && pages[idx]) {
        pageTexts.push(pages[idx]);
      }
    }

    const content = normalizeSpacing(pageTexts.join('\n\n'));

    chapters.push({
      title: entry.title,
      content: content || '(sem conteúdo)',
      order: i,
      initialPage: startPage,
    });
  }

  return chapters;
}

export default {
  splitContentByChapter,
};
