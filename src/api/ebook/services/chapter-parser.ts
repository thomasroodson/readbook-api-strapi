/**
 * Parse do texto extraído em capítulos separados.
 * Usado para popular a collection Chapter.
 */

export interface ParsedChapter {
  title: string;
  content: string;
  order: number;
}

const CHAPTER_PATTERNS = [
  /^capítulo\s+\d+/i,
  /^cap\.\s*\d+/i,
  /^capitulo\s+\d+/i,
];

function isChapterTitle(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return (
    CHAPTER_PATTERNS.some((re) => re.test(trimmed)) ||
    trimmed.toLowerCase().includes('capítulo')
  );
}

function normalizeSpacing(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Divide o texto em capítulos.
 * Cada ocorrência de linha com "Capítulo" inicia um novo capítulo.
 */
export function parseChapters(rawText: string): ParsedChapter[] {
  if (!rawText || typeof rawText !== 'string') return [];

  const lines = rawText.split(/\r?\n/);
  const chapters: ParsedChapter[] = [];
  let currentTitle = '';
  let currentContent: string[] = [];
  let order = 0;

  const MAX_TITLE_LENGTH = 255;

  const flushChapter = () => {
    const content = normalizeSpacing(currentContent.join(' '));
    if (currentTitle || content) {
      const title = (currentTitle || `Capítulo ${order + 1}`).slice(0, MAX_TITLE_LENGTH);
      chapters.push({
        title,
        content,
        order,
      });
      order++;
    }
    currentTitle = '';
    currentContent = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (isChapterTitle(trimmed)) {
      flushChapter();
      currentTitle = trimmed;
      continue;
    }

    if (trimmed) {
      currentContent.push(trimmed);
    }
  }

  flushChapter();
  return chapters;
}

export default { parseChapters };
