import { DocumentPickerAsset } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { deleteReviewer, saveReviewerWithData } from '../db/database';
import { FileType, ParsedConcept, ParsedPage, Reviewer } from '../types';
import { extractConcepts } from './conceptExtractor';
import { parseDocxDocument } from './docxParser';
import { parsePdfDocument } from './pdfParser';
import { parsePptxDocument } from './pptxParser';
import { parseTxtDocument } from './txtParser';
import { createId, getExtension, stripExtension } from './utils';

export interface ReviewerDraft {
  reviewer: Reviewer;
  pages: ParsedPage[];
  concepts: ParsedConcept[];
}

export type ImportResult =
  | { status: 'ok'; reviewer: Reviewer }
  | { status: 'scanned_pdf'; draft: ReviewerDraft }
  | { status: 'legacy'; extension: string }
  | { status: 'unsupported'; extension: string }
  | { status: 'error'; message: string };

const SUPPORTED_EXTS = new Set(['pdf', 'docx', 'pptx', 'txt', 'md', 'csv']);
const LEGACY_EXTS = new Set(['doc', 'ppt']);

function mapFileType(ext: string): FileType {
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (ext === 'pptx') return 'pptx';
  return 'txt';
}

function getReviewersDir(): Directory {
  const dir = new Directory(Paths.document, 'reviewers');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export async function importDocumentAsset(
  asset: DocumentPickerAsset,
  onProgress?: (label: string) => void
): Promise<ImportResult> {
  const fileName = asset.name || 'Untitled';
  const ext = getExtension(fileName);

  if (LEGACY_EXTS.has(ext)) {
    return { status: 'legacy', extension: ext };
  }
  if (!SUPPORTED_EXTS.has(ext)) {
    return { status: 'unsupported', extension: ext || 'unknown' };
  }

  onProgress?.('Copying file to device...');
  const id = createId();
  const dir = getReviewersDir();
  const sourceFile = new File(asset.uri);
  const targetFile = new File(dir, `${id}.${ext}`);
  if (targetFile.exists) {
    targetFile.delete();
  }
  sourceFile.copy(targetFile);

  try {
    onProgress?.('Reading document...');
    const fileType = mapFileType(ext);
    let parsed;

    if (fileType === 'txt') {
      const text = await targetFile.text();
      parsed = parseTxtDocument(text, fileName);
    } else {
      const base64 = await targetFile.base64();
      if (fileType === 'docx') {
        parsed = await parseDocxDocument(base64);
      } else if (fileType === 'pptx') {
        parsed = await parsePptxDocument(base64);
      } else {
        parsed = parsePdfDocument(base64);
      }
    }

    onProgress?.('Finding key terms...');
    const concepts = parsed.isScannedOrEmpty ? [] : extractConcepts(parsed.pages);

    const reviewer: Reviewer = {
      id,
      title: stripExtension(fileName) || 'Untitled',
      file_name: fileName,
      file_type: fileType,
      file_size: asset.size ?? 0,
      file_uri: targetFile.uri,
      page_count: parsed.pages.length,
      raw_text: parsed.rawText,
      concept_count: concepts.length,
      created_at: new Date().toISOString(),
    };

    const draft: ReviewerDraft = { reviewer, pages: parsed.pages, concepts };

    if (fileType === 'pdf' && parsed.isScannedOrEmpty) {
      return { status: 'scanned_pdf', draft };
    }

    await saveReviewerWithData(draft.reviewer, draft.pages, draft.concepts);
    return { status: 'ok', reviewer: draft.reviewer };
  } catch (err) {
    if (targetFile.exists) {
      targetFile.delete();
    }
    const message =
      err instanceof Error
        ? err.message
        : 'Unable to read this file. Try exporting it again as a standard PDF, DOCX, or PPTX.';
    return { status: 'error', message };
  }
}

export async function commitDraftReviewer(draft: ReviewerDraft): Promise<Reviewer> {
  await saveReviewerWithData(draft.reviewer, draft.pages, draft.concepts);
  return draft.reviewer;
}

export function discardDraftReviewer(draft: ReviewerDraft): void {
  try {
    const file = new File(draft.reviewer.file_uri);
    if (file.exists) file.delete();
  } catch {
  }
}

export async function removeReviewerAndFile(reviewer: Reviewer): Promise<void> {
  await deleteReviewer(reviewer.id);
  try {
    const file = new File(reviewer.file_uri);
    if (file.exists) file.delete();
  } catch {
  }
}