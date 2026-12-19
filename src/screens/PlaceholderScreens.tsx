import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScreenHeader } from '../components/ScreenHeader';
import { useTheme } from '../theme/ThemeContext';
import { RootStackParamList } from '../types';

function PlaceholderLayout({
  title,
  message,
  onBack,
}: {
  title: string;
  message: string;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.safe, { backgroundColor: colors.bg }]}
    >
      <ScreenHeader title={title} onBack={onBack} />
      <View style={styles.body}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.message, { color: colors.textMuted }]}>{message}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

export function DocumentViewerScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'DocumentViewer'>) {
  return (
    <PlaceholderLayout
      title="Document"
      message="The Chrome-style document viewer will be built in Phase 3."
      onBack={() => navigation.goBack()}
    />
  );
}

export function QuizSetupScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'QuizSetup'>) {
  return (
    <PlaceholderLayout
      title="Quiz Setup"
      message="The 3-step quiz setup will be built in Phase 4."
      onBack={() => navigation.goBack()}
    />
  );
}

export function ActiveQuizScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'ActiveQuiz'>) {
  return (
    <PlaceholderLayout
      title="Quiz"
      message="The active quiz screen and feedback cards will be built in Phase 4."
      onBack={() => navigation.goBack()}
    />
  );
}

export function ScoreSummaryScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'ScoreSummary'>) {
  return (
    <PlaceholderLayout
      title="Summary"
      message="The expandable score summary and Retry Wrong Items flow will be built in Phase 5."
      onBack={() => navigation.goBack()}
    />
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
    padding: 24,
    borderRadius: 18,
    borderWidth: 1,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});