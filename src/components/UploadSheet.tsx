import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { DISPLAY_FONT } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';

interface UploadSheetProps {
  visible: boolean;
  busy: boolean;
  busyLabel: string;
  onClose: () => void;
  onPickFromDevice: () => void;
}

const FORMAT_CHIPS = ['PDF', 'DOCX', 'PPTX', 'TXT', 'MD', 'CSV'];

export function UploadSheet({
  visible,
  busy,
  busyLabel,
  onClose,
  onPickFromDevice,
}: UploadSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={() => {
            if (!busy) onClose();
          }}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          <View style={styles.headerRow}>
            <View>
              <Text style={[styles.title, { color: colors.text }]}>
                Upload a file
              </Text>
              <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                Choose a reviewer or slide deck to preview and quiz.
              </Text>
            </View>
            {!busy ? (
              <Pressable
                onPress={onClose}
                hitSlop={8}
                style={[
                  styles.closeBtn,
                  {
                    backgroundColor: colors.surfaceMuted,
                  },
                ]}
              >
                <Feather name="x" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {busy ? (
            <View
              style={[
                styles.busyCard,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}
            >
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={[styles.busyText, { color: colors.text }]}>
                {busyLabel || 'Processing file...'}
              </Text>
            </View>
          ) : (
            <Pressable
              onPress={onPickFromDevice}
              style={({ pressed }) => [
                styles.pickerCard,
                {
                  backgroundColor: pressed ? colors.surfaceTinted : colors.bg,
                  borderColor: pressed ? colors.accent : colors.border,
                },
              ]}
            >
              <View style={[styles.pickerIcon, { backgroundColor: colors.accentSoft }]}>
                <Feather name="folder" size={22} color={colors.accent} />
              </View>
              <View style={styles.pickerTextWrap}>
                <Text style={[styles.pickerTitle, { color: colors.text }]}>
                  From this device
                </Text>
                <Text style={[styles.pickerDesc, { color: colors.textMuted }]}>
                  Browse Files, Downloads, or iCloud Drive
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.textSubtle} />
            </Pressable>
          )}

          <View style={styles.formatsRow}>
            <Text style={[styles.formatsLabel, { color: colors.textSubtle }]}>
              SUPPORTED
            </Text>
            <View style={styles.chipWrap}>
              {FORMAT_CHIPS.map((fmt) => (
                <View
                  key={fmt}
                  style={[styles.chip, { backgroundColor: colors.surfaceMuted }]}
                >
                  <Text style={[styles.chipText, { color: colors.textMuted }]}>
                    {fmt}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(18, 12, 9, 0.45)',
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 18,
  },
  title: {
    fontFamily: DISPLAY_FONT,
    fontSize: 24,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
  },
  pickerIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerTextWrap: {
    flex: 1,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  pickerDesc: {
    fontSize: 12,
    marginTop: 3,
  },
  busyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 26,
    borderRadius: 18,
    borderWidth: 1,
  },
  busyText: {
    fontSize: 14,
    fontWeight: '600',
  },
  formatsRow: {
    marginTop: 18,
    gap: 8,
  },
  formatsLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});