import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Feather } from '@expo/vector-icons';
import { ScreenHeader } from '../components/ScreenHeader';
import { deleteQuizAttempt, getQuizAttempts } from '../db/database';
import { TYPE_SHORT_LABELS } from '../engine/quizEngine';
import { DISPLAY_FONT } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { QuizAttemptSummary, QuizType, RootStackParamList } from '../types';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

function formatTimerLabel(mode: QuizAttemptSummary['timer_mode']): string {
  if (mode === '30s') return '30s / item';
  if (mode === '60s') return '1m / item';
  return 'Untimed';
}

function formatTypesLabel(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return '';
    return parsed
      .map((t: QuizType) => TYPE_SHORT_LABELS[t] ?? t)
      .join(' · ');
  } catch {
    return '';
  }
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function HistoryScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NavProp>();
  const [attempts, setAttempts] = useState<QuizAttemptSummary[]>([]);

  const loadAttempts = useCallback(() => {
    getQuizAttempts()
      .then((rows) => setAttempts(rows))
      .catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAttempts();
    }, [loadAttempts])
  );

  const confirmDelete = (item: QuizAttemptSummary) => {
    Alert.alert(
      'Delete attempt?',
      `Remove your ${item.score}/${item.total_items} result for "${item.reviewer_title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteQuizAttempt(item.id);
            loadAttempts();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader title="History" />

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
          RECENT ATTEMPTS
        </Text>
        <Text style={[styles.sectionCount, { color: colors.textSubtle }]}>
          {attempts.length} {attempts.length === 1 ? 'quiz' : 'quizzes'}
        </Text>
      </View>

      <FlatList
        data={attempts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          attempts.length === 0 ? styles.emptyContainer : null,
        ]}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        renderItem={({ item }) => {
          const pct =
            item.total_items > 0
              ? Math.round((item.score / item.total_items) * 100)
              : 0;
          const badgeBg =
            pct >= 80
              ? colors.successSoft
              : pct >= 50
                ? colors.warningSoft
                : colors.dangerSoft;
          const badgeColor =
            pct >= 80
              ? colors.success
              : pct >= 50
                ? colors.warning
                : colors.danger;
          const typesLabel = formatTypesLabel(item.types_json);
          const dateLabel = formatDateLabel(item.created_at);

          return (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Pressable
                onPress={() =>
                  navigation.navigate('ScoreSummary', {
                    attemptId: item.id,
                    fromHistory: true,
                  })
                }
                onLongPress={() => confirmDelete(item)}
                style={({ pressed }) => [
                  styles.cardMain,
                  { opacity: pressed ? 0.72 : 1 },
                ]}
              >
                <View style={styles.cardBody}>
                  <Text
                    numberOfLines={1}
                    style={[styles.cardTitle, { color: colors.text }]}
                  >
                    {item.reviewer_title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.cardMeta, { color: colors.textMuted }]}
                  >
                    {item.total_items} items · {formatTimerLabel(item.timer_mode)}
                    {dateLabel ? ` · ${dateLabel}` : ''}
                  </Text>
                  {typesLabel ? (
                    <Text
                      numberOfLines={1}
                      style={[styles.typesText, { color: colors.textSubtle }]}
                    >
                      {typesLabel}
                    </Text>
                  ) : null}
                </View>

                <View style={[styles.scoreBadge, { backgroundColor: badgeBg }]}>
                  <Text style={[styles.scoreText, { color: badgeColor }]}>
                    {item.score}/{item.total_items}
                  </Text>
                  <Text style={[styles.pctText, { color: badgeColor }]}>
                    {pct}%
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => confirmDelete(item)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Delete quiz attempt"
                style={({ pressed }) => [
                  styles.deleteBtn,
                  {
                    backgroundColor: pressed ? colors.dangerSoft : 'transparent',
                  },
                ]}
              >
                <Feather name="trash-2" size={16} color={colors.textSubtle} />
              </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.emptyIconWrap,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Feather name="clock" size={26} color={colors.textMuted} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No quiz attempts yet
            </Text>
            <Text style={[styles.emptyBody, { color: colors.textMuted }]}>
              Complete a quiz from any reviewer and your scores and missed items will appear here.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 6,
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  sectionCount: {
    fontSize: 12,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 12,
    gap: 6,
  },
  cardMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  cardMeta: {
    fontSize: 12,
    marginTop: 3,
  },
  typesText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
    letterSpacing: 0.3,
  },
  scoreBadge: {
    minWidth: 56,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'center',
  },
  scoreText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pctText: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1,
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    paddingHorizontal: 26,
    paddingVertical: 36,
    borderRadius: 22,
    borderWidth: 1,
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});