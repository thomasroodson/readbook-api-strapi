/**
 * Serviço de extração de texto, total de páginas e metadados de PDF
 * Utiliza a biblioteca unpdf (PDF.js serverless)
 */

import { extractText, getMeta, getDocumentProxy } from 'unpdf';

export interface PdfMetadata {
  Title?: string;
  Author?: string;
  Subject?: string;
  Creator?: string;
  Producer?: string;
  CreationDate?: string;
  ModDate?: string;
  [key: string]: string | undefined;
}

export interface PdfExtractResult {
  text: string;
  totalPages: number;
  metadata: PdfMetadata;
}

export interface PdfExtractByPageResult {
  pages: string[];
  totalPages: number;
  metadata: PdfMetadata;
}

/**
 * Extrai todo o texto do PDF, total de páginas e metadados a partir de um Buffer.
 * @param buffer - Buffer do arquivo PDF
 * @param options - Opções opcionais (ex.: password para PDF protegido)
 * @returns Objeto com text, totalPages e metadata
 */
export async function extractFromBuffer(
  buffer: Buffer,
  options?: { password?: string }
): Promise<PdfExtractResult> {
  // Para unpdf, o PDF é carregado como Uint8Array; por enquanto ignoramos password
  void options;

  const data = new Uint8Array(buffer);

  // Carrega o documento uma vez e reaproveita para texto e metadados
  const pdf = await getDocumentProxy(data);

  const [{ totalPages, text }, metaResult] = await Promise.all([
    extractText(pdf, { mergePages: true }),
    getMeta(pdf, { parseDates: true }),
  ]);

  const info = metaResult.info ?? {};
  const metadata: PdfMetadata = {};

  for (const [key, value] of Object.entries(info)) {
    if (value != null) {
      metadata[key] = String(value);
    }
  }

  return {
    text,
    totalPages,
    metadata,
  };
}

/**
 * Extrai o texto do PDF por página (array de strings).
 * Útil para dividir conteúdo por capítulos com base no sumário.
 * @param buffer - Buffer do arquivo PDF
 * @returns Objeto com pages (array), totalPages e metadata
 */
export async function extractFromBufferByPage(
  buffer: Buffer,
  options?: { password?: string }
): Promise<PdfExtractByPageResult> {
  void options;

  const data = new Uint8Array(buffer);
  const pdf = await getDocumentProxy(data);

  const [{ totalPages, text: pages }, metaResult] = await Promise.all([
    extractText(pdf, { mergePages: false }),
    getMeta(pdf, { parseDates: true }),
  ]);

  const info = metaResult.info ?? {};
  const metadata: PdfMetadata = {};

  for (const [key, value] of Object.entries(info)) {
    if (value != null) {
      metadata[key] = String(value);
    }
  }

  return {
    pages,
    totalPages,
    metadata,
  };
}

export default {
  extractFromBuffer,
  extractFromBufferByPage,
};
