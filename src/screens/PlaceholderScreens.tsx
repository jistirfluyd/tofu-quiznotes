import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenHeader } from '../components/ScreenHeader';
import { getQuizAttemptById } from '../db/database';
import { DISPLAY_FONT } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { QuizAttemptSummary, RootStackParamList } from '../types';

export function ScoreSummaryScreen({
  navigation,
  route,
}: NativeStackScreenProps<RootStackParamList, 'ScoreSummary'>) {
  const { attemptId } = route.params;
  const { colors } = useTheme();
  const [attempt, setAttempt] = useState<QuizAttemptSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getQuizAttemptById(attemptId)
      .then((row) => {
        if (active) setAttempt(row);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attemptId]);

  const pct =
    attempt && attempt.total_items > 0
      ? Math.round((attempt.score / attempt.total_items) * 100)
      : 0;

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.safe, { backgroundColor: colors.bg }]}
    >
      <ScreenHeader
        title="Summary"
        onBack={() => navigation.navigate('MainTabs')}
      />
      <View style={styles.body}>
        {loading ? (
          <ActivityIndicator color={colors.accent} size="large" />
        ) : (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.scoreBig, { color: colors.accent }]}>
              {attempt ? `${attempt.score}/${attempt.total_items}` : '—'}
            </Text>
            <Text style={[styles.pctText, { color: colors.text }]}>
              {attempt ? `${pct}%` : 'Attempt not found'}
            </Text>
            <Text style={[styles.message, { color: colors.textMuted }]}>
              Saved to History. The expandable Answer Review accordion and Retry Wrong Items flow will be added in Phase 5.
            </Text>
            <Pressable
              onPress={() => navigation.navigate('MainTabs')}
              style={[styles.btn, { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.btnText, { color: colors.accentText }]}>
                Back to Library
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
  body: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    padding: 26,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  scoreBig: {
    fontFamily: DISPLAY_FONT,
    fontSize: 44,
    fontWeight: '700',
  },
  pctText: {
    fontSize: 18,
    fontWeight: '700',
  },
  message: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
  btn: {
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 14,
  },
  btnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});