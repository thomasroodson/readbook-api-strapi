/**
 * Script para testar o pipeline de extração por sumário.
 * Uso: npx tsx tests/summary-pipeline.run.ts "tests/fixtures/pdf/Declare a Palavra.pdf"
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { extractFromBufferByPage } from '../src/api/ebook/services/pdf-extract';
import { extractSummaryFromPages } from '../src/api/ebook/services/extract-summary';
import { splitContentByChapter } from '../src/api/ebook/services/split-content-by-chapter';

async function main() {
  const pdfPath = process.argv[2] || path.join(__dirname, 'fixtures', 'pdf', 'Declare a Palavra.pdf');
  const resolved = path.resolve(process.cwd(), pdfPath);

  console.log('PDF:', resolved);
  console.log('---');

  const buffer = await readFile(resolved);
  const { pages, totalPages } = await extractFromBufferByPage(buffer);

  console.log('Total de páginas:', totalPages);
  console.log('Páginas extraídas:', pages.length);

  const entries = extractSummaryFromPages(pages);
  console.log('---');
  console.log('Entradas do sumário:', entries.length);
  entries.slice(0, 15).forEach((e, i) => {
    console.log(`  ${i + 1}. "${e.title}" → p.${e.initialPage}`);
  });
  if (entries.length > 15) {
    console.log(`  ... e mais ${entries.length - 15} entradas`);
  }

  const chapters = splitContentByChapter(pages, entries, totalPages);
  console.log('---');
  console.log('Capítulos gerados:', chapters.length);
  chapters.slice(0, 5).forEach((ch, i) => {
    console.log(`  ${i + 1}. ${ch.title} (p.${ch.initialPage}, ${ch.content.length} chars)`);
  });

  console.log('---');
  console.log('Pipeline concluído com sucesso.');
}

main().catch((err) => {
  console.error('Erro:', err);
  process.exit(1);
});
