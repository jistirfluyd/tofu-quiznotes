import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { WebView } from 'react-native-webview';
import { Feather } from '@expo/vector-icons';
import { getReviewerById, getReviewerPages } from '../db/database';
import { removeReviewerAndFile } from '../parsers';
import { escapeRegex, getParentDirUri } from '../parsers/utils';
import { DISPLAY_FONT } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { Reviewer, ReviewerPage, RootStackParamList } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'DocumentViewer'>;

type ViewMode = 'primary' | 'text';

function renderHighlightedText(
  text: string,
  query: string,
  highlightBg: string,
  textColor: string,
  boldColor: string
): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;

  const regex = new RegExp(`(${escapeRegex(trimmed)})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    part.toLowerCase() === trimmed.toLowerCase() ? (
      <Text
        key={`m-${idx}`}
        style={{
          backgroundColor: highlightBg,
          color: boldColor,
          fontWeight: '700',
        }}
      >
        {part}
      </Text>
    ) : (
      <Text key={`t-${idx}`} style={{ color: textColor }}>
        {part}
      </Text>
    )
  );
}

export function DocumentViewerScreen({ navigation, route }: Props) {
  const { reviewerId, initialPage, highlightTerm } = route.params;
  const { mode, colors, toggleTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [reviewer, setReviewer] = useState<Reviewer | null>(null);
  const [pages, setPages] = useState<ReviewerPage[]>([]);
  const [currentPage, setCurrentPage] = useState(initialPage ?? 1);
  const [pageInput, setPageInput] = useState(String(initialPage ?? 1));
  const [zoom, setZoom] = useState(100);
  const [searchOpen, setSearchOpen] = useState(Boolean(highlightTerm));
  const [searchQuery, setSearchQuery] = useState(highlightTerm ?? '');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('primary');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rev = await getReviewerById(reviewerId);
        const rows = await getReviewerPages(reviewerId);
        if (!active) return;
        setReviewer(rev);
        setPages(rows);
        const safePage = Math.max(
          1,
          Math.min(initialPage ?? 1, Math.max(1, rows.length))
        );
        setCurrentPage(safePage);
        setPageInput(String(safePage));
        if (highlightTerm) {
          setViewMode('text');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reviewerId, initialPage, highlightTerm]);

  const canShowIosOriginalPdf =
    reviewer?.file_type === 'pdf' &&
    Platform.OS === 'ios' &&
    reviewer.file_uri.startsWith('file://');

  const isPptx = reviewer?.file_type === 'pptx';
  const totalPages = Math.max(1, pages.length);
  const activePage = pages[Math.min(currentPage - 1, totalPages - 1)] ?? null;

  const matchingPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: number[] = [];
    for (const p of pages) {
      const hay = `${p.content}\n${p.speaker_notes}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push(p.page_number);
      }
    }
    return hits;
  }, [pages, searchQuery]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  useEffect(() => {
    setActiveMatchIdx(0);
    if (searchQuery.trim() && matchingPages.length > 0) {
      setCurrentPage(matchingPages[0]);
      if (canShowIosOriginalPdf) {
        setViewMode('text');
      }
    }
  }, [searchQuery]);

  const jumpToPage = (target: number) => {
    const clamped = Math.max(1, Math.min(totalPages, target));
    setCurrentPage(clamped);
    setPageInput(String(clamped));
  };

  const handlePageInputSubmit = () => {
    const num = parseInt(pageInput, 10);
    if (Number.isFinite(num)) {
      jumpToPage(num);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const cycleMatch = (delta: number) => {
    if (matchingPages.length === 0) return;
    const nextIdx =
      (activeMatchIdx + delta + matchingPages.length) % matchingPages.length;
    setActiveMatchIdx(nextIdx);
    jumpToPage(matchingPages[nextIdx]);
  };

  const handleDelete = () => {
    if (!reviewer) return;
    Alert.alert(
      'Delete reviewer?',
      `Remove "${reviewer.title}" and its saved quiz history?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await removeReviewerAndFile(reviewer);
            navigation.goBack();
          },
        },
      ]
    );
  };

  const scaleFactor = zoom / 100;
  const bodyFontSize = Math.round(14.5 * scaleFactor);
  const bodyLineHeight = Math.round(23 * scaleFactor);
  const titleFontSize = Math.round(21 * scaleFactor);

  if (loading) {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.safe, { backgroundColor: colors.bg, justifyContent: 'center' }]}
      >
        <ActivityIndicator color={colors.accent} size="large" />
      </SafeAreaView>
    );
  }

  if (!reviewer) {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.safe, { backgroundColor: colors.bg, justifyContent: 'center', padding: 24 }]}
      >
        <Text style={[styles.missingText, { color: colors.textMuted }]}>
          Reviewer not found.
        </Text>
        <Pressable
          onPress={() => navigation.goBack()}
          style={[styles.ctaButton, { backgroundColor: colors.accent, marginTop: 16 }]}
        >
          <Text style={[styles.ctaText, { color: colors.accentText }]}>Back to Library</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const unitLabel = isPptx
    ? totalPages === 1
      ? 'slide'
      : 'slides'
    : totalPages === 1
      ? 'page'
      : 'pages';

  const lines = (activePage?.content ?? '').split('\n').filter((l) => l.trim().length > 0);
  const slideTitle = isPptx && lines.length > 0 ? lines[0] : '';
  const slideBodyLines = isPptx && lines.length > 1 ? lines.slice(1) : [];

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          style={[
            styles.roundBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Feather name="chevron-left" size={20} color={colors.text} />
        </Pressable>

        <View style={styles.headerTitleWrap}>
          <Text numberOfLines={1} style={[styles.headerTitle, { color: colors.text }]}>
            {reviewer.title}
          </Text>
          <View style={styles.metaRow}>
            <View style={[styles.formatBadge, { backgroundColor: colors.accentSoft }]}>
              <Text style={[styles.formatBadgeText, { color: colors.accent }]}>
                {reviewer.file_type.toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.headerMeta, { color: colors.textMuted }]}>
              {totalPages} {unitLabel}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={handleDelete}
          hitSlop={8}
          style={[
            styles.roundBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Feather name="trash-2" size={16} color={colors.textMuted} />
        </Pressable>

        <Pressable
          onPress={toggleTheme}
          hitSlop={8}
          style={[
            styles.roundBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Feather
            name={mode === 'dark' ? 'sun' : 'moon'}
            size={17}
            color={colors.accent}
          />
        </Pressable>
      </View>

      <View
        style={[
          styles.toolbar,
          { backgroundColor: colors.bg, borderBottomColor: colors.border },
        ]}
      >
        {!(canShowIosOriginalPdf && viewMode === 'primary') ? (
          <View
            style={[
              styles.toolPill,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Pressable
              disabled={currentPage <= 1}
              onPress={() => jumpToPage(currentPage - 1)}
              hitSlop={6}
              style={{ opacity: currentPage <= 1 ? 0.35 : 1, paddingHorizontal: 4 }}
            >
              <Feather name="chevron-left" size={16} color={colors.text} />
            </Pressable>
            <TextInput
              value={pageInput}
              onChangeText={setPageInput}
              onSubmitEditing={handlePageInputSubmit}
              onBlur={handlePageInputSubmit}
              keyboardType="number-pad"
              returnKeyType="go"
              selectTextOnFocus
              style={[
                styles.pageInput,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceMuted,
                },
              ]}
            />
            <Text style={[styles.pageTotal, { color: colors.textMuted }]}>
              / {totalPages}
            </Text>
            <Pressable
              disabled={currentPage >= totalPages}
              onPress={() => jumpToPage(currentPage + 1)}
              hitSlop={6}
              style={{ opacity: currentPage >= totalPages ? 0.35 : 1, paddingHorizontal: 4 }}
            >
              <Feather name="chevron-right" size={16} color={colors.text} />
            </Pressable>
          </View>
        ) : (
          <Text style={[styles.pdfModeHint, { color: colors.textMuted }]}>
            Original PDF view
          </Text>
        )}

        <View style={styles.toolbarRight}>
          {!(canShowIosOriginalPdf && viewMode === 'primary') ? (
            <View
              style={[
                styles.toolPill,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Pressable
                onPress={() => setZoom((z) => Math.max(70, z - 10))}
                hitSlop={6}
                style={{ paddingHorizontal: 4 }}
              >
                <Feather name="minus" size={15} color={colors.text} />
              </Pressable>
              <Text style={[styles.zoomText, { color: colors.text }]}>{zoom}%</Text>
              <Pressable
                onPress={() => setZoom((z) => Math.min(160, z + 10))}
                hitSlop={6}
                style={{ paddingHorizontal: 4 }}
              >
                <Feather name="plus" size={15} color={colors.text} />
              </Pressable>
            </View>
          ) : null}

          {isPptx || canShowIosOriginalPdf ? (
            <Pressable
              onPress={() => setViewMode((v) => (v === 'primary' ? 'text' : 'primary'))}
              style={[
                styles.modeBtn,
                {
                  backgroundColor:
                    viewMode === 'text' ? colors.accentSoft : colors.surface,
                  borderColor: viewMode === 'text' ? colors.accent : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  { color: viewMode === 'text' ? colors.accent : colors.textMuted },
                ]}
              >
                {viewMode === 'primary' ? 'Text' : isPptx ? 'Slide' : 'PDF'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => {
              setSearchOpen((open) => !open);
              if (!searchOpen && canShowIosOriginalPdf) {
                setViewMode('text');
              }
            }}
            style={[
              styles.searchToggle,
              {
                backgroundColor: searchOpen ? colors.accentSoft : colors.surface,
                borderColor: searchOpen ? colors.accent : colors.border,
              },
            ]}
          >
            <Feather
              name="search"
              size={15}
              color={searchOpen ? colors.accent : colors.text}
            />
          </Pressable>
        </View>
      </View>

      {searchOpen ? (
        <View
          style={[
            styles.searchBar,
            { backgroundColor: colors.surface, borderBottomColor: colors.border },
          ]}
        >
          <Feather name="search" size={15} color={colors.textSubtle} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Find in document..."
            placeholderTextColor={colors.textSubtle}
            autoFocus={!highlightTerm}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {searchQuery.trim().length > 0 ? (
            <View style={styles.matchNav}>
              <Text style={[styles.matchCount, { color: colors.textMuted }]}>
                {matchingPages.length === 0
                  ? '0'
                  : `${activeMatchIdx + 1}/${matchingPages.length}`}
              </Text>
              <Pressable onPress={() => cycleMatch(-1)} hitSlop={6}>
                <Feather name="chevron-up" size={16} color={colors.textMuted} />
              </Pressable>
              <Pressable onPress={() => cycleMatch(1)} hitSlop={6}>
                <Feather name="chevron-down" size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          ) : null}
          <Pressable
            onPress={() => {
              setSearchQuery('');
              setSearchOpen(false);
            }}
            hitSlop={6}
          >
            <Feather name="x" size={16} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : null}

      {canShowIosOriginalPdf && viewMode === 'primary' ? (
        <WebView
          source={{ uri: reviewer.file_uri }}
          originWhitelist={['*']}
          allowingReadAccessToURL={getParentDirUri(reviewer.file_uri)}
          style={{ flex: 1, backgroundColor: colors.surfaceMuted }}
        />
      ) : (
        <ScrollView
          style={{ flex: 1, backgroundColor: colors.surfaceMuted }}
          contentContainerStyle={styles.viewerScroll}
        >
          {isPptx && viewMode === 'primary' ? (
            <View
              style={[
                styles.slideCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={[styles.slideAccentBar, { backgroundColor: colors.accent }]} />
              <View style={styles.slideHeader}>
                <Text
                  style={[
                    styles.slideTitle,
                    { color: colors.text, fontSize: titleFontSize },
                  ]}
                >
                  {slideTitle
                    ? renderHighlightedText(
                        slideTitle,
                        searchQuery,
                        colors.warningSoft,
                        colors.text,
                        colors.text
                      )
                    : `Slide ${currentPage}`}
                </Text>
                <Text style={[styles.sheetCorner, { color: colors.textSubtle }]}>
                  Slide {currentPage} / {totalPages}
                </Text>
              </View>

              <View style={[styles.slideDivider, { backgroundColor: colors.border }]} />

              <View style={styles.slideBody}>
                {slideBodyLines.length > 0 ? (
                  slideBodyLines.map((line, i) => (
                    <Text
                      key={i}
                      style={{
                        fontSize: bodyFontSize,
                        lineHeight: bodyLineHeight,
                        color: colors.text,
                        marginBottom: 8,
                      }}
                    >
                      {renderHighlightedText(
                        line,
                        searchQuery,
                        colors.warningSoft,
                        colors.text,
                        colors.text
                      )}
                    </Text>
                  ))
                ) : lines.length === 0 ? (
                  <Text style={[styles.emptyPageText, { color: colors.textSubtle }]}>
                    No readable text on this slide.
                  </Text>
                ) : null}
              </View>

              {activePage?.speaker_notes ? (
                <View
                  style={[
                    styles.notesDrawer,
                    {
                      borderTopColor: colors.border,
                      backgroundColor: colors.bg,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => setNotesExpanded((prev) => !prev)}
                    style={styles.notesHeader}
                  >
                    <Text style={[styles.notesLabel, { color: colors.textMuted }]}>
                      Speaker Notes
                    </Text>
                    <Feather
                      name={notesExpanded ? 'chevron-up' : 'chevron-down'}
                      size={16}
                      color={colors.textMuted}
                    />
                  </Pressable>
                  {notesExpanded ? (
                    <Text
                      style={[
                        styles.notesBody,
                        { color: colors.text, fontSize: Math.max(12.5, bodyFontSize - 1) },
                      ]}
                    >
                      {renderHighlightedText(
                        activePage.speaker_notes,
                        searchQuery,
                        colors.warningSoft,
                        colors.text,
                        colors.text
                      )}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : (
            <View
              style={[
                styles.paperSheet,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.sheetTopRow}>
                <Text numberOfLines={1} style={[styles.sheetHeaderLabel, { color: colors.textSubtle }]}>
                  {reviewer.file_name}
                </Text>
                <Text style={[styles.sheetCorner, { color: colors.textSubtle }]}>
                  {activePage?.label ?? `Page ${currentPage}`} / {totalPages}
                </Text>
              </View>
              <View style={[styles.slideDivider, { backgroundColor: colors.border }]} />
              {activePage?.content ? (
                <Text
                  selectable
                  style={{
                    fontSize: bodyFontSize,
                    lineHeight: bodyLineHeight,
                    color: colors.text,
                  }}
                >
                  {renderHighlightedText(
                    activePage.content,
                    searchQuery,
                    colors.warningSoft,
                    colors.text,
                    colors.text
                  )}
                </Text>
              ) : (
                <Text style={[styles.emptyPageText, { color: colors.textSubtle }]}>
                  No selectable text was extracted from this page.
                </Text>
              )}

              {activePage?.speaker_notes ? (
                <View style={[styles.inlineNotes, { borderTopColor: colors.border }]}>
                  <Text style={[styles.notesLabel, { color: colors.textMuted, marginBottom: 6 }]}>
                    SPEAKER NOTES
                  </Text>
                  <Text
                    selectable
                    style={{
                      fontSize: Math.max(12.5, bodyFontSize - 1),
                      lineHeight: Math.round(bodyLineHeight * 0.92),
                      color: colors.textMuted,
                    }}
                  >
                    {renderHighlightedText(
                      activePage.speaker_notes,
                      searchQuery,
                      colors.warningSoft,
                      colors.textMuted,
                      colors.text
                    )}
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </ScrollView>
      )}

      <View
        style={[
          styles.bottomBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}
      >
        <View style={styles.bottomInfo}>
          <Text style={[styles.bottomCount, { color: colors.text }]}>
            {reviewer.concept_count}{' '}
            {reviewer.concept_count === 1 ? 'concept' : 'concepts'} ready
          </Text>
          <Text style={[styles.bottomSub, { color: colors.textMuted }]}>
            {reviewer.concept_count >= 5
              ? 'Ready for quiz setup'
              : reviewer.concept_count > 0
                ? 'Short file detected'
                : 'View-only document'}
          </Text>
        </View>
        <Pressable
          disabled={reviewer.concept_count === 0}
          onPress={() => navigation.navigate('QuizSetup', { reviewerId: reviewer.id })}
          style={({ pressed }) => [
            styles.ctaButton,
            {
              backgroundColor:
                reviewer.concept_count === 0
                  ? colors.surfaceMuted
                  : pressed
                    ? colors.accentPressed
                    : colors.accent,
            },
          ]}
        >
          <Text
            style={[
              styles.ctaText,
              {
                color:
                  reviewer.concept_count === 0
                    ? colors.textSubtle
                    : colors.accentText,
              },
            ]}
          >
            Create Quiz
          </Text>
          <Feather
            name="arrow-right"
            size={16}
            color={
              reviewer.concept_count === 0 ? colors.textSubtle : colors.accentText
            }
          />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  roundBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 18,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  formatBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  formatBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  headerMeta: {
    fontSize: 12,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  toolbarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toolPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 6,
    gap: 4,
  },
  pageInput: {
    minWidth: 32,
    height: 24,
    borderRadius: 6,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 4,
    paddingVertical: 0,
  },
  pageTotal: {
    fontSize: 12,
    fontWeight: '600',
  },
  zoomText: {
    fontSize: 12,
    fontWeight: '600',
    minWidth: 36,
    textAlign: 'center',
  },
  pdfModeHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  modeBtn: {
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  searchToggle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 4,
  },
  matchNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  matchCount: {
    fontSize: 12,
    fontWeight: '600',
    marginRight: 2,
  },
  viewerScroll: {
    padding: 16,
    paddingBottom: 28,
  },
  paperSheet: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
    minHeight: 380,
  },
  sheetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sheetHeaderLabel: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  sheetCorner: {
    fontSize: 11,
    fontWeight: '600',
  },
  slideCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    minHeight: 260,
  },
  slideAccentBar: {
    height: 5,
    width: '100%',
  },
  slideHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 16,
  },
  slideTitle: {
    flex: 1,
    fontFamily: DISPLAY_FONT,
    fontWeight: '700',
  },
  slideDivider: {
    height: 1,
    marginVertical: 12,
    marginHorizontal: 18,
  },
  slideBody: {
    paddingHorizontal: 18,
    paddingBottom: 20,
    minHeight: 150,
  },
  notesDrawer: {
    borderTopWidth: 1,
  },
  notesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  notesLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  notesBody: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    lineHeight: 20,
  },
  inlineNotes: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  emptyPageText: {
    fontSize: 14,
    fontStyle: 'italic',
    paddingVertical: 20,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    gap: 12,
  },
  bottomInfo: {
    flex: 1,
  },
  bottomCount: {
    fontSize: 14,
    fontWeight: '700',
  },
  bottomSub: {
    fontSize: 12,
    marginTop: 2,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
  },
  ctaText: {
    fontSize: 14,
    fontWeight: '700',
  },
  missingText: {
    textAlign: 'center',
    fontSize: 15,
  },
});