import {
  AnswerGrade,
  Concept,
  QuizOption,
  QuizQuestion,
  QuizType,
} from '../types';
import { createId, escapeRegex } from '../parsers/utils';

export const PRIORITY_ORDER: QuizType[] = ['MC', 'ID', 'TF', 'CASE'];

export const ITEM_PRESETS = [5, 10, 15, 20] as const;

export const CASE_FIXED_STEM =
  'Based on the scenario above, which concept applies?';

export const TYPE_LABELS: Record<QuizType, string> = {
  MC: 'Multiple Choice',
  ID: 'Identification',
  TF: 'True or False',
  CASE: 'Case Study',
};

export const TYPE_SHORT_LABELS: Record<QuizType, string> = {
  MC: 'MC',
  ID: 'ID',
  TF: 'T/F',
  CASE: 'CASE',
};

const ACTION_VERB_REGEX =
  /^(handles|provides|converts|stores|manages|transfers|protects|prevents|connects|determines|represents|measures|controls|assigns|splits|maps|tracks|links|uses|runs|sends|receives|checks|defines|describes|allows|enables|creates|builds|reads|writes|keeps|carries|holds|routes|filters|monitors|detects|regulates|delivers|translates|verifies|secures|processes|executes|supports|maintains|ensures|coordinates|balances|allocates)\b/i;

const GERUND_START_REGEX = /^[a-z]+ing\b/i;

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function isAcronymStart(text: string): boolean {
  if (text.length < 2) return false;
  return /[A-Z]/.test(text[0]) && /[A-Z0-9]/.test(text[1]);
}

function lowerFirst(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (isAcronymStart(trimmed)) return trimmed;
  return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
}

function upperFirst(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function ensurePeriod(text: string): string {
  const cleaned = text.trim().replace(/[,;:]+$/, '');
  if (!cleaned) return '';
  return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

function maskTerm(text: string, term: string): string {
  const cleanTerm = term.trim();
  if (cleanTerm.length < 2) return text;
  const escaped = escapeRegex(cleanTerm);
  const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
  return text.replace(regex, '________');
}

function cleanDefinitionText(def: string, term: string): string {
  let cleaned = def.replace(/\s+/g, ' ').trim();
  cleaned = cleaned.replace(/^(is defined as|refers to|means)\s+/i, '');
  cleaned = cleaned.replace(/^(is|are|was|were)\s+(a|an|the)\s+/i, '$2 ');
  cleaned = maskTerm(cleaned, term);
  return ensurePeriod(cleaned);
}

function extractScenarioClause(concept: Concept): string {
  const masked = maskTerm(concept.definition, concept.term)
    .replace(/\s+/g, ' ')
    .trim();
  const firstSentence = masked.split(/(?<=[.!?])\s+/)[0] ?? masked;
  let clause = firstSentence
    .replace(/[.!?]+$/, '')
    .replace(/^(it\s+)?(is defined as|refers to|means|represents)\s+/i, '')
    .replace(/^(is|are|was|were)\s+/i, '')
    .trim();
  clause = lowerFirst(clause);
  if (clause.length > 170) {
    const cut = clause.slice(0, 167);
    const space = cut.lastIndexOf(' ');
    clause = space > 80 ? cut.slice(0, space) : cut;
  }
  return clause.replace(/[,;:.]+$/, '').trim();
}

function buildCaseScenario(concept: Concept, variantIndex: number): string {
  const rawClause = extractScenarioClause(concept);
  const hay = `${concept.term} ${concept.definition}`;
  const isVerb = ACTION_VERB_REGEX.test(rawClause);
  const isGerund = GERUND_START_REGEX.test(rawClause);
  const isArticleNoun = /^(a|an|the)\s+/i.test(rawClause);

  const phraseAsProcess = isGerund
    ? rawClause
    : isVerb
      ? `a mechanism that ${rawClause}`
      : isArticleNoun
        ? rawClause
        : `a factor described as ${rawClause}`;

  const networkMatch =
    /\b(network|packet|frame|ip|ipv4|ipv6|tcp|udp|http|https|port|dns|dhcp|router|switch|subnet|mac|protocol|bandwidth|osi|layer|socket|firewall|vlan|nat|ssl|tls|lan|wan|ethernet)\b/i.test(
      hay
    );
  const hardwareMatch =
    /\b(sensor|voltage|current|pin|circuit|microcontroller|arduino|esp32|pwm|adc|gpio|signal|clock|motor|resistor|capacitor|transistor|relay|temperature|pulse|battery|interrupt|register|bus|i2c|spi|uart|hardware)\b/i.test(
      hay
    );
  const softwareMatch =
    /\b(database|sql|table|query|key|index|api|server|client|encrypt|hash|auth|token|thread|memory|cache|algorithm|compile|function|class|object|loop|variable|schema|transaction|software|app|code)\b/i.test(
      hay
    );
  const bioMatch =
    /\b(cell|blood|oxygen|heart|organ|tissue|enzyme|protein|acid|base|molecule|atom|electron|energy|force|mass|velocity|wave|disease|symptom|patient|dose|membrane|gene|dna|rna|bacteria|virus)\b/i.test(
      hay
    );
  const bizMatch =
    /\b(market|cost|profit|revenue|tax|budget|contract|policy|law|right|liability|risk|customer|brand|supply|demand|audit|asset|equity|loan|interest|inflation|strategy|stakeholder|management)\b/i.test(
      hay
    );

  let templates: string[];
  if (networkMatch) {
    templates = [
      `During a campus lab check, technicians inspect a setup relying on ${phraseAsProcess}.`,
      `While configuring office workstations, an IT intern encounters ${phraseAsProcess}.`,
      `While tracing traffic across a local subnet, the admin notes ${phraseAsProcess}.`,
    ];
  } else if (hardwareMatch) {
    templates = [
      `On a workbench prototype, a student needs to account for ${phraseAsProcess}.`,
      `During hardware testing, an engineer observes behavior tied to ${phraseAsProcess}.`,
      `While wiring up a microcontroller circuit, the build depends on ${phraseAsProcess}.`,
    ];
  } else if (softwareMatch) {
    templates = [
      `While auditing an application design, a developer flags a step involving ${phraseAsProcess}.`,
      `Before shipping an update, the engineering team verifies ${phraseAsProcess}.`,
      `During a backend walkthrough, a reviewer points out ${phraseAsProcess}.`,
    ];
  } else if (bioMatch) {
    templates = [
      `While examining a sample in the lab, students observe ${phraseAsProcess}.`,
      `During a case review, a researcher highlights the role of ${phraseAsProcess}.`,
      `In a field study log, the team documents an instance of ${phraseAsProcess}.`,
    ];
  } else if (bizMatch) {
    templates = [
      `In a quarterly planning meeting, an analyst evaluates a situation involving ${phraseAsProcess}.`,
      `While reviewing an agreement draft, a manager notes a clause centered on ${phraseAsProcess}.`,
      `During an operations audit, a team responds to a case defined by ${phraseAsProcess}.`,
    ];
  } else {
    templates = [
      `During a practical exercise, a student works through an example involving ${phraseAsProcess}.`,
      `In a class review problem, the notes point to a situation featuring ${phraseAsProcess}.`,
      `While analyzing a real-world example, a learner notices ${phraseAsProcess}.`,
    ];
  }

  return ensurePeriod(templates[variantIndex % templates.length]);
}

function formatStatement(term: string, def: string): string {
  const cleaned = def.replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '');
  if (!cleaned) return `${term}.`;
  if (ACTION_VERB_REGEX.test(cleaned)) {
    return ensurePeriod(`${term} ${lowerFirst(cleaned)}`);
  }
  if (/^(is|are|was|were|refers to|means|can|may|must|should|has|have)\b/i.test(cleaned)) {
    return ensurePeriod(`${term} ${lowerFirst(cleaned)}`);
  }
  return ensurePeriod(`${term}: ${upperFirst(cleaned)}`);
}

function normalizeForId(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[.,;!?]+$/g, '')
    .replace(/\s+/g, ' ');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function isFuzzyIdMatch(userRaw: string, expectedRaw: string): {
  matched: boolean;
  fuzzy: boolean;
} {
  const u = normalizeForId(userRaw);
  const e = normalizeForId(expectedRaw);
  if (!u) return { matched: false, fuzzy: false };
  if (u === e) return { matched: true, fuzzy: false };

  const isStrictAcronym = /^[A-Z0-9-]{2,6}$/.test(expectedRaw.trim());
  if (isStrictAcronym) {
    return { matched: false, fuzzy: false };
  }

  let maxDist = 0;
  if (e.length >= 12) maxDist = Math.min(3, Math.floor(e.length * 0.2));
  else if (e.length >= 7) maxDist = 2;
  else if (e.length >= 4) maxDist = 1;

  if (maxDist === 0) return { matched: false, fuzzy: false };
  return { matched: levenshtein(u, e) <= maxDist, fuzzy: true };
}

export function isTypeEligible(type: QuizType, conceptCount: number): boolean {
  if (type === 'MC' || type === 'CASE') return conceptCount >= 4;
  if (type === 'TF') return conceptCount >= 2;
  return conceptCount >= 1;
}

export function computeTypeSplit(
  selectedTypes: QuizType[],
  totalCount: number,
  conceptCount: number
): Partial<Record<QuizType, number>> {
  const ordered = PRIORITY_ORDER.filter((t) => selectedTypes.includes(t));
  const eligible = ordered.filter((t) => isTypeEligible(t, conceptCount));
  if (eligible.length === 0 || totalCount <= 0) {
    return {};
  }

  const base = Math.floor(totalCount / eligible.length);
  const rem = totalCount % eligible.length;
  const split: Partial<Record<QuizType, number>> = {};

  eligible.forEach((type, idx) => {
    const count = base + (idx < rem ? 1 : 0);
    if (count > 0) {
      split[type] = count;
    }
  });

  return split;
}

export function formatSplitSummary(
  split: Partial<Record<QuizType, number>>
): string {
  const parts: string[] = [];
  for (const type of PRIORITY_ORDER) {
    const count = split[type] ?? 0;
    if (count > 0) {
      parts.push(`${count} ${TYPE_SHORT_LABELS[type]}`);
    }
  }
  return parts.join(' · ');
}

function buildOptions(correct: Concept, pool: Concept[]): QuizOption[] {
  const others = shuffle(
    pool.filter((c) => c.term.toLowerCase() !== correct.term.toLowerCase())
  ).slice(0, 3);

  const combined = [correct, ...others].map((c) => ({
    label: c.term,
    role: c.short_role || ensurePeriod(c.definition.slice(0, 90)),
  }));
  return shuffle(combined);
}

export function generateQuizQuestions(
  concepts: Concept[],
  split: Partial<Record<QuizType, number>>
): QuizQuestion[] {
  if (concepts.length === 0) return [];

  const shuffledConcepts = shuffle(concepts);
  let cursor = 0;

  const takeConcept = (): Concept => {
    const item = shuffledConcepts[cursor % shuffledConcepts.length];
    cursor += 1;
    return item;
  };

  const questions: QuizQuestion[] = [];
  let tfIndex = 0;
  let caseIndex = 0;

  for (const type of PRIORITY_ORDER) {
    const count = split[type] ?? 0;
    for (let i = 0; i < count; i += 1) {
      const target = takeConcept();

      if (type === 'MC') {
        const desc = cleanDefinitionText(target.definition, target.term);
        questions.push({
          id: createId(),
          type: 'MC',
          prompt: `Which term best matches this description?\n\n"${desc}"`,
          scenario: '',
          options: buildOptions(target, concepts),
          correctAnswer: target.term,
          conceptTerm: target.term,
          shortRole: target.short_role,
          sourceQuote: target.source_quote,
          pageNumber: target.page_number,
        });
      } else if (type === 'ID') {
        const desc = cleanDefinitionText(target.definition, target.term);
        questions.push({
          id: createId(),
          type: 'ID',
          prompt: `Identify the term described below:\n\n"${desc}"`,
          scenario: '',
          options: [],
          correctAnswer: target.term,
          conceptTerm: target.term,
          shortRole: target.short_role,
          sourceQuote: target.source_quote,
          pageNumber: target.page_number,
        });
      } else if (type === 'TF') {
        const makeTrue = tfIndex % 2 === 0;
        tfIndex += 1;
        const swapCandidates = concepts.filter(
          (c) => c.term.toLowerCase() !== target.term.toLowerCase()
        );
        const swap =
          !makeTrue && swapCandidates.length > 0
            ? swapCandidates[Math.floor(Math.random() * swapCandidates.length)]
            : null;

        if (swap) {
          questions.push({
            id: createId(),
            type: 'TF',
            prompt: formatStatement(target.term, swap.definition),
            scenario: '',
            options: [
              { label: 'True', role: '' },
              { label: 'False', role: '' },
            ],
            correctAnswer: 'False',
            conceptTerm: target.term,
            shortRole: target.short_role,
            sourceQuote: target.source_quote,
            pageNumber: target.page_number,
            isTrueStatement: false,
            swappedTerm: swap.term,
          });
        } else {
          questions.push({
            id: createId(),
            type: 'TF',
            prompt: formatStatement(target.term, target.definition),
            scenario: '',
            options: [
              { label: 'True', role: '' },
              { label: 'False', role: '' },
            ],
            correctAnswer: 'True',
            conceptTerm: target.term,
            shortRole: target.short_role,
            sourceQuote: target.source_quote,
            pageNumber: target.page_number,
            isTrueStatement: true,
          });
        }
      } else {
        const scenario = buildCaseScenario(target, caseIndex);
        caseIndex += 1;
        questions.push({
          id: createId(),
          type: 'CASE',
          prompt: CASE_FIXED_STEM,
          scenario,
          options: buildOptions(target, concepts),
          correctAnswer: target.term,
          conceptTerm: target.term,
          shortRole: target.short_role,
          sourceQuote: target.source_quote,
          pageNumber: target.page_number,
        });
      }
    }
  }

  return shuffle(questions);
}

export function gradeAnswer(
  question: QuizQuestion,
  rawAnswer: string,
  timedOutWithoutAnswer: boolean
): AnswerGrade {
  const trimmed = rawAnswer.trim();

  if (timedOutWithoutAnswer || !trimmed) {
    return {
      isCorrect: false,
      isTimeout: true,
      isFuzzyAccepted: false,
      userAnswer: '',
      wrongNote: 'Time ran out before an answer was submitted.',
      correctNote: `${question.correctAnswer} — "${question.sourceQuote}"`,
    };
  }

  if (question.type === 'ID') {
    const res = isFuzzyIdMatch(trimmed, question.correctAnswer);
    if (res.matched) {
      return {
        isCorrect: true,
        isTimeout: false,
        isFuzzyAccepted: res.fuzzy,
        userAnswer: trimmed,
        wrongNote: '',
        correctNote: res.fuzzy
          ? `${question.correctAnswer} (minor typo accepted) — "${question.sourceQuote}"`
          : `${question.correctAnswer} — "${question.sourceQuote}"`,
      };
    }
    return {
      isCorrect: false,
      isTimeout: false,
      isFuzzyAccepted: false,
      userAnswer: trimmed,
      wrongNote: `"${trimmed}" does not match the term described in your notes.`,
      correctNote: `${question.correctAnswer} — "${question.sourceQuote}"`,
    };
  }

  if (question.type === 'TF') {
    const isCorrect = trimmed === question.correctAnswer;
    if (isCorrect) {
      return {
        isCorrect: true,
        isTimeout: false,
        isFuzzyAccepted: false,
        userAnswer: trimmed,
        wrongNote: '',
        correctNote: `${question.correctAnswer} — "${question.sourceQuote}"`,
      };
    }

const wrongNote =
      question.isTrueStatement === false && question.swappedTerm
        ? `This statement actually describes ${question.swappedTerm}, not ${question.conceptTerm}.`
        : question.correctAnswer === 'False'
          ? `This statement does not match your notes for ${question.conceptTerm}.`
          : `You answered False, but this statement matches your notes for ${question.conceptTerm}.`;

    return {
      isCorrect: false,
      isTimeout: false,
      isFuzzyAccepted: false,
      userAnswer: trimmed,
      wrongNote,
      correctNote: `${question.correctAnswer} — "${question.sourceQuote}"`,
    };
  }

  const isCorrect = trimmed === question.correctAnswer;
  if (isCorrect) {
    return {
      isCorrect: true,
      isTimeout: false,
      isFuzzyAccepted: false,
      userAnswer: trimmed,
      wrongNote: '',
      correctNote: `${question.correctAnswer} — "${question.sourceQuote}"`,
    };
  }

  const chosen = question.options.find((opt) => opt.label === trimmed);
  const wrongNote = chosen?.role
    ? question.type === 'CASE'
      ? `${chosen.label} actually deals with: ${lowerFirst(chosen.role)}`
      : `${chosen.label} actually refers to: ${lowerFirst(chosen.role)}`
    : `${trimmed} does not match the description in your notes.`;

  return {
    isCorrect: false,
    isTimeout: false,
    isFuzzyAccepted: false,
    userAnswer: trimmed,
    wrongNote,
    correctNote: `${question.correctAnswer} — "${question.sourceQuote}"`,
  };
}