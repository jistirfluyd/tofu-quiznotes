import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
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
import { Feather } from '@expo/vector-icons';
import {
  getQuizAttemptItems,
  getReviewerById,
  getReviewerConcepts,
  saveQuizAttempt,
} from '../db/database';
import {
  computeTypeSplit,
  generateQuizQuestions,
  gradeAnswer,
  TYPE_LABELS,
} from '../engine/quizEngine';
import { createId } from '../parsers/utils';
import { DISPLAY_FONT } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import {
  AnswerGrade,
  QuizAttemptItemRecord,
  QuizOption,
  QuizQuestion,
  QuizType,
  Reviewer,
  RootStackParamList,
} from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ActiveQuiz'>;

const LETTERS = ['A', 'B', 'C', 'D'];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseSavedOptions(raw: string): QuizOption[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildRetryQuestions(records: QuizAttemptItemRecord[]): QuizQuestion[] {
  return records
    .filter((item) => item.is_correct === 0)
    .map((item) => {
      const options = parseSavedOptions(item.options_json);
      let swappedTerm: string | undefined;
      if (item.question_type === 'TF' && item.correct_answer === 'False') {
        const match = /describes (.+?), not/i.exec(item.wrong_note);
        if (match && match[1]) {
          swappedTerm = match[1].trim();
        }
      }
      return {
        id: createId(),
        type: item.question_type,
        prompt: item.prompt,
        scenario: item.scenario,
        options,
        correctAnswer: item.correct_answer,
        conceptTerm: item.concept_term || item.correct_answer,
        shortRole: item.short_role,
        sourceQuote: item.source_quote,
        pageNumber: item.page_number,
        isTrueStatement:
          item.question_type === 'TF'
            ? item.correct_answer === 'True'
            : undefined,
        swappedTerm,
      };
    });
}

export function ActiveQuizScreen({ navigation, route }: Props) {
  const { reviewerId, types, itemCount, timerMode, retryAttemptId } = route.params;
  const { mode, colors, toggleTheme } = useTheme();
  const isRetry = Boolean(retryAttemptId);

  const timerLimit = timerMode === '30s' ? 30 : timerMode === '60s' ? 60 : 0;

  const [loading, setLoading] = useState(true);
  const [reviewer, setReviewer] = useState<Reviewer | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [activeTypes, setActiveTypes] = useState<QuizType[]>(types);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState('');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [grade, setGrade] = useState<AnswerGrade | null>(null);
  const [remaining, setRemaining] = useState(timerLimit);
  const [saving, setSaving] = useState(false);

  const recordsRef = useRef<QuizAttemptItemRecord[]>([]);
  const scoreRef = useRef(0);
  const submittedRef = useRef(false);
  const selectedRef = useRef('');
  const typedRef = useRef('');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const hintFade = useRef(new Animated.Value(0)).current;

  selectedRef.current = selectedOption;
  typedRef.current = typedAnswer;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rev = await getReviewerById(reviewerId);
        if (!active) return;
        setReviewer(rev);

        if (retryAttemptId) {
          const pastItems = await getQuizAttemptItems(retryAttemptId);
          if (!active) return;
          const rebuilt = buildRetryQuestions(pastItems);
          const uniqueTypes = Array.from(new Set(rebuilt.map((q) => q.type)));
          setActiveTypes(uniqueTypes.length > 0 ? uniqueTypes : types);
          setQuestions(rebuilt);
        } else {
          const concepts = await getReviewerConcepts(reviewerId);
          if (!active) return;
          const split = computeTypeSplit(types, itemCount, concepts.length);
          const built = generateQuizQuestions(concepts, split);
          setActiveTypes(types);
          setQuestions(built);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reviewerId, itemCount, retryAttemptId]);

  const activeQuestion = questions[currentIndex] ?? null;

  const commitGrade = (question: QuizQuestion, answerText: string, timedOutEmpty: boolean) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    Keyboard.dismiss();

    const result = gradeAnswer(question, answerText, timedOutEmpty);
    setGrade(result);

    if (result.isCorrect) {
      scoreRef.current += 1;
    }

    recordsRef.current.push({
      attempt_id: '',
      item_index: currentIndex,
      question_type: question.type,
      prompt: question.prompt,
      scenario: question.scenario,
      options_json: JSON.stringify(question.options),
      correct_answer: question.correctAnswer,
      user_answer: result.userAnswer,
      is_correct: result.isCorrect ? 1 : 0,
      is_timeout: result.isTimeout ? 1 : 0,
      source_quote: question.sourceQuote,
      page_number: question.pageNumber,
      wrong_note: result.wrongNote,
      correct_note: result.correctNote,
      concept_term: question.conceptTerm,
      short_role: question.shortRole,
    });

    hintFade.setValue(0);
    Animated.timing(hintFade, {
      toValue: 1,
      duration: 240,
      useNativeDriver: true,
    }).start();

    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 140);
  };

  useEffect(() => {
    if (loading || !activeQuestion || timerLimit === 0 || grade !== null) {
      return;
    }

    submittedRef.current = false;
    setRemaining(timerLimit);

    const interval = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (!submittedRef.current) {
            const currentAns =
              activeQuestion.type === 'ID'
                ? typedRef.current
                : selectedRef.current;
            const hasAns = currentAns.trim().length > 0;
            commitGrade(activeQuestion, currentAns, !hasAns);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [loading, currentIndex, activeQuestion?.id, timerLimit, grade === null]);

  const handleSubmit = () => {
    if (!activeQuestion || grade !== null) return;
    const raw = activeQuestion.type === 'ID' ? typedAnswer : selectedOption;
    if (!raw.trim()) return;
    commitGrade(activeQuestion, raw, false);
  };

  const handleNext = async () => {
    if (!reviewer) return;
    if (currentIndex + 1 < questions.length) {
      submittedRef.current = false;
      setSelectedOption('');
      setTypedAnswer('');
      setGrade(null);
      setRemaining(timerLimit);
      hintFade.setValue(0);
      setCurrentIndex((idx) => idx + 1);
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y: 0, animated: false });
      }, 20);
      return;
    }

    setSaving(true);
    try {
      const attemptId = createId();
      const attempt = {
        id: attemptId,
        reviewer_id: reviewer.id,
        reviewer_title: reviewer.title,
        file_name: reviewer.file_name,
        total_items: questions.length,
        score: scoreRef.current,
        types_json: JSON.stringify(activeTypes),
        timer_mode: timerMode,
        created_at: new Date().toISOString(),
      };
      const items = recordsRef.current.map((r) => ({
        ...r,
        attempt_id: attemptId,
      }));
      await saveQuizAttempt(attempt, items);
      navigation.replace('ScoreSummary', { attemptId });
    } catch {
      setSaving(false);
      Alert.alert('Could not save quiz', 'Please try again.');
    }
  };

  const handleExit = () => {
    Alert.alert(
      'Leave this quiz?',
      'Your progress in this session will not be saved.',
      [
        { text: 'Keep going', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () => navigation.goBack(),
        },
      ]
    );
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

  if (!reviewer || !activeQuestion) {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.safe, { backgroundColor: colors.bg, justifyContent: 'center', padding: 24 }]}
      >
        <Text style={[styles.emptyMsg, { color: colors.textMuted }]}>
          {isRetry
            ? 'No missed items found to retry.'
            : 'Could not generate questions from this reviewer.'}
        </Text>
        <Pressable
          onPress={() => navigation.goBack()}
          style={[styles.primaryBtn, { backgroundColor: colors.accent, marginTop: 16 }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.accentText }]}>
            Go back
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const timerColor =
    timerLimit > 0 && remaining <= 5
      ? colors.danger
      : timerLimit > 0 && remaining <= 10
        ? colors.warning
        : colors.text;

  const timerBg =
    timerLimit > 0 && remaining <= 5
      ? colors.dangerSoft
      : timerLimit > 0 && remaining <= 10
        ? colors.warningSoft
        : colors.surface;

  const timerBorder =
    timerLimit > 0 && remaining <= 5
      ? colors.danger
      : timerLimit > 0 && remaining <= 10
        ? colors.warning
        : colors.border;

  const progressPct = ((currentIndex + (grade ? 1 : 0)) / questions.length) * 100;
  const timerPct = timerLimit > 0 ? Math.max(0, (remaining / timerLimit) * 100) : 0;
  const canSubmit =
    activeQuestion.type === 'ID'
      ? typedAnswer.trim().length > 0
      : selectedOption.length > 0;
  const isPptx = reviewer.file_type === 'pptx';
  const unitLabel = isPptx ? 'Slide' : 'Page';
  const isLast = currentIndex + 1 === questions.length;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Pressable
          onPress={handleExit}
          hitSlop={8}
          style={[
            styles.roundBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Feather name="chevron-left" size={20} color={colors.text} />
        </Pressable>

        <Text style={[styles.headerTitle, { color: colors.text }]}>Quiz</Text>

        <View style={styles.headerRight}>
          {timerLimit > 0 ? (
            <View
              style={[
                styles.timerPill,
                { backgroundColor: timerBg, borderColor: timerBorder },
              ]}
            >
              <Feather name="clock" size={13} color={timerColor} />
              <Text style={[styles.timerPillText, { color: timerColor }]}>
                {formatCountdown(remaining)}
              </Text>
            </View>
          ) : null}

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
      </View>

      <View style={styles.progressSection}>
        <View style={styles.progressMeta}>
          <Text style={[styles.progressText, { color: colors.textMuted }]}>
            {isRetry ? 'Retry · ' : ''}Question {currentIndex + 1} of {questions.length}
          </Text>
          <View style={[styles.typeBadge, { backgroundColor: colors.accentSoft }]}>
            <Text style={[styles.typeBadgeText, { color: colors.accent }]}>
              {TYPE_LABELS[activeQuestion.type]}
            </Text>
          </View>
        </View>
        <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
          <View
            style={[
              styles.trackFill,
              { width: `${progressPct}%`, backgroundColor: colors.accent },
            ]}
          />
        </View>
        {timerLimit > 0 && grade === null ? (
          <View style={[styles.timerTrack, { backgroundColor: colors.surfaceMuted }]}>
            <View
              style={[
                styles.trackFill,
                {
                  width: `${timerPct}%`,
                  backgroundColor:
                    remaining <= 5
                      ? colors.danger
                      : remaining <= 10
                        ? colors.warning
                        : colors.accent,
                },
              ]}
            />
          </View>
        ) : null}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {activeQuestion.type === 'CASE' ? (
            <View
              style={[
                styles.questionCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.scenarioCard,
                  {
                    backgroundColor: colors.surfaceTinted,
                    borderLeftColor: colors.accent,
                  },
                ]}
              >
                <Text style={[styles.scenarioLabel, { color: colors.accent }]}>
                  CASE STUDY
                </Text>
                <Text style={[styles.scenarioBody, { color: colors.text }]}>
                  {activeQuestion.scenario}
                </Text>
              </View>
              <Text style={[styles.questionText, { color: colors.text }]}>
                {activeQuestion.prompt}
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.questionCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.questionText, { color: colors.text }]}>
                {activeQuestion.prompt}
              </Text>
            </View>
          )}

          {activeQuestion.type === 'MC' || activeQuestion.type === 'CASE' ? (
            <View style={styles.optionsList}>
              {activeQuestion.options.map((opt, idx) => {
                const isSelected = selectedOption === opt.label;
                const isCorrectOpt = opt.label === activeQuestion.correctAnswer;

                let cardBg = colors.surface;
                let cardBorder = colors.border;
                let badgeBg = colors.surfaceMuted;
                let badgeColor = colors.text;
                let labelColor = colors.text;

                if (grade === null) {
                  if (isSelected) {
                    cardBg = colors.surfaceTinted;
                    cardBorder = colors.accent;
                    badgeBg = colors.accent;
                    badgeColor = colors.accentText;
                    labelColor = colors.accent;
                  }
                } else {
                  if (isCorrectOpt) {
                    cardBg = colors.successSoft;
                    cardBorder = colors.success;
                    badgeBg = colors.success;
                    badgeColor = '#FFFFFF';
                    labelColor = colors.success;
                  } else if (isSelected && !grade.isCorrect) {
                    cardBg = colors.dangerSoft;
                    cardBorder = colors.danger;
                    badgeBg = colors.danger;
                    badgeColor = '#FFFFFF';
                    labelColor = colors.danger;
                  }
                }

                return (
                  <Pressable
                    key={`${opt.label}-${idx}`}
                    disabled={grade !== null}
                    onPress={() => setSelectedOption(opt.label)}
                    style={({ pressed }) => [
                      styles.optionCard,
                      {
                        backgroundColor: cardBg,
                        borderColor: cardBorder,
                        opacity: grade === null && pressed ? 0.88 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.letterBadge, { backgroundColor: badgeBg }]}>
                      <Text style={[styles.letterText, { color: badgeColor }]}>
                        {LETTERS[idx]}
                      </Text>
                    </View>
                    <View style={styles.optionTextWrap}>
                      <Text style={[styles.optionLabel, { color: labelColor }]}>
                        {opt.label}
                      </Text>
                      {grade !== null && opt.role ? (
                        <Animated.Text
                          style={[
                            styles.optionRole,
                            { color: colors.textMuted, opacity: hintFade },
                          ]}
                        >
                          {opt.role}
                        </Animated.Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {activeQuestion.type === 'TF' ? (
            <View style={styles.tfRow}>
              {(['True', 'False'] as const).map((val) => {
                const isSelected = selectedOption === val;
                const isCorrectOpt = val === activeQuestion.correctAnswer;

                let cardBg = colors.surface;
                let cardBorder = colors.border;
                let textColor = colors.text;

                if (grade === null) {
                  if (isSelected) {
                    cardBg = colors.surfaceTinted;
                    cardBorder = colors.accent;
                    textColor = colors.accent;
                  }
                } else if (isCorrectOpt) {
                  cardBg = colors.successSoft;
                  cardBorder = colors.success;
                  textColor = colors.success;
                } else if (isSelected && !grade.isCorrect) {
                  cardBg = colors.dangerSoft;
                  cardBorder = colors.danger;
                  textColor = colors.danger;
                }

                return (
                  <Pressable
                    key={val}
                    disabled={grade !== null}
                    onPress={() => setSelectedOption(val)}
                    style={[
                      styles.tfCard,
                      { backgroundColor: cardBg, borderColor: cardBorder },
                    ]}
                  >
                    <Text style={[styles.tfText, { color: textColor }]}>{val}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {activeQuestion.type === 'ID' ? (
            <View style={styles.idWrap}>
              <TextInput
                value={typedAnswer}
                onChangeText={setTypedAnswer}
                editable={grade === null}
                placeholder="Type your answer..."
                placeholderTextColor={colors.textSubtle}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
                style={[
                  styles.idInput,
                  {
                    backgroundColor: colors.surface,
                    borderColor:
                      grade === null
                        ? typedAnswer.trim()
                          ? colors.accent
                          : colors.border
                        : grade.isCorrect
                          ? colors.success
                          : colors.danger,
                    color: colors.text,
                  },
                ]}
              />
            </View>
          ) : null}

          {grade !== null ? (
            <View
              style={[
                styles.feedbackCard,
                {
                  backgroundColor: grade.isCorrect
                    ? colors.successSoft
                    : colors.dangerSoft,
                  borderColor: grade.isCorrect ? colors.success : colors.danger,
                },
              ]}
            >
              <View style={styles.feedbackHeader}>
                <Feather
                  name={grade.isCorrect ? 'check-circle' : 'x-circle'}
                  size={18}
                  color={grade.isCorrect ? colors.success : colors.danger}
                />
                <Text
                  style={[
                    styles.feedbackTitle,
                    { color: grade.isCorrect ? colors.success : colors.danger },
                  ]}
                >
                  {grade.isCorrect
                    ? grade.isFuzzyAccepted
                      ? 'Correct · minor typo accepted'
                      : 'Correct'
                    : grade.isTimeout
                      ? "Time's Up"
                      : 'Incorrect'}
                </Text>
              </View>

              {grade.isCorrect ? (
                <View
                  style={[
                    styles.feedbackBox,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.feedbackBody, { color: colors.text }]}>
                    {grade.correctNote}
                  </Text>
                </View>
              ) : (
                <>
                  <View
                    style={[
                      styles.feedbackBox,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.feedbackBody, { color: colors.text }]}>
                      <Text style={[styles.inlineLabel, { color: colors.danger }]}>
                        Wrong:{' '}
                      </Text>
                      {grade.wrongNote}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.feedbackBox,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.feedbackBody, { color: colors.text }]}>
                      <Text style={[styles.inlineLabel, { color: colors.success }]}>
                        Correct Answer:{' '}
                      </Text>
                      {grade.correctNote}
                    </Text>
                  </View>
                </>
              )}

              <View
                style={[styles.feedbackDivider, { backgroundColor: colors.border }]}
              />

              <View style={styles.feedbackFooter}>
                <Text
                  numberOfLines={1}
                  ellipsizeMode="middle"
                  style={[styles.sourceText, { color: colors.textMuted }]}
                >
                  {reviewer.file_name} · {unitLabel} {activeQuestion.pageNumber}
                </Text>
                <Pressable
                  onPress={() =>
                    navigation.navigate('DocumentViewer', {
                      reviewerId: reviewer.id,
                      initialPage: activeQuestion.pageNumber,
                      highlightTerm: activeQuestion.conceptTerm,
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
                  <Text style={[styles.peekBtnText, { color: colors.accent }]}>
                    View on {unitLabel} {activeQuestion.pageNumber}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <View
        style={[
          styles.bottomBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}
      >
        {grade === null ? (
          <Pressable
            disabled={!canSubmit}
            onPress={handleSubmit}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: !canSubmit
                  ? colors.surfaceMuted
                  : pressed
                    ? colors.accentPressed
                    : colors.accent,
              },
            ]}
          >
            <Text
              style={[
                styles.primaryBtnText,
                { color: !canSubmit ? colors.textSubtle : colors.accentText },
              ]}
            >
              Submit Answer
            </Text>
          </Pressable>
        ) : (
          <Pressable
            disabled={saving}
            onPress={handleNext}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: pressed ? colors.accentPressed : colors.accent,
              },
            ]}
          >
            {saving ? (
              <ActivityIndicator color={colors.accentText} size="small" />
            ) : (
              <>
                <Text style={[styles.primaryBtnText, { color: colors.accentText }]}>
                  {isLast ? 'Finish Quiz' : 'Next Question'}
                </Text>
                <Feather
                  name={isLast ? 'check' : 'arrow-right'}
                  size={18}
                  color={colors.accentText}
                />
              </>
            )}
          </Pressable>
        )}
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 10,
  },
  headerTitle: {
    flex: 1,
    fontFamily: DISPLAY_FONT,
    fontSize: 22,
    fontWeight: '700',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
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
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 17,
    borderWidth: 1,
  },
  timerPillText: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressSection: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 8,
  },
  progressMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressText: {
    fontSize: 13,
    fontWeight: '600',
  },
  typeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  track: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  timerTrack: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 3,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 26,
    gap: 14,
  },
  questionCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  scenarioCard: {
    borderRadius: 12,
    borderLeftWidth: 4,
    padding: 13,
    gap: 6,
  },
  scenarioLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  scenarioBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  questionText: {
    fontSize: 16.5,
    lineHeight: 24,
    fontWeight: '600',
  },
  optionsList: {
    gap: 10,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 15,
    borderWidth: 1,
    padding: 13,
    gap: 12,
  },
  letterBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: {
    fontSize: 13,
    fontWeight: '700',
  },
  optionTextWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingTop: 4,
    gap: 4,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  optionRole: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  tfRow: {
    flexDirection: 'row',
    gap: 12,
  },
  tfCard: {
    flex: 1,
    height: 60,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tfText: {
    fontSize: 16,
    fontWeight: '700',
  },
  idWrap: {
    gap: 8,
  },
  idInput: {
    borderRadius: 15,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
  },
  feedbackCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  feedbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  feedbackTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  feedbackBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  feedbackBody: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  inlineLabel: {
    fontWeight: '700',
  },
  feedbackDivider: {
    height: 1,
    marginTop: 2,
  },
  feedbackFooter: {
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
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 16,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptyMsg: {
    textAlign: 'center',
    fontSize: 15,
  },
});