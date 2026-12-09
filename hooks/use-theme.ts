import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

// 取得目前（淺／深）模式的整組顏色。
export function useTheme() {
  return Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
