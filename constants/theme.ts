/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

// 暖色手沖咖啡館風：淺色＝奶油＋焦糖，深色＝深烘焙。
const light = {
  text: '#3B2A20',
  background: '#F6EFE6',
  card: '#FFFBF5',
  input: '#F6EFE6',
  muted: '#8A7667',
  border: '#E6D9C8',
  primary: '#9A5A32',
  primarySoft: '#F0DFCB',
  onPrimary: '#FFFFFF',
  danger: '#B3412F',
  tint: '#9A5A32',
  icon: '#8A7667',
  tabIconDefault: '#8A7667',
  tabIconSelected: '#9A5A32',
};

const dark: typeof light = {
  text: '#F3E8DB',
  background: '#1C1511',
  card: '#2A201A',
  input: '#1C1511',
  muted: '#A99888',
  border: '#43362C',
  primary: '#D58F5C',
  primarySoft: '#3A2B20',
  onPrimary: '#1C1511',
  danger: '#E0705C',
  tint: '#D58F5C',
  icon: '#A99888',
  tabIconDefault: '#A99888',
  tabIconSelected: '#D58F5C',
};

export const Colors = { light, dark };

export const Radius = { sm: 10, md: 14, lg: 16 } as const;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
