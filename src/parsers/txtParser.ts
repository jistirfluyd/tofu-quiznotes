import { ParsedDocument, ParsedPage } from '../types';
import { getExtension, normalizeWhitespace } from './utils';

const WORDS_PER_PAGE = 260;

function extractMarkdownBold(text: string): { clean: string; boldTerms: string[] } {
  const boldTerms: string[] = [];
  const clean = text.replace(/\*\*([^*]+)\*\*/g, (_, inner: string) => {
    const trimmed = inner.trim();
    if (trimmed.length >= 2 && trimmed.length <= 48) {
      boldTerms.push(trimmed);
    }
    return trimmed;
  });
  return { clean, boldTerms };
}

function formatCsvLines(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((row) => {
      const cells = row
        .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
        .map((c) => c.trim().replace(/^"|"$/g, ''));
      if (cells.length === 2) {
        return `${cells[0]}: ${cells[1]}`;
      }
      return cells.join(' | ');
    })
    .join('\n');
}

export function parseTxtDocument(rawInput: string, fileName: string): ParsedDocument {
  const ext = getExtension(fileName);
  const preprocessed = ext === 'csv' ? formatCsvLines(rawInput) : rawInput;
  const normalized = preprocessed.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const rawChunks = normalized.includes('\f')
    ? normalized.split('\f')
    : (() => {
        const paragraphs = normalized.split(/\n{2,}/);
        const chunks: string[] = [];
        let bucket: string[] = [];
        let wordCount = 0;

        for (const para of paragraphs) {
          const trimmed = para.trim();
          if (!trimmed) continue;
          const words = trimmed.split(/\s+/).length;
          if (bucket.length > 0 && wordCount + words > WORDS_PER_PAGE) {
            chunks.push(bucket.join('\n\n'));
            bucket = [trimmed];
            wordCount = words;
          } else {
            bucket.push(trimmed);
            wordCount += words;
          }
        }
        if (bucket.length > 0) {
          chunks.push(bucket.join('\n\n'));
        }
        return chunks;
      })();

  const pages: ParsedPage[] = rawChunks
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0)
    .map((chunk, idx) => {
      const mdResult =
        ext === 'md'
          ? extractMarkdownBold(chunk)
          : { clean: chunk, boldTerms: [] };
      return {
        pageNumber: idx + 1,
        label: `Page ${idx + 1}`,
        content: normalizeWhitespace(mdResult.clean),
        speakerNotes: '',
        boldTerms: mdResult.boldTerms,
      };
    });

  if (pages.length === 0) {
    pages.push({
      pageNumber: 1,
      label: 'Page 1',
      content: '',
      speakerNotes: '',
      boldTerms: [],
    });
  }

  const rawText = pages.map((p) => p.content).join('\n\n').trim();
  return {
    pages,
    rawText,
    isScannedOrEmpty: rawText.length < 15,
  };
}