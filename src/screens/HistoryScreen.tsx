import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Feather } from '@expo/vector-icons';
import { ScreenHeader } from '../components/ScreenHeader';
import { getQuizAttempts } from '../db/database';
import { DISPLAY_FONT } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { QuizAttemptSummary, RootStackParamList } from '../types';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

function formatTimerLabel(mode: QuizAttemptSummary['timer_mode']): string {
  if (mode === '30s') return '30s / item';
  if (mode === '60s') return '1m / item';
  return 'Untimed';
}

export function HistoryScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NavProp>();
  const [attempts, setAttempts] = useState<QuizAttemptSummary[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getQuizAttempts()
        .then((rows) => {
          if (active) {
            setAttempts(rows);
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [])
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader title="History" />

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
          return (
            <Pressable
              onPress={() =>
                navigation.navigate('ScoreSummary', {
                  attemptId: item.id,
                })
              }
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.86 : 1,
                },
              ]}
            >
              <View style={styles.cardBody}>
                <Text numberOfLines={1} style={[styles.cardTitle, { color: colors.text }]}>
                  {item.reviewer_title}
                </Text>
                <Text numberOfLines={1} style={[styles.cardMeta, { color: colors.textMuted }]}>
                  {item.total_items} items · {formatTimerLabel(item.timer_mode)}
                </Text>
              </View>
              <View style={[styles.scoreBadge, { backgroundColor: colors.accentSoft }]}>
                <Text style={[styles.scoreText, { color: colors.accent }]}>
                  {item.score}/{item.total_items} ({pct}%)
                </Text>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyIconWrap, { backgroundColor: colors.surfaceMuted }]}>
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
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  cardBody: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  cardMeta: {
    fontSize: 12,
    marginTop: 4,
  },
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  scoreText: {
    fontSize: 12,
    fontWeight: '700',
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