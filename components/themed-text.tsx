import { StyleSheet, Text, type TextProps } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';

export type ThemedTextProps = TextProps & {
  lightColor?: string;
  darkColor?: string;
  // title：頁面大標；subtitle：卡片／區塊標題；caption：次要小字（灰褐色）；label：區塊小標（焦糖色）
  type?: 'default' | 'title' | 'defaultSemiBold' | 'subtitle' | 'link' | 'caption' | 'label';
};

export function ThemedText({
  style,
  lightColor,
  darkColor,
  type = 'default',
  ...rest
}: ThemedTextProps) {
  const text = useThemeColor({ light: lightColor, dark: darkColor }, 'text');
  const muted = useThemeColor({ light: lightColor, dark: darkColor }, 'muted');
  const primary = useThemeColor({ light: lightColor, dark: darkColor }, 'primary');
  const color = type === 'caption' ? muted : type === 'label' || type === 'link' ? primary : text;

  return (
    <Text
      style={[
        { color },
        type === 'default' ? styles.default : undefined,
        type === 'title' ? styles.title : undefined,
        type === 'defaultSemiBold' ? styles.defaultSemiBold : undefined,
        type === 'subtitle' ? styles.subtitle : undefined,
        type === 'link' ? styles.link : undefined,
        type === 'caption' ? styles.caption : undefined,
        type === 'label' ? styles.label : undefined,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  default: { fontSize: 15, lineHeight: 22 },
  defaultSemiBold: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  title: { fontSize: 28, fontWeight: '700', lineHeight: 36 },
  subtitle: { fontSize: 18, fontWeight: '600', lineHeight: 26 },
  link: { fontSize: 15, lineHeight: 22 },
  caption: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.3 },
});
