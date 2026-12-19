import JSZip from 'jszip';
import { ParsedDocument, ParsedPage } from '../types';
import { decodeXmlEntities, normalizeWhitespace } from './utils';

const WORDS_PER_PAGE = 260;

interface DocxParagraph {
  text: string;
  boldTerms: string[];
  pageBreakBefore: boolean;
}

function parseRunBold(runXml: string): boolean {
  const rPrMatch = /<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/.exec(runXml);
  if (!rPrMatch) return false;
  const rPr = rPrMatch[1] ?? '';
  if (/<w:b\s+w:val="(?:0|false|off)"\s*\/>/i.test(rPr)) return false;
  return /<w:b\s*\/>|<w:b\s+w:val="(?:1|true|on)"\s*\/>/i.test(rPr);
}

function parseParagraphXml(pXml: string): DocxParagraph {
  let pageBreakBefore =
    /<w:br\s+[^>]*w:type="page"[^>]*\/?>/i.test(pXml) ||
    /<w:lastRenderedPageBreak\s*\/>/i.test(pXml);

  const isBullet = /<w:numPr\b/.test(pXml);
  const parts: string[] = [];
  const boldTerms: string[] = [];
  let currentBold = '';

  const flushBold = () => {
    const trimmed = currentBold.replace(/\s+/g, ' ').trim();
    if (trimmed.length >= 2 && trimmed.length <= 48) {
      boldTerms.push(trimmed);
    }
    currentBold = '';
  };

  const runRegex = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g;
  let runMatch: RegExpExecArray | null;
  while ((runMatch = runRegex.exec(pXml)) !== null) {
    const runXml = runMatch[1] ?? '';
    const isBold = parseRunBold(runXml);
    let runText = '';

    const tokenRegex =
      /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br(?:\s[^>]*)?\/>/g;
    let tok: RegExpExecArray | null;
    while ((tok = tokenRegex.exec(runXml)) !== null) {
      if (tok[0].startsWith('<w:tab')) {
        runText += ' ';
      } else if (tok[0].startsWith('<w:br')) {
        if (/w:type="page"/i.test(tok[0])) {
          pageBreakBefore = true;
        } else {
          runText += '\n';
        }
      } else if (tok[1] !== undefined) {
        runText += decodeXmlEntities(tok[1]);
      }
    }

    if (runText.length > 0) {
      parts.push(runText);
      if (isBold) {
        currentBold += runText;
      } else {
        flushBold();
      }
    }
  }
  flushBold();

  let text = normalizeWhitespace(parts.join(''));
  if (isBullet && text.length > 0 && !text.startsWith('•')) {
    text = `• ${text}`;
  }

  return { text, boldTerms, pageBreakBefore };
}

function extractBlocks(xml: string): DocxParagraph[] {
  const bodyMatch = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/.exec(xml);
  const bodyXml = bodyMatch ? bodyMatch[1] ?? xml : xml;
  const result: DocxParagraph[] = [];

  let cursor = 0;
  while (cursor < bodyXml.length) {
    const nextTbl = bodyXml.indexOf('<w:tbl', cursor);
    const nextP = bodyXml.indexOf('<w:p', cursor);

    const hasTbl =
      nextTbl !== -1 &&
      (bodyXml[nextTbl + 6] === '>' || bodyXml[nextTbl + 6] === ' ');
    const validP =
      nextP !== -1 &&
      (bodyXml[nextP + 4] === '>' || bodyXml[nextP + 4] === ' ' || bodyXml[nextP + 4] === '/');

    if (!hasTbl && !validP) {
      if (nextP !== -1) {
        cursor = nextP + 4;
        continue;
      }
      if (nextTbl !== -1) {
        cursor = nextTbl + 6;
        continue;
      }
      break;
    }

    if (hasTbl && (!validP || nextTbl < nextP)) {
      const endTbl = bodyXml.indexOf('</w:tbl>', nextTbl);
      if (endTbl === -1) break;
      const tblXml = bodyXml.slice(nextTbl, endTbl + 8);
      const rowRegex = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g;
      let rowMatch: RegExpExecArray | null;
      while ((rowMatch = rowRegex.exec(tblXml)) !== null) {
        const rowXml = rowMatch[1] ?? '';
        const cells: string[] = [];
        const bolds: string[] = [];
        const cellRegex = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g;
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellRegex.exec(rowXml)) !== null) {
          const cellXml = cellMatch[1] ?? '';
          const cellParts: string[] = [];
          const pInCell = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
          let pMatch: RegExpExecArray | null;
          while ((pMatch = pInCell.exec(cellXml)) !== null) {
            const parsed = parseParagraphXml(pMatch[0]);
            if (parsed.text) cellParts.push(parsed.text);
            bolds.push(...parsed.boldTerms);
          }
          const cellText = cellParts.join(' ').trim();
          if (cellText) cells.push(cellText);
        }
        if (cells.length === 2) {
          result.push({
            text: `${cells[0]}: ${cells[1]}`,
            boldTerms: bolds,
            pageBreakBefore: false,
          });
        } else if (cells.length > 0) {
          result.push({
            text: cells.join(' | '),
            boldTerms: bolds,
            pageBreakBefore: false,
          });
        }
      }
      cursor = endTbl + 8;
      continue;
    }

    const closeSelf = bodyXml.indexOf('/>', nextP);
    const openEnd = bodyXml.indexOf('>', nextP);
    if (openEnd === -1) break;
    if (closeSelf !== -1 && closeSelf < openEnd) {
      cursor = closeSelf + 2;
      continue;
    }

    const endP = bodyXml.indexOf('</w:p>', nextP);
    if (endP === -1) break;
    const pXml = bodyXml.slice(nextP, endP + 6);
    const parsed = parseParagraphXml(pXml);
    if (parsed.text.length > 0 || parsed.pageBreakBefore) {
      result.push(parsed);
    }
    cursor = endP + 6;
  }

  return result;
}

export async function parseDocxDocument(base64: string): Promise<ParsedDocument> {
  const zip = await JSZip.loadAsync(base64, { base64: true });
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Could not find document content inside this DOCX file.');
  }

  const xml = await docFile.async('string');
  const blocks = extractBlocks(xml);

  const pages: ParsedPage[] = [];
  let lines: string[] = [];
  let bolds: string[] = [];
  let wordCount = 0;

  const flushPage = () => {
    const content = lines.join('\n').trim();
    if (content.length > 0) {
      pages.push({
        pageNumber: pages.length + 1,
        label: `Page ${pages.length + 1}`,
        content,
        speakerNotes: '',
        boldTerms: Array.from(new Set(bolds)),
      });
    }
    lines = [];
    bolds = [];
    wordCount = 0;
  };

  for (const block of blocks) {
    if (block.pageBreakBefore && lines.length > 0) {
      flushPage();
    }
    if (!block.text) continue;
    const words = block.text.split(/\s+/).length;
    if (lines.length > 0 && wordCount + words > WORDS_PER_PAGE) {
      flushPage();
    }
    lines.push(block.text);
    bolds.push(...block.boldTerms);
    wordCount += words;
  }
  flushPage();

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