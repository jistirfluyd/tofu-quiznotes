import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';
import { ScreenHeader } from '../components/ScreenHeader';
import { clearAllData, getDatabaseStats } from '../db/database';
import { useTheme } from '../theme/ThemeContext';
import { ThemeMode } from '../types';

export function SettingsScreen() {
  const { mode, colors, setTheme } = useTheme();
  const [stats, setStats] = useState({ reviewerCount: 0, attemptCount: 0 });

  const loadStats = useCallback(() => {
    getDatabaseStats()
      .then((next) => setStats(next))
      .catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStats();
    }, [loadStats])
  );

  const handleClearData = () => {
    Alert.alert(
      'Clear saved data?',
      'This removes all saved reviewers and quiz history from this device. Your theme preference stays saved.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearAllData();
              loadStats();
            } catch {
              Alert.alert('Could not clear data', 'Please try again.');
            }
          },
        },
      ]
    );
  };

  const renderThemeOption = (option: ThemeMode, label: string, icon: 'sun' | 'moon') => {
    const active = mode === option;
    return (
      <Pressable
        onPress={() => setTheme(option)}
        style={[
          styles.segmentButton,
          {
            backgroundColor: active ? colors.accent : 'transparent',
          },
        ]}
      >
        <Feather
          name={icon}
          size={15}
          color={active ? colors.accentText : colors.textMuted}
        />
        <Text
          style={[
            styles.segmentText,
            { color: active ? colors.accentText : colors.textMuted },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader title="Settings" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.groupLabel, { color: colors.textMuted }]}>APPEARANCE</Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Theme</Text>
            <View
              style={[
                styles.segmentWrap,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}
            >
              {renderThemeOption('light', 'Light', 'sun')}
              {renderThemeOption('dark', 'Dark', 'moon')}
            </View>
          </View>
        </View>

        <Text style={[styles.groupLabel, { color: colors.textMuted }]}>STORAGE</Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Saved reviewers</Text>
            <Text style={[styles.rowValue, { color: colors.textMuted }]}>
              {stats.reviewerCount}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.rowBetween}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Quiz attempts</Text>
            <Text style={[styles.rowValue, { color: colors.textMuted }]}>
              {stats.attemptCount}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable
            onPress={handleClearData}
            style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Feather name="trash-2" size={16} color={colors.danger} />
            <Text style={[styles.dangerText, { color: colors.danger }]}>
              Clear all reviewers & history
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.groupLabel, { color: colors.textMuted }]}>ABOUT</Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>QuizNotes</Text>
            <Text style={[styles.rowValue, { color: colors.textMuted }]}>v1.0.0</Text>
          </View>
          <Text style={[styles.aboutNote, { color: colors.textMuted }]}>
            Your reviewers, quiz history, and preferences stay directly on this device.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: 14,
    marginBottom: 8,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowValue: {
    fontSize: 14,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  dangerText: {
    fontSize: 14,
    fontWeight: '600',
  },
  segmentWrap: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  segmentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
  },
  aboutNote: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
});