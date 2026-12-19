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
import { getReviewerById, getReviewerConcepts } from '../db/database';
import {
  computeTypeSplit,
  formatSplitSummary,
  ITEM_PRESETS,
  PRIORITY_ORDER,
  TYPE_LABELS,
} from '../engine/quizEngine';
import { DISPLAY_FONT } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import {
  Concept,
  QuizType,
  Reviewer,
  RootStackParamList,
  TimerMode,
} from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'QuizSetup'>;

const TYPE_DESCRIPTIONS: Record<QuizType, string> = {
  MC: 'Pick 1 of 4 options',
  ID: 'Type the exact term',
  TF: 'Verify note statements',
  CASE: 'Apply to a scenario',
};

export function QuizSetupScreen({ navigation, route }: Props) {
  const { reviewerId } = route.params;
  const { colors } = useTheme();

  const [loading, setLoading] = useState(true);
  const [reviewer, setReviewer] = useState<Reviewer | null>(null);
  const [concepts, setConcepts] = useState<Concept[]>([]);

  const [selectedTypes, setSelectedTypes] = useState<QuizType[]>([
    'MC',
    'ID',
    'TF',
    'CASE',
  ]);
  const [selectedCount, setSelectedCount] = useState<number | null>(null);
  const [timerChoice, setTimerChoice] = useState<'none' | 'with'>('none');
  const [timerDuration, setTimerDuration] = useState<'30s' | '60s' | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rev = await getReviewerById(reviewerId);
        const list = await getReviewerConcepts(reviewerId);
        if (!active) return;
        setReviewer(rev);
        setConcepts(list);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reviewerId]);

  const conceptCount = concepts.length;

  const split = useMemo(() => {
    if (selectedCount === null) return {};
    return computeTypeSplit(selectedTypes, selectedCount, conceptCount);
  }, [selectedTypes, selectedCount, conceptCount]);

  const splitSummary = useMemo(() => formatSplitSummary(split), [split]);

  const toggleType = (type: QuizType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(type)) {
        if (prev.length === 1) return prev;
        return prev.filter((t) => t !== type);
      }
      return [...prev, type];
    });
  };

  const canStart =
    selectedTypes.length > 0 &&
    selectedCount !== null &&
    conceptCount >= selectedCount &&
    Object.keys(split).length > 0 &&
    (timerChoice === 'none' || timerDuration !== null);

  const handleStart = () => {
    if (!canStart || selectedCount === null) return;
    const timerMode: TimerMode =
      timerChoice === 'with' && timerDuration ? timerDuration : 'none';
    navigation.navigate('ActiveQuiz', {
      reviewerId,
      types: selectedTypes,
      itemCount: selectedCount,
      timerMode,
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

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="Quiz Setup"
        subtitle={reviewer ? reviewer.title : undefined}
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.stepSection}>
          <Text style={[styles.stepTag, { color: colors.accent }]}>STEP 1</Text>
          <Text style={[styles.stepTitle, { color: colors.text }]}>
            Types of quiz
          </Text>
          <Text style={[styles.stepDesc, { color: colors.textMuted }]}>
            Select one or more formats to include.
          </Text>

          <View style={styles.gridTwo}>
            {PRIORITY_ORDER.map((type) => {
              const active = selectedTypes.includes(type);
              return (
                <Pressable
                  key={type}
                  onPress={() => toggleType(type)}
                  style={({ pressed }) => [
                    styles.typeCard,
                    {
                      backgroundColor: active ? colors.surfaceTinted : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                      opacity: pressed ? 0.86 : 1,
                    },
                  ]}
                >
                  <View style={styles.typeCardTop}>
                    <Text
                      style={[
                        styles.typeTitle,
                        { color: active ? colors.accent : colors.text },
                      ]}
                    >
                      {TYPE_LABELS[type]}
                    </Text>
                    <View
                      style={[
                        styles.checkCircle,
                        {
                          backgroundColor: active ? colors.accent : 'transparent',
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      {active ? (
                        <Feather name="check" size={12} color={colors.accentText} />
                      ) : null}
                    </View>
                  </View>
                  <Text style={[styles.typeDesc, { color: colors.textMuted }]}>
                    {TYPE_DESCRIPTIONS[type]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.stepSection}>
          <Text style={[styles.stepTag, { color: colors.accent }]}>STEP 2</Text>
          <Text style={[styles.stepTitle, { color: colors.text }]}>
            Number of items
          </Text>
          <Text style={[styles.stepDesc, { color: colors.textMuted }]}>
            {conceptCount} {conceptCount === 1 ? 'concept' : 'concepts'} available from this file.
          </Text>

          <View style={styles.presetRow}>
            {ITEM_PRESETS.map((preset) => {
              const disabled = preset > conceptCount;
              const active = selectedCount === preset && !disabled;
              return (
                <Pressable
                  key={preset}
                  disabled={disabled}
                  onPress={() => setSelectedCount(preset)}
                  style={({ pressed }) => [
                    styles.presetBtn,
                    {
                      backgroundColor: active
                        ? colors.accent
                        : disabled
                          ? colors.surfaceMuted
                          : colors.surface,
                      borderColor: active
                        ? colors.accent
                        : disabled
                          ? colors.border
                          : colors.border,
                      opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetText,
                      {
                        color: active
                          ? colors.accentText
                          : disabled
                            ? colors.textSubtle
                            : colors.text,
                      },
                    ]}
                  >
                    1–{preset}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {conceptCount < 5 ? (
            <View
              style={[
                styles.noticeBox,
                { backgroundColor: colors.warningSoft, borderColor: colors.warning },
              ]}
            >
              <Feather name="alert-circle" size={16} color={colors.warning} />
              <Text style={[styles.noticeText, { color: colors.text }]}>
                This file has fewer than 5 extracted concepts. Add a longer reviewer with clear definitions or bullet notes to unlock quiz presets.
              </Text>
            </View>
          ) : selectedCount !== null && splitSummary ? (
            <Text style={[styles.splitHint, { color: colors.textMuted }]}>
              Auto-balance: {splitSummary}
            </Text>
          ) : null}
        </View>

        {selectedCount !== null ? (
          <View style={styles.stepSection}>
            <Text style={[styles.stepTag, { color: colors.accent }]}>STEP 3</Text>
            <Text style={[styles.stepTitle, { color: colors.text }]}>
              Timer mode
            </Text>
            <Text style={[styles.stepDesc, { color: colors.textMuted }]}>
              Choose whether to time each question.
            </Text>

            <View style={styles.timerRow}>
              <Pressable
                onPress={() => setTimerChoice('none')}
                style={[
                  styles.timerBtn,
                  {
                    backgroundColor:
                      timerChoice === 'none' ? colors.surfaceTinted : colors.surface,
                    borderColor:
                      timerChoice === 'none' ? colors.accent : colors.border,
                  },
                ]}
              >
                <Feather
                  name="sliders"
                  size={16}
                  color={timerChoice === 'none' ? colors.accent : colors.textMuted}
                />
                <Text
                  style={[
                    styles.timerBtnText,
                    {
                      color: timerChoice === 'none' ? colors.accent : colors.text,
                    },
                  ]}
                >
                  Without Timer
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setTimerChoice('with')}
                style={[
                  styles.timerBtn,
                  {
                    backgroundColor:
                      timerChoice === 'with' ? colors.surfaceTinted : colors.surface,
                    borderColor:
                      timerChoice === 'with' ? colors.accent : colors.border,
                  },
                ]}
              >
                <Feather
                  name="clock"
                  size={16}
                  color={timerChoice === 'with' ? colors.accent : colors.textMuted}
                />
                <Text
                  style={[
                    styles.timerBtnText,
                    {
                      color: timerChoice === 'with' ? colors.accent : colors.text,
                    },
                  ]}
                >
                  With Timer
                </Text>
              </Pressable>
            </View>

            {timerChoice === 'with' ? (
              <View style={styles.durationWrap}>
                <Text style={[styles.durationLabel, { color: colors.textMuted }]}>
                  Time per question
                </Text>
                <View style={styles.timerRow}>
                  {(
                    [
                      { key: '30s', label: '30 secs' },
                      { key: '60s', label: '1 min' },
                    ] as const
                  ).map((opt) => {
                    const active = timerDuration === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => setTimerDuration(opt.key)}
                        style={[
                          styles.durationBtn,
                          {
                            backgroundColor: active ? colors.accent : colors.surface,
                            borderColor: active ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.durationBtnText,
                            { color: active ? colors.accentText : colors.text },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}
      >
        <Pressable
          disabled={!canStart}
          onPress={handleStart}
          style={({ pressed }) => [
            styles.startBtn,
            {
              backgroundColor: !canStart
                ? colors.surfaceMuted
                : pressed
                  ? colors.accentPressed
                  : colors.accent,
            },
          ]}
        >
          <Text
            style={[
              styles.startBtnText,
              { color: !canStart ? colors.textSubtle : colors.accentText },
            ]}
          >
            Start Quiz
          </Text>
          <Feather
            name="arrow-right"
            size={18}
            color={!canStart ? colors.textSubtle : colors.accentText}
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 24,
  },
  stepSection: {
    gap: 8,
  },
  stepTag: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  stepTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 21,
    fontWeight: '700',
  },
  stepDesc: {
    fontSize: 13,
    marginBottom: 4,
  },
  gridTwo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  typeCard: {
    width: '48.5%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  typeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  typeTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 14,
    fontWeight: '700',
  },
  splitHint: {
    fontSize: 12,
    marginTop: 4,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 6,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  timerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
  },
  timerBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  durationWrap: {
    marginTop: 6,
    gap: 8,
  },
  durationLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  durationBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  bottomBar: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 16,
  },
  startBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
});