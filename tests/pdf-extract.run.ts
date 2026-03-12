/**
 * Script para testar a extração de texto, total de páginas e metadados de um PDF.
 *
 * Uso:
 *   npm run test:pdf
 *   npm run test:pdf -- tests/fixtures/pdf/sample.pdf
 */

import { readFile } from 'node:fs/promises';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { extractFromBuffer } from '../src/api/ebook/services/pdf-extract';

const FIXTURES_PDF = path.join(__dirname, 'fixtures', 'pdf');

async function findPdfToTest(customPath?: string): Promise<string> {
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

  const entries = await readdir(FIXTURES_PDF, { withFileTypes: true });
  const pdf = entries.find((e) => e.isFile() && e.name.toLowerCase().endsWith('.pdf'));
  if (!pdf) {
    console.error(
      `Nenhum PDF encontrado em ${FIXTURES_PDF}. Coloque um arquivo .pdf nessa pasta ou passe o caminho: npm run test:pdf -- caminho/arquivo.pdf`
    );
    process.exit(1);
  }
  return path.join(FIXTURES_PDF, pdf.name);
}

async function main() {
  const customPath = process.argv[2];
  const pdfPath = await findPdfToTest(customPath);
  console.log('PDF:', pdfPath);
  console.log('---');

  const buffer = await readFile(pdfPath);
  const result = await extractFromBuffer(buffer);

  console.log('Total de páginas:', result.totalPages);
  console.log('Metadados:', JSON.stringify(result.metadata, null, 2));
  console.log('Comprimento do texto extraído:', result.text.length, 'caracteres');
  console.log('---');
  console.log('Amostra do texto (primeiros 500 caracteres):');
  console.log(result.text.slice(0, 500).replace(/\n/g, ' ') || '(vazio)');
  console.log('---');
  console.log('Extração concluída com sucesso.');
}

main().catch((err) => {
  console.error('Erro na extração:', err);
  process.exit(1);
});
