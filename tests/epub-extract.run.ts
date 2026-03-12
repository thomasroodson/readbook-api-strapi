/**
 * Script para testar a extração de capítulos de um EPUB.
 *
 * Uso:
 *   npx tsx tests/epub-extract.run.ts "tests/fixtures/epub/sample.epub"
 */

import { readFile } from 'node:fs/promises';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { extractFromBuffer } from '../src/api/ebook/services/epub-extract';

const FIXTURES_EPUB = path.join(__dirname, 'fixtures', 'epub');

async function findEpubToTest(customPath?: string): Promise<string> {
  if (customPath) {
    const resolved = path.resolve(process.cwd(), customPath);
    try {
      await readFile(resolved);
      return resolved;
    } catch {
      console.error('Arquivo não encontrado:', resolved);
      process.exit(1);
    }
  }

  const entries = await readdir(FIXTURES_EPUB, { withFileTypes: true });
  const epub = entries.find((e) => e.isFile() && e.name.toLowerCase().endsWith('.epub'));
  if (!epub) {
    console.error(
      `Nenhum EPUB encontrado em ${FIXTURES_EPUB}. Coloque um arquivo .epub nessa pasta ou passe o caminho: npx tsx tests/epub-extract.run.ts caminho/arquivo.epub`
    );
    process.exit(1);
  }
  return path.join(FIXTURES_EPUB, epub.name);
}

async function main() {
  const customPath = process.argv[2];
  const epubPath = await findEpubToTest(customPath);
  console.log('EPUB:', epubPath);
  console.log('---');

  const buffer = await readFile(epubPath);
  const result = await extractFromBuffer(buffer);

  console.log('Total de páginas (estimado):', result.totalPages);
  console.log('Capítulos extraídos:', result.chapters?.length ?? 0);

  if (result.chapters && result.chapters.length > 0) {
    console.log('---');
    console.log('Amostra dos primeiros capítulos:');
    result.chapters.slice(0, 3).forEach((ch, i) => {
      console.log(
        `  ${i + 1}. ${ch.title} (order=${ch.order}, href=${ch.href ?? '(sem href)'})`
      );
      const sample = ch.contentHtml.replace(/\s+/g, ' ').slice(0, 300);
      console.log('     HTML:', sample, '...');
    });
  }

  console.log('---');
  console.log('Extração EPUB concluída com sucesso.');
}

main().catch((err) => {
  console.error('Erro na extração EPUB:', err);
  process.exit(1);
});

