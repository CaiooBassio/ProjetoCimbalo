import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { Feather } from '@expo/vector-icons';

export const color = {
  green: '#153D30', deep: '#102F25', muted: '#52685D', paper: '#F7F8F4',
  white: '#FFFFFF', gold: '#C6A465', goldInk: '#79551C', line: '#DDE5DC',
  sage: '#E9F0E9', error: '#9A292F',
};
export type IconName = keyof typeof Feather.glyphMap;
export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });

export function Icon({ name, size = 20, tint = color.green }: { name: IconName; size?: number; tint?: string }) {
  return <Feather name={name} size={size} color={tint} />;
}

export function Button({ label, onPress, icon, secondary, disabled }: {
  label: string; onPress: () => void; icon?: IconName; secondary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, secondary && styles.secondary, (pressed || disabled) && styles.dim]}>
    {icon && <Icon name={icon} size={17} tint={secondary ? color.green : color.white} />}
    <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
  </Pressable>;
}

export function IconButton({ name, label, onPress }: { name: IconName; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.iconButton, pressed && styles.dim]}>
    <Icon name={name} />
  </Pressable>;
}

export function Field({ label, multiline, ...props }: TextInputProps & { label: string }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={color.muted} multiline={multiline}
      {...props} style={[styles.input, multiline && styles.multiline, props.style]} />
  </View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.title}>{children}</Text>;
}

export function Message({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <Text accessibilityLiveRegion="polite" style={[styles.message, error && styles.error]}>{children}</Text>;
}

export function Loading() {
  return <View style={styles.loading}><ActivityIndicator color={color.green} size="large" /></View>;
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.paper },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 22, paddingBottom: 32, gap: 17 },
  narrow: { maxWidth: 500 },
  title: { fontFamily: serif, color: color.deep, fontSize: 35, lineHeight: 41 },
  message: { color: color.muted, fontSize: 15, lineHeight: 22 },
  error: { color: color.error },
  label: { fontSize: 14, fontWeight: '700', color: color.deep },
  section: { fontSize: 20, fontWeight: '700', color: color.deep },
  button: { minHeight: 48, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 8,
    borderRadius: 12, paddingHorizontal: 15, paddingVertical: 10, backgroundColor: color.green },
  secondary: { backgroundColor: color.sage, borderWidth: 1, borderColor: color.line },
  buttonText: { color: color.white, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  secondaryText: { color: color.green },
  iconButton: { minWidth: 45, minHeight: 45, borderRadius: 12, backgroundColor: color.sage,
    alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.7 },
  field: { gap: 7 },
  input: { backgroundColor: color.white, borderColor: color.line, borderWidth: 1, borderRadius: 12,
    paddingHorizontal: 13, minHeight: 49, paddingVertical: 12, fontSize: 16, color: color.deep },
  multiline: { minHeight: 112, textAlignVertical: 'top' },
  card: { padding: 16, backgroundColor: color.white, borderColor: color.line, borderWidth: 1,
    borderRadius: 17, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { justifyContent: 'space-between' },
  fill: { flex: 1 },
  loading: { flex: 1, justifyContent: 'center', minHeight: 130 },
});
