import { BrewForm } from '@/components/brew-form';
import { ScreenScroll } from '@/components/form';
import { ThemedText } from '@/components/themed-text';

export default function HomeScreen() {
  return (
    <ScreenScroll>
      <ThemedText type="title">新增沖煮紀錄</ThemedText>
      <BrewForm />
    </ScreenScroll>
  );
}
