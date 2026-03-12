/**
 * Serviço de leitura de EPUB para obter apenas a quantidade de páginas.
 *
 * OBS: a contagem de páginas em EPUB é sempre uma aproximação, pois o formato
 * é reflowable (depende de fonte, tamanho de tela etc.). Aqui usamos uma
 * heurística baseada no volume de texto.
 *
 * Para melhor resultado, instale uma biblioteca de EPUB (por exemplo `epub2`)
 * e ajuste a extração de texto conforme necessário.
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-explicit-any
let Epub: any;
try {
  // `epub2` é uma opção comum para leitura de EPUB em Node.js
  // Certifique-se de instalar: npm install epub2
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Epub = require('epub2');
} catch {
  Epub = null;
}

export interface EpubChapter {
  title: string;
  contentHtml: string;
  href?: string;
  order: number;
}

export interface EpubExtractResult {
  totalPages: number;
  chapters?: EpubChapter[];
}

/**
 * Estima o número de páginas de um EPUB a partir de um Buffer.
 * - Se a lib `epub2` estiver disponível, carrega o EPUB, concatena texto dos capítulos
 *   e divide por um fator médio de caracteres por página.
 * - Se não estiver disponível, usa uma heurística simples baseada no tamanho do arquivo.
 */
export async function extractFromBuffer(buffer: Buffer): Promise<EpubExtractResult> {
  if (!buffer || !buffer.length) {
    return { totalPages: 0, chapters: [] };
  }

  // Fator médio de caracteres por página (ajustável conforme necessidade)
  const AVG_CHARS_PER_PAGE = 1800;

  if (!Epub) {
    // Fallback simples: estima páginas usando o tamanho do arquivo em bytes
    // Assumindo ~2 bytes por caractere em média
    const approxChars = buffer.length / 2;
    const approxPages = Math.max(1, Math.round(approxChars / AVG_CHARS_PER_PAGE));
    return { totalPages: approxPages, chapters: [] };
  }

  const { fullText, chapters } = await extractTextAndChaptersWithEpub2(buffer);
  if (!fullText) {
    // Se não conseguiu extrair texto, cai no fallback de tamanho de arquivo
    const approxChars = buffer.length / 2;
    const approxPages = Math.max(1, Math.round(approxChars / AVG_CHARS_PER_PAGE));
    return { totalPages: approxPages, chapters: [] };
  }

  const totalChars = fullText.length;
  const totalPages = Math.max(1, Math.round(totalChars / AVG_CHARS_PER_PAGE));

  return { totalPages, chapters };
}

async function extractTextAndChaptersWithEpub2(
  buffer: Buffer
): Promise<{ fullText: string; chapters: EpubChapter[] }> {
  if (!Epub) return { fullText: '', chapters: [] };

  return new Promise<{ fullText: string; chapters: EpubChapter[] }>((resolve, reject) => {
    // A API de `epub2` é orientada a eventos; usamos o buffer diretamente.
    // eslint-disable-next-line new-cap
    const epub = new Epub(buffer);

    let fullText = '';
    const chapters: EpubChapter[] = [];
    let order = 0;

    epub.on('error', (err: Error) => {
      reject(err);
    });

    epub.on('end', () => {
      resolve({ fullText, chapters });
    });

    epub.on('book:ready', () => {
      const flow = (epub as any).flow || [];

      const getChapterText = (index: number): void => {
        if (index >= flow.length) {
          epub.emit('end');
          return;
        }

        const chapter = flow[index];
        if (!chapter) {
          getChapterText(index + 1);
          return;
        }

        const href = (chapter as any).href as string | undefined;

        epub.getChapterRaw(chapter.id, (err: Error | null, chapterContent: string) => {
          if (!err && chapterContent) {
            fullText += `\n\n${chapterContent}`;

            const titleMatch =
              chapterContent.match(/<h1[^>]*>(.*?)<\/h1>/i) ||
              chapterContent.match(/<title[^>]*>(.*?)<\/title>/i);

            const rawTitle = titleMatch?.[1] ?? `Capítulo ${order + 1}`;
            const safeTitle = rawTitle.replace(/<[^>]*>/g, '').slice(0, 255);

            chapters.push({
              title: safeTitle || `Capítulo ${order + 1}`,
              contentHtml: chapterContent,
              href,
              order,
            });
            order++;
          }
          getChapterText(index + 1);
        });
      };

      getChapterText(0);
    });

    epub.parse();
  });
}

export default {
  extractFromBuffer,
};

