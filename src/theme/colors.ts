import { Platform } from 'react-native';
import { ThemeMode } from '../types';

export interface ThemeColors {
  bg: string;
  surface: string;
  surfaceMuted: string;
  surfaceTinted: string;
  border: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  accent: string;
  accentPressed: string;
  accentSoft: string;
  accentText: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
}

export const DISPLAY_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'serif',
});

export const PALETTES: Record<ThemeMode, ThemeColors> = {
  light: {
    bg: '#FAF5EE',
    surface: '#FFFFFF',
    surfaceMuted: '#F3ECE1',
    surfaceTinted: '#F6E6DD',
    border: '#E5DBD0',
    text: '#231B16',
    textMuted: '#6E5F54',
    textSubtle: '#9A8A7D',
    accent: '#B85A3A',
    accentPressed: '#9E482B',
    accentSoft: '#F5E2D8',
    accentText: '#FFFFFF',
    success: '#2F7A52',
    successSoft: '#E6F2EB',
    danger: '#B93C32',
    dangerSoft: '#FBE8E6',
    warning: '#B8731A',
    warningSoft: '#FDF2E0',
  },
  dark: {
    bg: '#171412',
    surface: '#211D1A',
    surfaceMuted: '#2A2521',
    surfaceTinted: '#34231C',
    border: '#38302B',
    text: '#F5EFE8',
    textMuted: '#B8AA9E',
    textSubtle: '#8A7C71',
    accent: '#DC8361',
    accentPressed: '#C46E4E',
    accentSoft: '#3B261E',
    accentText: '#1A120E',
    success: '#5CB887',
    successSoft: '#1B2E24',
    danger: '#E06C62',
    dangerSoft: '#361E1C',
    warning: '#E5A94C',
    warningSoft: '#332716',
  },
};