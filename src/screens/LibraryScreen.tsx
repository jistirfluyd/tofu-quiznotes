import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Feather } from '@expo/vector-icons';
import { ScreenHeader } from '../components/ScreenHeader';
import { getReviewers } from '../db/database';
import { DISPLAY_FONT } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { Reviewer, RootStackParamList } from '../types';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export function LibraryScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NavProp>();
  const [reviewers, setReviewers] = useState<Reviewer[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getReviewers()
        .then((rows) => {
          if (active) {
            setReviewers(rows);
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [])
  );

  const handleUploadPress = () => {
    Alert.alert(
      'Upload coming in Phase 3',
      'The file picker, document parser, and Chrome-style viewer will be wired up next.'
    );
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="QuizNotes"
        rightSlot={
          <Pressable
            onPress={handleUploadPress}
            style={({ pressed }) => [
              styles.uploadPill,
              {
                backgroundColor: pressed ? colors.accentPressed : colors.accent,
              },
            ]}
          >
            <Feather name="plus" size={16} color={colors.accentText} />
            <Text style={[styles.uploadPillText, { color: colors.accentText }]}>Upload</Text>
          </Pressable>
        }
      />

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>LIBRARY</Text>
        <Text style={[styles.sectionCount, { color: colors.textSubtle }]}>
          {reviewers.length} {reviewers.length === 1 ? 'file' : 'files'}
        </Text>
      </View>

      <FlatList
        data={reviewers}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          reviewers.length === 0 ? styles.emptyContainer : null,
        ]}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        renderItem={({ item }) => (
          <Pressable
            onPress={() =>
              navigation.navigate('DocumentViewer', {
                reviewerId: item.id,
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
            <View style={[styles.typeBadge, { backgroundColor: colors.accentSoft }]}>
              <Text style={[styles.typeBadgeText, { color: colors.accent }]}>
                {item.file_type.toUpperCase()}
              </Text>
            </View>
            <View style={styles.cardBody}>
              <Text numberOfLines={1} style={[styles.cardTitle, { color: colors.text }]}>
                {item.title}
              </Text>
              <Text numberOfLines={1} style={[styles.cardMeta, { color: colors.textMuted }]}>
                {item.page_count}{' '}
                {item.file_type === 'pptx'
                  ? item.page_count === 1
                    ? 'slide'
                    : 'slides'
                  : item.page_count === 1
                    ? 'page'
                    : 'pages'}{' '}
                · {item.concept_count} {item.concept_count === 1 ? 'concept' : 'concepts'}
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.textSubtle} />
          </Pressable>
        )}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyIconWrap, { backgroundColor: colors.accentSoft }]}>
              <Feather name="book-open" size={26} color={colors.accent} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No reviewers yet
            </Text>
            <Text style={[styles.emptyBody, { color: colors.textMuted }]}>
              Upload a PDF, DOCX, or PPTX file from your device to read it and build practice quizzes.
            </Text>
            <Pressable
              onPress={handleUploadPress}
              style={({ pressed }) => [
                styles.emptyButton,
                { backgroundColor: pressed ? colors.accentPressed : colors.accent },
              ]}
            >
              <Feather name="upload" size={16} color={colors.accentText} />
              <Text style={[styles.emptyButtonText, { color: colors.accentText }]}>
                Upload a file
              </Text>
            </Pressable>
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
  uploadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  uploadPillText: {
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  typeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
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
    marginTop: 3,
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
    marginBottom: 22,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 14,
  },
  emptyButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
});