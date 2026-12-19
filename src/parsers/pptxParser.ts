import JSZip from 'jszip';
import { ParsedDocument, ParsedPage } from '../types';
import { decodeXmlEntities, normalizeWhitespace } from './utils';

interface SlideParsedContent {
  lines: string[];
  boldTerms: string[];
}

function parseDrawingParagraphs(xml: string, skipSlideNumber: boolean): SlideParsedContent {
  const lines: string[] = [];
  const boldTerms: string[] = [];

  const titleLines: string[] = [];
  const bodyLines: string[] = [];

  const shapeRegex = /<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/g;
  let shapeMatch: RegExpExecArray | null;
  while ((shapeMatch = shapeRegex.exec(xml)) !== null) {
    const spXml = shapeMatch[1] ?? '';
    if (skipSlideNumber && /<p:ph[^>]*type="sldNum"/i.test(spXml)) {
      continue;
    }

    const isTitle = /<p:ph[^>]*type="(?:title|ctrTitle)"/i.test(spXml);
    const pRegex = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
    let pMatch: RegExpExecArray | null;
    while ((pMatch = pRegex.exec(spXml)) !== null) {
      const pXml = pMatch[1] ?? '';
      const hasBullet =
        /<a:buChar\b/i.test(pXml) || /<a:buAutoNum\b/i.test(pXml);
      const runs: string[] = [];
      let currentBold = '';

      const flushBold = () => {
        const trimmed = currentBold.replace(/\s+/g, ' ').trim();
        if (trimmed.length >= 2 && trimmed.length <= 48) {
          boldTerms.push(trimmed);
        }
        currentBold = '';
      };

      const tokRegex =
        /<a:r\b[^>]*>([\s\S]*?)<\/a:r>|<a:br(?:\s[^>]*)?\/>/g;
      let tok: RegExpExecArray | null;
      while ((tok = tokRegex.exec(pXml)) !== null) {
        if (tok[0].startsWith('<a:br')) {
          runs.push('\n');
          flushBold();
          continue;
        }
        const runXml = tok[1] ?? '';
        const isBold = /<a:rPr\b[^>]*\bb="(?:1|true)"/i.test(runXml);
        const tRegex = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g;
        let tMatch: RegExpExecArray | null;
        let runText = '';
        while ((tMatch = tRegex.exec(runXml)) !== null) {
          runText += decodeXmlEntities(tMatch[1] ?? '');
        }
        if (runText.length > 0) {
          runs.push(runText);
          if (isBold) currentBold += runText;
          else flushBold();
        }
      }
      flushBold();

      let line = normalizeWhitespace(runs.join(''));
      if (!line) continue;
      if (hasBullet && !isTitle && !line.startsWith('•')) {
        line = `• ${line}`;
      }
      if (isTitle) titleLines.push(line);
      else bodyLines.push(line);
    }
  }

  lines.push(...titleLines, ...bodyLines);

  const rowRegex = /<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/g;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(xml)) !== null) {
    const rowXml = rowMatch[1] ?? '';
    const cells: string[] = [];
    const cellRegex = /<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/g;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowXml)) !== null) {
      const tRegex = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g;
      let tMatch: RegExpExecArray | null;
      let cellText = '';
      while ((tMatch = tRegex.exec(cellMatch[1] ?? '')) !== null) {
        cellText += decodeXmlEntities(tMatch[1] ?? '');
      }
      const cleaned = cellText.replace(/\s+/g, ' ').trim();
      if (cleaned) cells.push(cleaned);
    }
    if (cells.length === 2) {
      lines.push(`${cells[0]}: ${cells[1]}`);
    } else if (cells.length > 0) {
      lines.push(cells.join(' | '));
    }
  }

  return {
    lines,
    boldTerms: Array.from(new Set(boldTerms)),
  };
}

function resolveNotesPath(relsXml: string): string | null {
  const relRegex = /<Relationship\b[^>]*>/g;
  let match: RegExpExecArray | null;
  while ((match = relRegex.exec(relsXml)) !== null) {
    const tag = match[0];
    if (!/notesSlide/i.test(tag)) continue;
    const targetMatch = /Target="([^"]+)"/.exec(tag);
    if (!targetMatch) continue;
    const target = (targetMatch[1] ?? '').replace(/^\.\.\//, '');
    return target.startsWith('ppt/') ? target : `ppt/${target}`;
  }
  return null;
}

export async function parsePptxDocument(base64: string): Promise<ParsedDocument> {
  const zip = await JSZip.loadAsync(base64, { base64: true });

  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/\d+/)?.[0] ?? '0', 10);
      const nb = parseInt(b.match(/\d+/)?.[0] ?? '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('Could not find slides inside this PPTX file.');
  }

  const pages: ParsedPage[] = [];

  for (let i = 0; i < slidePaths.length; i += 1) {
    const slidePath = slidePaths[i];
    const slideNum = parseInt(slidePath.match(/\d+/)?.[0] ?? String(i + 1), 10);
    const slideFile = zip.file(slidePath);
    if (!slideFile) continue;

    const slideXml = await slideFile.async('string');
    const slideParsed = parseDrawingParagraphs(slideXml, true);

    let notesPath: string | null = null;
    const relsFile = zip.file(`ppt/slides/_rels/slide${slideNum}.xml.rels`);
    if (relsFile) {
      const relsXml = await relsFile.async('string');
      notesPath = resolveNotesPath(relsXml);
    }
    if (!notesPath) {
      notesPath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    }

    let speakerNotes = '';
    const notesFile = zip.file(notesPath);
    if (notesFile) {
      const notesXml = await notesFile.async('string');
      const notesParsed = parseDrawingParagraphs(notesXml, true);
      speakerNotes = notesParsed.lines.join('\n').trim();
    }

    pages.push({
      pageNumber: i + 1,
      label: `Slide ${i + 1}`,
      content: slideParsed.lines.join('\n').trim(),
      speakerNotes,
      boldTerms: slideParsed.boldTerms,
    });
  }

  const rawText = pages
    .map((p) => (p.speakerNotes ? `${p.content}\n${p.speakerNotes}` : p.content))
    .join('\n\n')
    .trim();

  return {
    pages,
    rawText,
    isScannedOrEmpty: rawText.length < 15,
  };
}