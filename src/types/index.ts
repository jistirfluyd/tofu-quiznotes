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
  };
};