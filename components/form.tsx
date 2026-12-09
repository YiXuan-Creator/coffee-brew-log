import { useState, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
  useColorScheme,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';

// 表單用的顏色。深色／淺色模式在這裡統一處理，各畫面不用再各寫一次。
export function useFormColors() {
  const dark = useColorScheme() === 'dark';
  return {
    text: dark ? '#fff' : '#000',
    placeholder: dark ? '#999' : '#666',
    border: dark ? '#555' : '#ccc',
    sheetBg: dark ? '#1c1c1e' : '#ffffff',
    tint: '#0a7ea4',
    danger: '#c0392b',
  };
}

// 可捲動的整頁容器。
// 分頁（沒有標題列）要避開上方狀態列，用預設的 edges=['top']；
// 子頁面（有標題列）傳 edges={[]}。
export function ScreenScroll({
  children,
  edges = ['top'],
}: {
  children: ReactNode;
  edges?: Edge[];
}) {
  return (
    <SafeAreaView style={styles.flex} edges={edges}>
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Field({ label, style, ...props }: { label?: string } & TextInputProps) {
  const c = useFormColors();
  return (
    <View style={styles.fieldBox}>
      {label ? <ThemedText>{label}</ThemedText> : null}
      <TextInput
        placeholderTextColor={c.placeholder}
        {...props}
        style={[styles.input, { color: c.text, borderColor: c.border }, style]}
      />
    </View>
  );
}

// 下拉選單（自製版）。value 為 null 代表「沒選」。
// 不用系統內建的 Picker：它在深色模式下文字顏色我們控制不到，會變成黑字黑底看不到。
// 這裡自己畫「按鈕 + 彈出清單」，所有顏色都由 useFormColors 決定，深淺色一定看得到。
export function OptionPicker<T extends string | number>({
  label,
  value,
  onChange,
  options,
  noneLabel,
}: {
  label?: string;
  value: T | null;
  onChange: (v: T | null) => void;
  options: { label: string; value: T }[];
  noneLabel?: string; // 有給的話，清單最上面會多一個「不選」的選項
}) {
  const c = useFormColors();
  const [open, setOpen] = useState(false);

  const rows: { key: string; label: string; value: T | null }[] = options.map((o) => ({
    key: String(o.value),
    label: o.label,
    value: o.value,
  }));
  if (noneLabel !== undefined) rows.unshift({ key: '__none', label: noneLabel, value: null });

  const current = options.find((o) => o.value === value)?.label ?? noneLabel ?? '請選擇';

  return (
    <View style={styles.fieldBox}>
      {label ? <ThemedText>{label}</ThemedText> : null}
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.select, { borderColor: c.border }]}
      >
        <ThemedText style={styles.selectText} numberOfLines={1}>
          {current}
        </ThemedText>
        <ThemedText style={{ color: c.tint }}>▾</ThemedText>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.modalRoot}>
          {/* 點背景關閉 */}
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { backgroundColor: c.sheetBg, borderColor: c.border }]}>
            {label ? (
              <ThemedText type="defaultSemiBold" style={styles.sheetTitle}>
                {label}
              </ThemedText>
            ) : null}
            <ScrollView>
              {rows.map((r) => {
                const selected = r.value === value;
                return (
                  <Pressable
                    key={r.key}
                    onPress={() => {
                      onChange(r.value);
                      setOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.row,
                      { borderBottomColor: c.border },
                      pressed && { opacity: 0.6 },
                    ]}
                  >
                    <ThemedText
                      style={[styles.rowText, selected && { color: c.tint, fontWeight: '600' }]}
                    >
                      {r.label}
                    </ThemedText>
                    {selected ? <ThemedText style={{ color: c.tint }}>✓</ThemedText> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// 1～5 分的圓點評分。再點一次已選的分數就會取消（變回「沒評」）。
export function RatingInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const c = useFormColors();
  return (
    <View style={styles.ratingRow}>
      <ThemedText style={styles.ratingLabel}>{label}</ThemedText>
      <View style={styles.ratingDots}>
        {[1, 2, 3, 4, 5].map((n) => {
          const on = value !== null && n <= value;
          return (
            <Pressable
              key={n}
              hitSlop={4}
              onPress={() => onChange(value === n ? null : n)}
              style={[
                styles.dot,
                { borderColor: c.tint, backgroundColor: on ? c.tint : 'transparent' },
              ]}
            >
              <ThemedText style={{ color: on ? '#fff' : c.tint }}>{n}</ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ActionButton({
  title,
  onPress,
  variant = 'primary',
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'danger' | 'neutral';
  disabled?: boolean;
}) {
  const c = useFormColors();
  const filled = variant !== 'neutral';
  const color = variant === 'danger' ? c.danger : c.tint;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          borderColor: color,
          backgroundColor: filled ? color : 'transparent',
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <ThemedText type="defaultSemiBold" style={{ color: filled ? '#fff' : color }}>
        {title}
      </ThemedText>
    </Pressable>
  );
}

export function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.switchRow}>
      <ThemedText>{label}</ThemedText>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

// 兩～三個選項的切換列（例如「使用中／已封存」）
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const c = useFormColors();
  return (
    <View style={[styles.segmented, { borderColor: c.tint }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.segment, { backgroundColor: on ? c.tint : 'transparent' }]}
          >
            <ThemedText style={{ color: on ? '#fff' : c.tint }}>{o.label}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export const cardStyle = {
  padding: 12,
  borderRadius: 8,
  borderWidth: 1,
  borderColor: '#ccc',
  gap: 4,
} as const;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: 16, paddingBottom: 48, gap: 12 },
  fieldBox: { gap: 4 },
  input: { borderWidth: 1, borderRadius: 8, padding: 10 },
  select: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectText: { flex: 1 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    maxHeight: '65%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: 1,
    paddingBottom: 24,
  },
  sheetTitle: { padding: 16, paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ratingLabel: { width: 48 },
  ratingDots: { flexDirection: 'row', gap: 10, flex: 1 },
  dot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  segment: { flex: 1, paddingVertical: 8, alignItems: 'center' },
});
