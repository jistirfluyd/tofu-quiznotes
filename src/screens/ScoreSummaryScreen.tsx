import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Feather } from '@expo/vector-icons';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  getQuizAttemptById,
  getQuizAttemptItems,
  getReviewerById,
} from '../db/database';
import { TYPE_SHORT_LABELS } from '../engine/quizEngine';
import { DISPLAY_FONT } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import {
  QuizAttemptItemRecord,
  QuizAttemptSummary,
  QuizOption,
  QuizType,
  Reviewer,
  RootStackParamList,
} from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ScoreSummary'>;

type ReviewFilter = 'all' | 'wrong' | 'correct';

const LETTERS = ['A', 'B', 'C', 'D'];

function parseOptions(raw: string): QuizOption[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseTypes(raw: string): QuizType[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatTimerLabel(mode: QuizAttemptSummary['timer_mode']): string {
  if (mode === '30s') return '30s / item';
  if (mode === '60s') return '1m / item';
  return 'Untimed';
}

function formatScoreRemark(pct: number): string {
  if (pct === 100) return 'Perfect score';
  if (pct >= 80) return 'Excellent work';
  if (pct >= 60) return 'Solid run';
  if (pct >= 40) return 'Getting closer';
  return 'Worth another review';
}

function formatAttemptDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function previewPrompt(item: QuizAttemptItemRecord): string {
  if (item.question_type === 'CASE' && item.scenario) {
    return item.scenario;
  }
  return item.prompt.replace(/\n+/g, ' ').trim();
}

export function ScoreSummaryScreen({ navigation, route }: Props) {
  const { attemptId, fromHistory } = route.params;
  const { colors } = useTheme();

  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState<QuizAttemptSummary | null>(null);
  const [reviewer, setReviewer] = useState<Reviewer | null>(null);
  const [items, setItems] = useState<QuizAttemptItemRecord[]>([]);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const att = await getQuizAttemptById(attemptId);
        if (!active) return;
        setAttempt(att);
        if (att) {
          const [rows, rev] = await Promise.all([
            getQuizAttemptItems(attemptId),
            getReviewerById(att.reviewer_id),
          ]);
          if (!active) return;
          setItems(rows);
          setReviewer(rev);
          const firstWrong = rows.find((r) => r.is_correct === 0);
          if (firstWrong) {
            setExpanded({ [firstWrong.item_index]: true });
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attemptId]);

  const counts = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let timedOut = 0;
    for (const item of items) {
      if (item.is_correct === 1) {
        correct += 1;
      } else {
        wrong += 1;
        if (item.is_timeout === 1) timedOut += 1;
      }
    }
    return { correct, wrong, timedOut };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filter === 'wrong') return items.filter((i) => i.is_correct === 0);
    if (filter === 'correct') return items.filter((i) => i.is_correct === 1);
    return items;
  }, [items, filter]);

  const toggleExpand = (idx: number) => {
    setExpanded((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const handleBack = () => {
    if (fromHistory) {
      navigation.goBack();
    } else {
      navigation.popToTop();
    }
  };

  const handleRetryWrong = () => {
    if (!attempt || counts.wrong === 0) return;
    navigation.navigate('ActiveQuiz', {
      reviewerId: attempt.reviewer_id,
      types: parseTypes(attempt.types_json),
      itemCount: counts.wrong,
      timerMode: attempt.timer_mode,
      retryAttemptId: attempt.id,
    });
  };

  const handleNewQuiz = () => {
    if (!attempt) return;
    navigation.navigate('QuizSetup', {
      reviewerId: attempt.reviewer_id,
    });
  };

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

  if (!attempt) {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.safe, { backgroundColor: colors.bg }]}
      >
        <ScreenHeader title="Summary" onBack={handleBack} />
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyText, { color: colors.textMuted }]}>
            This quiz attempt could not be found.
          </Text>
          <Pressable
            onPress={handleBack}
            style={[styles.primaryBtn, { backgroundColor: colors.accent, marginTop: 16 }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.accentText }]}>
              Go back
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const pct =
    attempt.total_items > 0
      ? Math.round((attempt.score / attempt.total_items) * 100)
      : 0;
  const isPptx =
    reviewer?.file_type === 'pptx' ||
    attempt.file_name.toLowerCase().endsWith('.pptx');
  const unitLabel = isPptx ? 'Slide' : 'Page';
  const typesLabel = parseTypes(attempt.types_json)
    .map((t) => TYPE_SHORT_LABELS[t] ?? t)
    .join(' · ');
  const scoreTone =
    pct >= 80 ? colors.success : pct >= 50 ? colors.warning : colors.danger;
  const scoreToneSoft =
    pct >= 80
      ? colors.successSoft
      : pct >= 50
        ? colors.warningSoft
        : colors.dangerSoft;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="Summary"
        subtitle={attempt.reviewer_title}
        onBack={handleBack}
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View
          style={[
            styles.heroCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={[styles.scoreRing, { backgroundColor: scoreToneSoft }]}>
            <Text style={[styles.scoreBig, { color: scoreTone }]}>
              {attempt.score}/{attempt.total_items}
            </Text>
            <Text style={[styles.scorePct, { color: scoreTone }]}>{pct}%</Text>
          </View>

          <Text style={[styles.remarkText, { color: colors.text }]}>
            {formatScoreRemark(pct)}
          </Text>

          <View style={styles.metaPills}>
            <View style={[styles.metaPill, { backgroundColor: colors.surfaceMuted }]}>
              <Feather name="clock" size={12} color={colors.textMuted} />
              <Text style={[styles.metaPillText, { color: colors.textMuted }]}>
                {formatTimerLabel(attempt.timer_mode)}
              </Text>
            </View>
            {typesLabel ? (
              <View style={[styles.metaPill, { backgroundColor: colors.accentSoft }]}>
                <Text style={[styles.metaPillText, { color: colors.accent }]}>
                  {typesLabel}
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={[styles.dateText, { color: colors.textSubtle }]}>
            {formatAttemptDate(attempt.created_at)}
          </Text>

          <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
            <View style={styles.statCell}>
              <Text style={[styles.statVal, { color: colors.success }]}>
                {counts.correct}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                Correct
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statCell}>
              <Text style={[styles.statVal, { color: colors.danger }]}>
                {counts.wrong}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                Missed
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statCell}>
              <Text style={[styles.statVal, { color: colors.warning }]}>
                {counts.timedOut}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                Timed out
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.reviewHeader}>
          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            ANSWER REVIEW
          </Text>
          <View style={styles.filterRow}>
            {(
              [
                { key: 'all', label: `All (${items.length})` },
                { key: 'wrong', label: `Wrong (${counts.wrong})` },
                { key: 'correct', label: `Correct (${counts.correct})` },
              ] as const
            ).map((opt) => {
              const active = filter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setFilter(opt.key)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active ? colors.accent : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      { color: active ? colors.accentText : colors.textMuted },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {filteredItems.length === 0 ? (
          <View
            style={[
              styles.noMatchCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              {filter === 'wrong'
                ? 'No wrong answers in this quiz.'
                : 'No items match this filter.'}
            </Text>
          </View>
        ) : (
          <View style={styles.accordionList}>
            {filteredItems.map((item) => {
              const isOpen = Boolean(expanded[item.item_index]);
              const isCorrect = item.is_correct === 1;
              const isTimeout = item.is_timeout === 1;
              const options = parseOptions(item.options_json);
              const correctText =
                item.correct_note ||
                `${item.correct_answer} — "${item.source_quote}"`;
              const wrongText =
                item.wrong_note ||
                (isTimeout
                  ? 'Time ran out before an answer was submitted.'
                  : `"${item.user_answer}" does not match your notes.`);

              return (
                <View
                  key={`${item.attempt_id}-${item.item_index}`}
                  style={[
                    styles.accordionCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: isOpen
                        ? isCorrect
                          ? colors.success
                          : colors.danger
                        : colors.border,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => toggleExpand(item.item_index)}
                    style={styles.accordionHeader}
                  >
                    <View
                      style={[
                        styles.statusIconWrap,
                        {
                          backgroundColor: isCorrect
                            ? colors.successSoft
                            : colors.dangerSoft,
                        },
                      ]}
                    >
                      <Feather
                        name={isCorrect ? 'check' : isTimeout ? 'clock' : 'x'}
                        size={14}
                        color={isCorrect ? colors.success : colors.danger}
                      />
                    </View>

                    <View style={styles.accordionTitleWrap}>
                      <View style={styles.accordionMetaRow}>
                        <Text style={[styles.itemNum, { color: colors.text }]}>
                          #{item.item_index + 1}
                        </Text>
                        <View
                          style={[
                            styles.itemTypeBadge,
                            { backgroundColor: colors.accentSoft },
                          ]}
                        >
                          <Text
                            style={[styles.itemTypeText, { color: colors.accent }]}
                          >
                            {TYPE_SHORT_LABELS[item.question_type]}
                          </Text>
                        </View>
                        {isTimeout ? (
                          <Text
                            style={[styles.timeoutTag, { color: colors.danger }]}
                          >
                            Time's Up
                          </Text>
                        ) : null}
                      </View>
                      <Text
                        numberOfLines={isOpen ? 2 : 1}
                        style={[styles.itemPreview, { color: colors.textMuted }]}
                      >
                        {previewPrompt(item)}
                      </Text>
                    </View>

                    <Feather
                      name={isOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={colors.textSubtle}
                    />
                  </Pressable>

                  {isOpen ? (
                    <View
                      style={[
                        styles.accordionBody,
                        { borderTopColor: colors.border },
                      ]}
                    >
                      {item.question_type === 'CASE' && item.scenario ? (
                        <View
                          style={[
                            styles.scenarioCard,
                            {
                              backgroundColor: colors.surfaceTinted,
                              borderLeftColor: colors.accent,
                            },
                          ]}
                        >
                          <Text
                            style={[styles.scenarioLabel, { color: colors.accent }]}
                          >
                            CASE STUDY
                          </Text>
                          <Text
                            style={[styles.scenarioBody, { color: colors.text }]}
                          >
                            {item.scenario}
                          </Text>
                        </View>
                      ) : null}

                      <Text style={[styles.fullPrompt, { color: colors.text }]}>
                        {item.prompt}
                      </Text>

                      {(item.question_type === 'MC' ||
                        item.question_type === 'CASE') &&
                      options.length > 0 ? (
                        <View style={styles.optionsList}>
                          {options.map((opt, idx) => {
                            const isOptCorrect = opt.label === item.correct_answer;
                            const isOptUserWrong =
                              !isCorrect && opt.label === item.user_answer;
                            const optBg = isOptCorrect
                              ? colors.successSoft
                              : isOptUserWrong
                                ? colors.dangerSoft
                                : colors.bg;
                            const optBorder = isOptCorrect
                              ? colors.success
                              : isOptUserWrong
                                ? colors.danger
                                : colors.border;
                            const badgeBg = isOptCorrect
                              ? colors.success
                              : isOptUserWrong
                                ? colors.danger
                                : colors.surfaceMuted;
                            const badgeText =
                              isOptCorrect || isOptUserWrong
                                ? '#FFFFFF'
                                : colors.text;
                            const labelColor = isOptCorrect
                              ? colors.success
                              : isOptUserWrong
                                ? colors.danger
                                : colors.text;

                            return (
                              <View
                                key={`${opt.label}-${idx}`}
                                style={[
                                  styles.optionRow,
                                  {
                                    backgroundColor: optBg,
                                    borderColor: optBorder,
                                  },
                                ]}
                              >
                                <View
                                  style={[
                                    styles.letterBadge,
                                    { backgroundColor: badgeBg },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.letterText,
                                      { color: badgeText },
                                    ]}
                                  >
                                    {LETTERS[idx]}
                                  </Text>
                                </View>
                                <View style={styles.optionTextWrap}>
                                  <Text
                                    style={[
                                      styles.optionLabel,
                                      { color: labelColor },
                                    ]}
                                  >
                                    {opt.label}
                                  </Text>
                                  {opt.role ? (
                                    <Text
                                      style={[
                                        styles.optionRole,
                                        { color: colors.textMuted },
                                      ]}
                                    >
                                      {opt.role}
                                    </Text>
                                  ) : null}
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      ) : null}

                      {isCorrect ? (
                        <View
                          style={[
                            styles.feedbackBox,
                            {
                              backgroundColor: colors.successSoft,
                              borderColor: colors.success,
                            },
                          ]}
                        >
                          <Text
                            style={[styles.feedbackBody, { color: colors.text }]}
                          >
                            {correctText}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.feedbackStack}>
                          <View
                            style={[
                              styles.feedbackBox,
                              {
                                backgroundColor: colors.dangerSoft,
                                borderColor: colors.danger,
                              },
                            ]}
                          >
                            <Text
                              style={[styles.feedbackBody, { color: colors.text }]}
                            >
                              <Text
                                style={[
                                  styles.inlineLabel,
                                  { color: colors.danger },
                                ]}
                              >
                                Wrong:{' '}
                              </Text>
                              {wrongText}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.feedbackBox,
                              {
                                backgroundColor: colors.successSoft,
                                borderColor: colors.success,
                              },
                            ]}
                          >
                            <Text
                              style={[styles.feedbackBody, { color: colors.text }]}
                            >
                              <Text
                                style={[
                                  styles.inlineLabel,
                                  { color: colors.success },
                                ]}
                              >
                                Correct Answer:{' '}
                              </Text>
                              {correctText}
                            </Text>
                          </View>
                        </View>
                      )}

                      <View
                        style={[
                          styles.footerDivider,
                          { backgroundColor: colors.border },
                        ]}
                      />

                      <View style={styles.itemFooter}>
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="middle"
                          style={[styles.sourceText, { color: colors.textMuted }]}
                        >
                          {attempt.file_name} · {unitLabel} {item.page_number}
                        </Text>
                        <Pressable
                          onPress={() =>
                            navigation.navigate('DocumentViewer', {
                              reviewerId: attempt.reviewer_id,
                              initialPage: item.page_number,
                              highlightTerm: item.concept_term || item.correct_answer,
                            })
                          }
                          style={[
                            styles.peekBtn,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.accent,
                            },
                          ]}
                        >
                          <Text
                            style={[styles.peekBtnText, { color: colors.accent }]}
                          >
                            View on {unitLabel} {item.page_number}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}
      >
        {counts.wrong > 0 ? (
          <View style={styles.bottomRow}>
            <Pressable
              onPress={handleNewQuiz}
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                New Quiz
              </Text>
            </Pressable>
            <Pressable
              onPress={handleRetryWrong}
              style={({ pressed }) => [
                styles.primaryBtnFlex,
                {
                  backgroundColor: pressed ? colors.accentPressed : colors.accent,
                },
              ]}
            >
              <Feather name="rotate-ccw" size={16} color={colors.accentText} />
              <Text style={[styles.primaryBtnText, { color: colors.accentText }]}>
                Retry Wrong ({counts.wrong})
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.bottomRow}>
            <Pressable
              onPress={() => navigation.popToTop()}
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                Library
              </Text>
            </Pressable>
            <Pressable
              onPress={handleNewQuiz}
              style={({ pressed }) => [
                styles.primaryBtnFlex,
                {
                  backgroundColor: pressed ? colors.accentPressed : colors.accent,
                },
              ]}
            >
              <Feather name="plus-circle" size={16} color={colors.accentText} />
              <Text style={[styles.primaryBtnText, { color: colors.accentText }]}>
                New Quiz Mix
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 28,
    gap: 18,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  heroCard: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 18,
    alignItems: 'center',
    gap: 10,
  },
  scoreRing: {
    minWidth: 132,
    paddingVertical: 14,
    paddingHorizontal: 22,
    borderRadius: 20,
    alignItems: 'center',
    gap: 2,
  },
  scoreBig: {
    fontFamily: DISPLAY_FONT,
    fontSize: 38,
    fontWeight: '700',
  },
  scorePct: {
    fontSize: 15,
    fontWeight: '700',
  },
  remarkText: {
    fontFamily: DISPLAY_FONT,
    fontSize: 21,
    fontWeight: '700',
    marginTop: 2,
  },
  metaPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dateText: {
    fontSize: 12,
  },
  statsRow: {
    flexDirection: 'row',
    width: '100%',
    borderTopWidth: 1,
    marginTop: 8,
    paddingTop: 14,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: '100%',
  },
  statVal: {
    fontSize: 20,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  reviewHeader: {
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  noMatchCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
  },
  accordionList: {
    gap: 10,
  },
  accordionCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 11,
  },
  statusIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accordionTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  accordionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  itemNum: {
    fontSize: 13,
    fontWeight: '700',
  },
  itemTypeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  itemTypeText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  timeoutTag: {
    fontSize: 11,
    fontWeight: '700',
  },
  itemPreview: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  accordionBody: {
    borderTopWidth: 1,
    padding: 14,
    gap: 11,
  },
  scenarioCard: {
    borderRadius: 11,
    borderLeftWidth: 3,
    padding: 11,
    gap: 4,
  },
  scenarioLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  scenarioBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  fullPrompt: {
    fontSize: 14.5,
    lineHeight: 21,
    fontWeight: '600',
  },
  optionsList: {
    gap: 7,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 10,
  },
  letterBadge: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  optionTextWrap: {
    flex: 1,
    gap: 2,
  },
  optionLabel: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  optionRole: {
    fontSize: 12,
    lineHeight: 16,
  },
  feedbackStack: {
    gap: 8,
  },
  feedbackBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
  },
  feedbackBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  inlineLabel: {
    fontWeight: '700',
  },
  footerDivider: {
    height: 1,
  },
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sourceText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '500',
  },
  peekBtn: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  peekBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  bottomBar: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderTopWidth: 1,
  },
  bottomRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    height: 50,
    paddingHorizontal: 18,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  primaryBtn: {
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnFlex: {
    flex: 1,
    flexDirection: 'row',
    height: 50,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});