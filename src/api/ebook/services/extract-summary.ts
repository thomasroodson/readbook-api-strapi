/**
 * Extrai entradas do sumário (índice) do PDF.
 * Parseia títulos e números de página para permitir divisão por capítulo.
 */

export interface SummaryEntry {
  title: string;
  initialPage: number;
}

/** Regex: título + pontilhados/espaços + número de página no final */
const TOC_LINE_REGEX = /^(.+?)\s*[.\s]{2,}\s*(\d+)\s*$/;

/** Palavras que indicam início do sumário (evitar "Índices para catálogo" no CIP) */
const SUMMARY_MARKERS = ['sumário', 'sumario'];

/** Linhas a ignorar no parse (cabeçalhos, etc.) */
const IGNORE_PATTERNS = [
  /^\s*$/,
  /^[-.\s]+$/, // apenas pontilhados
  /^página\s*\d+/i,
  /^\d+\s*$/,
];

function isSummaryMarker(pageText: string): boolean {
  const lower = pageText.trim().toLowerCase();
  return SUMMARY_MARKERS.some((m) => lower.includes(m));
}

function shouldIgnoreLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  return IGNORE_PATTERNS.some((re) => re.test(trimmed));
}

function parseTocLine(line: string): { title: string; page: number } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const match = trimmed.match(TOC_LINE_REGEX);
  if (!match) return null;

  const title = match[1].trim();
  const page = parseInt(match[2], 10);
  if (isNaN(page) || page < 1) return null;

  return { title, page };
}

/**
 * Extrai entradas do sumário a partir do texto das páginas.
 * Procura a página que contém "SUMÁRIO" e parseia as linhas seguintes.
 */
export function extractSummaryFromPages(pages: string[]): SummaryEntry[] {
  if (!pages?.length) return [];

  let summaryStartIndex = -1;

  for (let i = 0; i < Math.min(pages.length, 10); i++) {
    if (isSummaryMarker(pages[i])) {
      summaryStartIndex = i;
      break;
    }
  }

  if (summaryStartIndex < 0) return [];

  const entries: SummaryEntry[] = [];
  let pendingTitle = '';

  const lines = pages
    .slice(summaryStartIndex, summaryStartIndex + 5)
    .join('\n')
    .split(/\r?\n/);

  for (const line of lines) {
    if (shouldIgnoreLine(line)) continue;
    if (isSummaryMarker(line)) continue;

    const parsed = parseTocLine(line);

    if (parsed) {
      const title = pendingTitle
        ? `${pendingTitle} - ${parsed.title}`.trim()
        : parsed.title;
      entries.push({
        title: title.slice(0, 255),
        initialPage: parsed.page,
      });
      pendingTitle = '';
    } else {
      const trimmed = line.trim();
      if (trimmed && !/^\d+$/.test(trimmed)) {
        pendingTitle = trimmed;
      }
    }
  }

  return entries;
}

export default {
  extractSummaryFromPages,
};
