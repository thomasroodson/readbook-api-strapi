/**
 * Converte texto extraído do PDF em HTML formatado.
 * Detecta títulos de capítulos, normaliza espaços e remove quebras desnecessárias.
 */

/**
 * Padrões que indicam título de capítulo (case-insensitive).
 */
const CHAPTER_PATTERNS = [
  /^capítulo\s+\d+/i,
  /^cap\.\s*\d+/i,
  /^capitulo\s+\d+/i,
];

function isChapterTitle(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return CHAPTER_PATTERNS.some((re) => re.test(trimmed)) || trimmed.toLowerCase().includes('capítulo');
}

/**
 * Normaliza espaços: múltiplos espaços → um, trim.
 */
function normalizeSpacing(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Converte texto em HTML formatado.
 * - Linhas com "Capítulo" viram <h2>
 * - Parágrafos normais viram <p>
 * - Normaliza espaços e remove quebras desnecessárias
 */
export function buildHtml(rawText: string): string {
  if (!rawText || typeof rawText !== 'string') return '';

  const lines = rawText.split(/\r?\n/);
  const blocks: string[] = [];
  let currentParagraph: string[] = [];

  const flushParagraph = () => {
    const text = normalizeSpacing(currentParagraph.join(' '));
    if (text) {
      blocks.push(`<p>${escapeHtml(text)}</p>`);
    }
    currentParagraph = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      continue;
    }

    if (isChapterTitle(trimmed)) {
      flushParagraph();
      blocks.push(`<h2>${escapeHtml(trimmed)}</h2>`);
      continue;
    }

    currentParagraph.push(trimmed);
  }

  flushParagraph();
  return blocks.join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default { buildHtml };
