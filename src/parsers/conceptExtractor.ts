import { ParsedConcept, ParsedPage } from '../types';
import { normalizeWhitespace } from './utils';

const STOP_TERMS = new Set([
  'the',
  'this',
  'that',
  'these',
  'those',
  'note',
  'notes',
  'chapter',
  'unit',
  'lesson',
  'module',
  'slide',
  'page',
  'section',
  'part',
  'example',
  'examples',
  'figure',
  'table',
  'summary',
  'overview',
  'introduction',
  'conclusion',
  'references',
  'reference',
  'objective',
  'objectives',
  'agenda',
  'outline',
  'review',
  'quiz',
  'question',
  'answer',
  'definition',
  'important',
  'remember',
  'warning',
  'tip',
  'speaker notes',
]);

function cleanTerm(raw: string): string {
  return raw
    .replace(/^[•\-–—*\d.)\s]+/, '')
    .replace(/[:\-–—=.,;!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDefinition(raw: string): string {
  return normalizeWhitespace(raw)
    .replace(/^[:\-–—=.,;\s]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidTerm(term: string): boolean {
  if (term.length < 2 || term.length > 48) return false;
  if (/^\d+$/.test(term)) return false;
  const words = term.split(/\s+/);
  if (words.length > 6) return false;
  const lower = term.toLowerCase();
  if (STOP_TERMS.has(lower)) return false;
  if (/^(http|www\.)/i.test(term)) return false;
  if (/^(page|slide|chapter|figure|table)\s+\d+/i.test(term)) return false;
  return /[a-zA-Z]/.test(term);
}

function isValidDefinition(def: string, term: string): boolean {
  if (def.length < 14 || def.length > 360) return false;
  if (def.toLowerCase() === term.toLowerCase()) return false;
  const words = def.split(/\s+/);
  return words.length >= 3;
}

function buildShortRole(definition: string): string {
  let role = definition
    .replace(/^(is|are|was|were)\s+(a|an|the)\s+/i, '')
    .replace(/^(refers?\s+to|means?|describes?|defines?|represents?)\s+/i, '')
    .replace(/^(a|an|the)\s+/i, '')
    .trim();

  if (role.length === 0) role = definition.trim();
  role = role.charAt(0).toUpperCase() + role.slice(1);

  if (role.length > 92) {
    const cut = role.slice(0, 89);
    const lastSpace = cut.lastIndexOf(' ');
    role = `${(lastSpace > 45 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:]+$/, '')}.`;
  } else if (!/[.!?]$/.test(role)) {
    role = `${role}.`;
  }
  return role;
}

export function extractConcepts(pages: ParsedPage[]): ParsedConcept[] {
  const byKey = new Map<string, ParsedConcept>();

  const register = (
    rawTerm: string,
    rawDef: string,
    sourceQuote: string,
    pageNumber: number
  ) => {
    const term = cleanTerm(rawTerm);
    const definition = cleanDefinition(rawDef);
    if (!isValidTerm(term) || !isValidDefinition(definition, term)) return;

    const key = term.toLowerCase();
    const candidate: ParsedConcept = {
      term,
      definition,
      shortRole: buildShortRole(definition),
      sourceQuote: normalizeWhitespace(sourceQuote).replace(/\s+/g, ' ').slice(0, 380),
      pageNumber,
    };

    const existing = byKey.get(key);
    if (!existing || candidate.definition.length > existing.definition.length) {
      if (!existing || existing.definition.length < 40) {
        byKey.set(key, candidate);
      }
    }
  };

  for (const page of pages) {
    const combined = page.speakerNotes
      ? `${page.content}\n${page.speakerNotes}`
      : page.content;
    const lines = combined
      .split(/\n+/)
      .map((line) => line.replace(/^[•\-*]\s*/, '').trim())
      .filter((line) => line.length >= 12);

    for (const line of lines) {
      const colonMatch = /^([A-Za-z0-9][A-Za-z0-9\s/()&.'+-]{1,46}?)\s*(?::|—|–|=|\s-\s)\s+(.{14,})$/.exec(
        line
      );
      if (colonMatch) {
        register(colonMatch[1] ?? '', colonMatch[2] ?? '', line, page.pageNumber);
        continue;
      }

      const sentences = line.split(/(?<=[.!?])\s+/);
      for (const sentence of sentences) {
        const defMatch = /^([A-Z][A-Za-z0-9\s/()-]{1,42}?)\s+(is defined as|refers to|means|is a|is an|is the|are|provides|handles|manages|converts|transfers|stores|protects|prevents|connects|determines|represents|measures|controls)\s+(.{12,})$/.exec(
          sentence.trim()
        );
        if (defMatch) {
          const verb = defMatch[2] ?? '';
          const tail = defMatch[3] ?? '';
          const builtDef = /^(is a|is an|is the|are|is defined as|refers to|means)$/i.test(verb)
            ? tail
            : `${verb} ${tail}`;
          register(defMatch[1] ?? '', builtDef, sentence, page.pageNumber);
        }
      }
    }

    for (const bold of page.boldTerms) {
      const cleanedBold = cleanTerm(bold);
      if (!isValidTerm(cleanedBold)) continue;
      const lowerBold = cleanedBold.toLowerCase();
      if (byKey.has(lowerBold)) continue;

      const matchingLine = lines.find((l) => l.toLowerCase().includes(lowerBold));
      if (!matchingLine) continue;
      const idx = matchingLine.toLowerCase().indexOf(lowerBold);
      const after = matchingLine.slice(idx + cleanedBold.length).trim();
      if (after.length >= 14) {
        register(cleanedBold, after, matchingLine, page.pageNumber);
      }
    }
  }

  return Array.from(byKey.values());
}