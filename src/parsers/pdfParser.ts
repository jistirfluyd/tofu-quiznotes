import { inflate, inflateRaw } from 'pako';
import { ParsedDocument, ParsedPage } from '../types';
import { base64ToBytes, bytesToLatin1, normalizeWhitespace } from './utils';

interface PdfObject {
  id: number;
  dict: string;
  rawStream: Uint8Array | null;
}

type CMap = Map<number, string>;

function extractDictAndStream(body: string): { dict: string; rawStream: Uint8Array | null } {
  const streamMatch = /\bstream(?:\r\n|\n|\r)/.exec(body);
  if (!streamMatch) {
    return { dict: body, rawStream: null };
  }

  const dict = body.slice(0, streamMatch.index);
  const start = streamMatch.index + streamMatch[0].length;
  let end = body.lastIndexOf('endstream');
  if (end <= start) {
    return { dict, rawStream: null };
  }

  if (body[end - 1] === '\n') end -= 1;
  if (body[end - 1] === '\r') end -= 1;

  const length = Math.max(0, end - start);
  const rawStream = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    rawStream[i] = body.charCodeAt(start + i) & 0xff;
  }
  return { dict, rawStream };
}

function decompressStream(obj: PdfObject): string | null {
  if (!obj.rawStream) return null;
  if (/\/FlateDecode\b/.test(obj.dict)) {
    try {
      return bytesToLatin1(inflate(obj.rawStream));
    } catch {
      try {
        return bytesToLatin1(inflateRaw(obj.rawStream));
      } catch {
        return null;
      }
    }
  }
  if (/\/Filter\b/.test(obj.dict)) {
    return null;
  }
  return bytesToLatin1(obj.rawStream);
}

function hexToUnicode(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length === 0) return '';
  if (clean.length <= 2) {
    return String.fromCharCode(parseInt(clean, 16));
  }
  let out = '';
  for (let i = 0; i + 4 <= clean.length; i += 4) {
    const code = parseInt(clean.slice(i, i + 4), 16);
    if (Number.isFinite(code) && code > 0) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

function parseToUnicodeCMap(cmapText: string): CMap | null {
  if (!/beginbfchar|beginbfrange/.test(cmapText)) return null;
  const map: CMap = new Map();

  const charBlockRegex = /beginbfchar([\s\S]*?)endbfchar/g;
  let blockMatch: RegExpExecArray | null;
  while ((blockMatch = charBlockRegex.exec(cmapText)) !== null) {
    const pairRegex = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let pair: RegExpExecArray | null;
    while ((pair = pairRegex.exec(blockMatch[1] ?? '')) !== null) {
      const code = parseInt(pair[1] ?? '0', 16);
      const val = hexToUnicode(pair[2] ?? '');
      if (val) map.set(code, val);
    }
  }

  const rangeBlockRegex = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((blockMatch = rangeBlockRegex.exec(cmapText)) !== null) {
    const body = blockMatch[1] ?? '';
    const lineRegex =
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([\s\S]*?)\])/g;
    let lineMatch: RegExpExecArray | null;
    while ((lineMatch = lineRegex.exec(body)) !== null) {
      const start = parseInt(lineMatch[1] ?? '0', 16);
      const end = parseInt(lineMatch[2] ?? '0', 16);
      if (end - start > 512) continue;

      if (lineMatch[3]) {
        const destHex = lineMatch[3];
        const destBase = parseInt(destHex, 16);
        for (let code = start; code <= end; code += 1) {
          const mapped = destBase + (code - start);
          if (mapped > 0 && mapped <= 0xffff) {
            map.set(code, String.fromCharCode(mapped));
          }
        }
      } else if (lineMatch[4]) {
        const itemRegex = /<([0-9A-Fa-f]+)>/g;
        let item: RegExpExecArray | null;
        let offset = 0;
        while ((item = itemRegex.exec(lineMatch[4])) !== null) {
          const val = hexToUnicode(item[1] ?? '');
          if (val) map.set(start + offset, val);
          offset += 1;
        }
      }
    }
  }

  return map.size > 0 ? map : null;
}

function decodeLiteralString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    i += 1;
    const next = raw[i];
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === 'b') out += '\b';
    else if (next === 'f') out += '\f';
    else if (next === '(' || next === ')' || next === '\\') out += next;
    else if (next === '\r' || next === '\n') {
      if (next === '\r' && raw[i + 1] === '\n') i += 1;
    } else if (next && /[0-7]/.test(next)) {
      let oct = next;
      if (raw[i + 1] && /[0-7]/.test(raw[i + 1])) oct += raw[++i];
      if (raw[i + 1] && /[0-7]/.test(raw[i + 1])) oct += raw[++i];
      out += String.fromCharCode(parseInt(oct, 8));
    } else if (next) {
      out += next;
    }
  }
  return out;
}

function decodeHexString(hex: string, cmap: CMap | null): string {
  const clean = hex.replace(/\s+/g, '');
  if (!clean) return '';
  if (cmap) {
    let out = '';
    const step = clean.length >= 4 && clean.length % 4 === 0 ? 4 : 2;
    for (let i = 0; i + step <= clean.length; i += step) {
      const code = parseInt(clean.slice(i, i + step), 16);
      const mapped = cmap.get(code);
      if (mapped !== undefined) out += mapped;
      else if (code >= 32 && code < 127) out += String.fromCharCode(code);
      else if (code === 0x20 || code === 0x03) out += ' ';
    }
    return out;
  }
  let out = '';
  for (let i = 0; i + 2 <= clean.length; i += 2) {
    const code = parseInt(clean.slice(i, i + 2), 16);
    if (code >= 32 && code <= 126) out += String.fromCharCode(code);
    else if (code === 10 || code === 13) out += '\n';
    else if (code === 9) out += ' ';
  }
  return out;
}

function readBalancedLiteral(src: string, startIndex: number): { text: string; next: number } {
  let depth = 0;
  let i = startIndex + 1;
  let raw = '';
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      raw += ch;
      if (i + 1 < src.length) {
        raw += src[++i];
      }
    } else if (ch === '(') {
      depth += 1;
      raw += ch;
    } else if (ch === ')') {
      if (depth === 0) {
        return { text: decodeLiteralString(raw), next: i + 1 };
      }
      depth -= 1;
      raw += ch;
    } else {
      raw += ch;
    }
    i += 1;
  }
  return { text: decodeLiteralString(raw), next: src.length };
}

function extractTextFromContentStream(
  content: string,
  fontCmaps: Map<string, CMap>,
  fallbackCmap: CMap | null
): string {
  const out: string[] = [];
  let activeCmap: CMap | null = fallbackCmap;

  const btRegex = /\bBT\b([\s\S]*?)\bET\b/g;
  let btMatch: RegExpExecArray | null;
  while ((btMatch = btRegex.exec(content)) !== null) {
    const block = btMatch[1] ?? '';
    let line = '';
    let i = 0;
    const len = block.length;

    const commitLine = () => {
      const cleaned = line.replace(/\s+/g, ' ').trim();
      if (cleaned) out.push(cleaned);
      line = '';
    };

    let lastY: number | null = null;
    const recentNumbers: number[] = [];

    while (i < len) {
      const ch = block[i];
      if (/\s/.test(ch)) {
        i += 1;
        continue;
      }

      if (ch === '/') {
        const nameMatch = /^\/([^\s/[\]()<>]+)/.exec(block.slice(i));
        if (nameMatch) {
          const fontName = nameMatch[1] ?? '';
          const mapped = fontCmaps.get(fontName);
          if (mapped) activeCmap = mapped;
          i += nameMatch[0].length;
          continue;
        }
      }

      if (ch === '(') {
        const lit = readBalancedLiteral(block, i);
        i = lit.next;
        const tail = block.slice(i, i + 10);
        if (/^\s*(?:Tj|'|")/.test(tail)) {
          if (/^\s*(?:'|")/.test(tail)) commitLine();
          line += lit.text;
        }
        recentNumbers.length = 0;
        continue;
      }

      if (ch === '<' && block[i + 1] !== '<') {
        const close = block.indexOf('>', i + 1);
        if (close === -1) break;
        const hex = block.slice(i + 1, close);
        i = close + 1;
        const tail = block.slice(i, i + 10);
        if (/^\s*(?:Tj|'|")/.test(tail)) {
          if (/^\s*(?:'|")/.test(tail)) commitLine();
          line += decodeHexString(hex, activeCmap);
        }
        recentNumbers.length = 0;
        continue;
      }

      if (ch === '[') {
        i += 1;
        let arrText = '';
        while (i < len && block[i] !== ']') {
          const c = block[i];
          if (c === '(') {
            const lit = readBalancedLiteral(block, i);
            arrText += lit.text;
            i = lit.next;
          } else if (c === '<' && block[i + 1] !== '<') {
            const close = block.indexOf('>', i + 1);
            if (close === -1) break;
            arrText += decodeHexString(block.slice(i + 1, close), activeCmap);
            i = close + 1;
          } else if (c === '-' || c === '.' || (c >= '0' && c <= '9')) {
            const numMatch = /^-?\d+(?:\.\d+)?/.exec(block.slice(i));
            if (numMatch) {
              const val = parseFloat(numMatch[0]);
              if (val < -140 && arrText.length > 0 && !arrText.endsWith(' ')) {
                arrText += ' ';
              }
              i += numMatch[0].length;
            } else {
              i += 1;
            }
          } else {
            i += 1;
          }
        }
        i += 1;
        if (/^\s*TJ\b/.test(block.slice(i, i + 10))) {
          line += arrText;
        }
        recentNumbers.length = 0;
        continue;
      }

      const numTok = /^-?\d+(?:\.\d+)?/.exec(block.slice(i));
      if (numTok) {
        recentNumbers.push(parseFloat(numTok[0]));
        if (recentNumbers.length > 6) recentNumbers.shift();
        i += numTok[0].length;
        continue;
      }

      const opTok = /^[A-Za-z*'"]+/.exec(block.slice(i));
      if (opTok) {
        const op = opTok[0];
        if (op === 'T*') {
          commitLine();
        } else if (op === 'Td' || op === 'TD') {
          const ty = recentNumbers[recentNumbers.length - 1] ?? 0;
          if (Math.abs(ty) > 2) commitLine();
          else if (line && !line.endsWith(' ')) line += ' ';
        } else if (op === 'Tm') {
          const y = recentNumbers[recentNumbers.length - 1] ?? 0;
          if (lastY !== null && Math.abs(y - lastY) > 2) commitLine();
          else if (line && !line.endsWith(' ')) line += ' ';
          lastY = y;
        }
        recentNumbers.length = 0;
        i += op.length;
        continue;
      }

      i += 1;
    }

    commitLine();
  }

  return normalizeWhitespace(out.join('\n'));
}

function resolveRefIds(value: string): number[] {
  const ids: number[] = [];
  const refRegex = /(\d+)\s+\d+\s+R\b/g;
  let match: RegExpExecArray | null;
  while ((match = refRegex.exec(value)) !== null) {
    ids.push(parseInt(match[1] ?? '0', 10));
  }
  return ids;
}

function collectOrderedPageIds(objects: Map<number, PdfObject>): number[] {
  const catalog = Array.from(objects.values()).find((o) =>
    /\/Type\s*\/Catalog\b/.test(o.dict)
  );
  if (catalog) {
    const pagesRef = /\/Pages\s+(\d+)\s+\d+\s+R/.exec(catalog.dict);
    if (pagesRef) {
      const rootId = parseInt(pagesRef[1] ?? '0', 10);
      const visited = new Set<number>();
      const ordered: number[] = [];

      const walk = (nodeId: number) => {
        if (visited.has(nodeId)) return;
        visited.add(nodeId);
        const node = objects.get(nodeId);
        if (!node) return;
        const kidsMatch = /\/Kids\s*\[([\s\S]*?)\]/.exec(node.dict);
        if (kidsMatch) {
          for (const kidId of resolveRefIds(kidsMatch[1] ?? '')) {
            walk(kidId);
          }
        } else if (/\/Type\s*\/Page\b(?!s)/.test(node.dict)) {
          ordered.push(nodeId);
        }
      };

      walk(rootId);
      if (ordered.length > 0) return ordered;
    }
  }

  return Array.from(objects.values())
    .filter((o) => /\/Type\s*\/Page\b(?!s)/.test(o.dict))
    .map((o) => o.id)
    .sort((a, b) => a - b);
}

export function parsePdfDocument(base64: string): ParsedDocument {
  const bytes = base64ToBytes(base64);
  const latin = bytesToLatin1(bytes);

  const objects = new Map<number, PdfObject>();
  const objRegex = /(\d+)\s+\d+\s+obj\b([\s\S]*?)endobj/g;
  let objMatch: RegExpExecArray | null;
  while ((objMatch = objRegex.exec(latin)) !== null) {
    const id = parseInt(objMatch[1] ?? '0', 10);
    const extracted = extractDictAndStream(objMatch[2] ?? '');
    objects.set(id, { id, dict: extracted.dict, rawStream: extracted.rawStream });
  }

  const cmapById = new Map<number, CMap>();
  for (const obj of objects.values()) {
    if (!obj.rawStream) continue;
    const text = decompressStream(obj);
    if (!text) continue;
    const cmap = parseToUnicodeCMap(text);
    if (cmap) cmapById.set(obj.id, cmap);
  }

  const globalFallbackCmap = cmapById.size === 1 ? Array.from(cmapById.values())[0] ?? null : null;
  const fontCmapByFontObj = new Map<number, CMap>();
  for (const obj of objects.values()) {
    const toUniMatch = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(obj.dict);
    if (toUniMatch) {
      const cmap = cmapById.get(parseInt(toUniMatch[1] ?? '0', 10));
      if (cmap) fontCmapByFontObj.set(obj.id, cmap);
    }
  }

  const pageIds = collectOrderedPageIds(objects);
  const pages: ParsedPage[] = [];

  for (let idx = 0; idx < pageIds.length; idx += 1) {
    const pageObj = objects.get(pageIds[idx]);
    if (!pageObj) continue;

    const pageFontCmaps = new Map<string, CMap>();
    const fontInlineRegex = /\/([A-Za-z0-9_+.-]+)\s+(\d+)\s+\d+\s+R/g;
    let fMatch: RegExpExecArray | null;
    while ((fMatch = fontInlineRegex.exec(pageObj.dict)) !== null) {
      const fontId = parseInt(fMatch[2] ?? '0', 10);
      const cmap = fontCmapByFontObj.get(fontId);
      if (cmap) pageFontCmaps.set(fMatch[1] ?? '', cmap);
    }
    const resourcesRef = /\/Resources\s+(\d+)\s+\d+\s+R/.exec(pageObj.dict);
    if (resourcesRef) {
      const resObj = objects.get(parseInt(resourcesRef[1] ?? '0', 10));
      if (resObj) {
        while ((fMatch = fontInlineRegex.exec(resObj.dict)) !== null) {
          const fontId = parseInt(fMatch[2] ?? '0', 10);
          const cmap = fontCmapByFontObj.get(fontId);
          if (cmap) pageFontCmaps.set(fMatch[1] ?? '', cmap);
        }
      }
    }

    const contentIds: number[] = [];
    const contentsArr = /\/Contents\s*\[([\s\S]*?)\]/.exec(pageObj.dict);
    const contentsSingle = /\/Contents\s+(\d+)\s+\d+\s+R/.exec(pageObj.dict);
    if (contentsArr) {
      contentIds.push(...resolveRefIds(contentsArr[1] ?? ''));
    } else if (contentsSingle) {
      contentIds.push(parseInt(contentsSingle[1] ?? '0', 10));
    }

    const parts: string[] = [];
    for (const cid of contentIds) {
      const streamObj = objects.get(cid);
      if (!streamObj) continue;
      const decoded = decompressStream(streamObj);
      if (!decoded) continue;
      const text = extractTextFromContentStream(decoded, pageFontCmaps, globalFallbackCmap);
      if (text) parts.push(text);
    }

    pages.push({
      pageNumber: idx + 1,
      label: `Page ${idx + 1}`,
      content: parts.join('\n\n').trim(),
      speakerNotes: '',
      boldTerms: [],
    });
  }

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
  const isScannedOrEmpty = rawText.replace(/\s+/g, '').length < 30;

  return {
    pages,
    rawText,
    isScannedOrEmpty,
  };
}