export type ThemeMode = 'light' | 'dark';

export type FileType = 'pdf' | 'docx' | 'pptx' | 'txt';

export type QuizType = 'MC' | 'ID' | 'TF' | 'CASE';

export type TimerMode = 'none' | '30s' | '60s';

export interface Reviewer {
  id: string;
  title: string;
  file_name: string;
  file_type: FileType;
  file_size: number;
  file_uri: string;
  page_count: number;
  raw_text: string;
  concept_count: number;
  created_at: string;
}

export interface ReviewerPage {
  id: number;
  reviewer_id: string;
  page_number: number;
  label: string;
  content: string;
  speaker_notes: string;
  bold_terms_json: string;
}

export interface Concept {
  id: number;
  reviewer_id: string;
  term: string;
  definition: string;
  short_role: string;
  source_quote: string;
  page_number: number;
}

export interface ParsedPage {
  pageNumber: number;
  label: string;
  content: string;
  speakerNotes: string;
  boldTerms: string[];
}

export interface ParsedConcept {
  term: string;
  definition: string;
  shortRole: string;
  sourceQuote: string;
  pageNumber: number;
}

export interface ParsedDocument {
  pages: ParsedPage[];
  rawText: string;
  isScannedOrEmpty: boolean;
}

export interface QuizOption {
  label: string;
  role: string;
}

export interface QuizQuestion {
  id: string;
  type: QuizType;
  prompt: string;
  scenario: string;
  options: QuizOption[];
  correctAnswer: string;
  conceptTerm: string;
  shortRole: string;
  sourceQuote: string;
  pageNumber: number;
  isTrueStatement?: boolean;
  swappedTerm?: string;
}

export interface AnswerGrade {
  isCorrect: boolean;
  isTimeout: boolean;
  isFuzzyAccepted: boolean;
  userAnswer: string;
  wrongNote: string;
  correctNote: string;
}

export interface QuizAttemptSummary {
  id: string;
  reviewer_id: string;
  reviewer_title: string;
  file_name: string;
  total_items: number;
  score: number;
  types_json: string;
  timer_mode: TimerMode;
  created_at: string;
}

export interface QuizAttemptItemRecord {
  id?: number;
  attempt_id: string;
  item_index: number;
  question_type: QuizType;
  prompt: string;
  scenario: string;
  options_json: string;
  correct_answer: string;
  user_answer: string;
  is_correct: number;
  is_timeout: number;
  source_quote: string;
  page_number: number;
  wrong_note: string;
  correct_note: string;
  concept_term: string;
  short_role: string;
}

export type TabParamList = {
  Library: undefined;
  History: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  MainTabs: undefined;
  DocumentViewer: {
    reviewerId: string;
    initialPage?: number;
    highlightTerm?: string;
  };
  QuizSetup: {
    reviewerId: string;
  };
  ActiveQuiz: {
    reviewerId: string;
    types: QuizType[];
    itemCount: number;
    timerMode: TimerMode;
    retryAttemptId?: string;
  };
 ScoreSummary: {
    attemptId: string;
    fromHistory?: boolean;
 }; 
}