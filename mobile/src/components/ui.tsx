import { type ReactNode } from "react";
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View,
  type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";
import { router } from "expo-router";
import { ArrowLeft, Warning } from "phosphor-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, font, radius } from "../theme";

/** Body text in the app font. */
export function T({ style, muted, children, ...rest }: { style?: StyleProp<TextStyle>; muted?: boolean; children?: ReactNode; numberOfLines?: number }) {
  return <Text {...rest} style={[s.text, muted && { color: color.muted }, style]}>{children}</Text>;
}

export function H1({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.h1, style]}>{children}</Text>;
}

export function Label({ children, warn }: { children: ReactNode; warn?: boolean }) {
  return <Text style={[s.label, warn && { color: color.warn }]}>{children}</Text>;
}

type BtnProps = Omit<PressableProps, "style" | "children"> & {
  label: string; icon?: ReactNode; style?: StyleProp<ViewStyle>; busy?: boolean; small?: boolean;
};

/** The yellow pill, with the web's little "pressed down" shadow. */
export function Button({ label, icon, style, busy, small, disabled, ...rest }: BtnProps) {
  return (
    <Pressable {...rest} disabled={disabled || busy} style={({ pressed }) => [
      s.btn, small && s.btnSmall, (disabled || busy) && { opacity: 0.45 }, pressed && { transform: [{ translateY: 2 }, { scale: 0.98 }] }, style,
    ]}>
      {busy ? <ActivityIndicator size="small" color={color.onAccent} /> : icon}
      <Text style={[s.btnText, small && { fontSize: 13.5 }]}>{label}</Text>
    </Pressable>
  );
}

/** Outlined pill. `tone="accent"` for the yellow outline ("Wearing this"), "danger" for delete. */
export function GhostButton({ label, icon, style, busy, small, disabled, tone, ...rest }: BtnProps & { tone?: "accent" | "danger" }) {
  const c = tone === "accent" ? color.accent : tone === "danger" ? color.danger : color.ink;
  return (
    <Pressable {...rest} disabled={disabled || busy} style={({ pressed }) => [
      s.ghost, small && s.btnSmall, tone === "accent" && { borderColor: color.accent }, (disabled || busy) && { opacity: 0.45 },
      pressed && { backgroundColor: color.surface }, style,
    ]}>
      {busy ? <ActivityIndicator size="small" color={c} /> : icon}
      {label ? <Text style={[s.ghostText, { color: c }, small && { fontSize: 13.5 }]}>{label}</Text> : null}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, style }: { icon: ReactNode; onPress: () => void; label: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} hitSlop={8}
      style={({ pressed }) => [s.iconBtn, pressed && { backgroundColor: color.surface }, style]}>
      {icon}
    </Pressable>
  );
}

/** Pill chip; `on` = cream filled. */
export function Chip({ label, on, onPress, icon, small, style, textStyle }: {
  label: string; on?: boolean; onPress?: () => void; icon?: ReactNode; small?: boolean; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle>;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityState={{ selected: on }}
      style={[s.chip, small && s.chipSmall, on && s.chipOn, style]}>
      {icon}
      <Text style={[s.chipText, small && { fontSize: 12 }, on && { color: color.bg }, textStyle]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ style, ...rest }: TextInputProps) {
  return <TextInput placeholderTextColor={color.muted} selectionColor={color.accent} cursorColor={color.accent} {...rest} style={[s.field, rest.multiline && { minHeight: 84, textAlignVertical: "top" }, style]} />;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Notice({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "ok" }) {
  return (
    <View style={[s.notice, tone === "ok" && { backgroundColor: color.accentSoft }]}>
      {tone === "warn" && <Warning size={18} color={color.warn} />}
      <Text style={[s.noticeText, tone === "ok" && { color: color.accent }]}>{children}</Text>
    </View>
  );
}

export function Spinner() {
  return <ActivityIndicator color={color.accent} style={{ marginTop: 40 }} />;
}

/** Top of a pushed screen: back arrow, title, optional right action. */
export function BackBar({ title, right, capitalize }: { title: string; right?: ReactNode; capitalize?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.backBar, { paddingTop: insets.top + 6 }]}>
      <IconButton icon={<ArrowLeft size={20} color={color.ink} />} onPress={() => router.back()} label="Back" />
      <Text style={[s.backTitle, capitalize && { textTransform: "capitalize" }]} numberOfLines={1}>{title}</Text>
      <View style={{ minWidth: 40, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}

export const s = StyleSheet.create({
  text: { color: color.ink, fontFamily: font.body, fontSize: 15, lineHeight: 22 },
  h1: { color: color.ink, fontFamily: font.display, fontSize: 30, letterSpacing: -0.6 },
  label: { color: color.muted, fontFamily: font.semi, fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase" },
  btn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.pill,
    paddingHorizontal: 18, paddingVertical: 12, backgroundColor: color.accent,
    shadowColor: "#141615", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 0, elevation: 2,
  },
  btnSmall: { paddingHorizontal: 14, paddingVertical: 8 },
  btnText: { color: color.onAccent, fontFamily: font.semi, fontSize: 15 },
  ghost: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.pill,
    paddingHorizontal: 16, paddingVertical: 11, borderWidth: 1, borderColor: color.line,
  },
  ghostText: { fontFamily: font.semi, fontSize: 15 },
  iconBtn: {
    width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: color.line,
  },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: color.line,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  chipSmall: { paddingHorizontal: 10, paddingVertical: 4 },
  chipOn: { backgroundColor: color.ink, borderColor: color.ink },
  chipText: { color: color.muted, fontFamily: font.medium, fontSize: 14 },
  field: {
    color: color.ink, fontFamily: font.body, fontSize: 15, borderRadius: radius.field, borderWidth: 1, borderColor: color.line,
    backgroundColor: color.bgDeep, paddingHorizontal: 14, paddingVertical: 11,
  },
  card: { backgroundColor: color.surface, borderRadius: radius.card, borderWidth: 1, borderColor: color.line, overflow: "hidden" },
  notice: { flexDirection: "row", gap: 10, borderRadius: radius.card, backgroundColor: color.warnSoft, padding: 14 },
  noticeText: { flex: 1, color: color.warn, fontFamily: font.body, fontSize: 14, lineHeight: 20 },
  backBar: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  backTitle: { flex: 1, color: color.ink, fontFamily: font.display, fontSize: 22, letterSpacing: -0.4 },
});
