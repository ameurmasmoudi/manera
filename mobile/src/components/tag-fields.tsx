import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { CaretDown, Check } from "phosphor-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CATEGORIES, CUTS, FIT_ON_ME, MATERIALS, PATTERNS, SEASONS, TEXTURES, type Fit, type TaggedItem } from "../lib/types";
import { Chip, Field, Label, T } from "./ui";
import { color, font, radius } from "../theme";

const pretty = (v: string) => v.replace(/_/g, " ");

/** A dropdown: tap opens a bottom sheet with the options. */
export function Select<V extends string>({ label, value, options, warn, onChange }: {
  label: string; value: V; options: readonly V[]; warn?: boolean; onChange: (v: V) => void;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  return (
    <View style={st.field}>
      <Label warn={warn}>{label}{warn ? " (check)" : ""}</Label>
      <Pressable onPress={() => setOpen(true)} style={[st.select, warn && { borderColor: color.warn }]}>
        <Text style={st.selectText}>{pretty(value)}</Text>
        <CaretDown size={14} color={color.muted} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
        <Pressable style={st.scrim} onPress={() => setOpen(false)} />
        <View style={[st.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={st.handle} />
          <Text style={st.sheetTitle}>{label}</Text>
          <ScrollView style={{ maxHeight: 420 }}>
            {options.map((o) => (
              <Pressable key={o} onPress={() => { onChange(o); setOpen(false); }} style={({ pressed }) => [st.option, pressed && { backgroundColor: color.surface }]}>
                <Text style={[st.optionText, o === value && { color: color.accent }]}>{pretty(o)}</Text>
                {o === value && <Check size={18} color={color.accent} weight="bold" />}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

export function TextField({ label, value, warn, onChange }: { label: string; value: string; warn?: boolean; onChange: (v: string) => void }) {
  return (
    <View style={st.field}>
      <Label warn={warn}>{label}{warn ? " (check)" : ""}</Label>
      <Field value={value} onChangeText={onChange} style={warn && { borderColor: color.warn }} />
    </View>
  );
}

export function Scale({ label, value, warn, hint, onChange }: {
  label: string; value: number; warn?: boolean; hint: [string, string]; onChange: (v: number) => void;
}) {
  return (
    <View style={st.field}>
      <Label warn={warn}>{label}{warn ? " (check)" : ""}</Label>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => onChange(n)} style={[st.step, n === value && st.stepOn]}>
            <Text style={[st.stepText, n === value && { color: color.bg }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={st.hint}>{hint[0]}</Text><Text style={st.hint}>{hint[1]}</Text>
      </View>
    </View>
  );
}

export function SeasonPicker({ value, onChange }: { value: (typeof SEASONS)[number][]; onChange: (v: (typeof SEASONS)[number][]) => void }) {
  return (
    <View style={st.field}>
      <Label>Seasons</Label>
      <View style={st.wrap}>
        {SEASONS.map((s) => {
          const on = value.includes(s);
          return <Chip key={s} label={s} on={on} textStyle={{ textTransform: "capitalize" }}
            onPress={() => onChange(on ? value.filter((x) => x !== s) : [...value, s])} />;
        })}
      </View>
      {value.length === 0 && <Text style={[st.hint, { color: color.warn }]}>Pick at least one season.</Text>}
    </View>
  );
}

/** The one tap that matters most: the photo shows the cut, only you know the fit. */
export function FitPicker({ value, guess, onChange }: { value: Fit; guess?: string; onChange: (v: Fit) => void }) {
  return (
    <View style={st.field}>
      <T style={{ fontFamily: font.semi }}>How does it fit <T style={{ fontFamily: font.semi, fontStyle: "italic" }}>you</T>?</T>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {FIT_ON_ME.map((f) => (
          <Pressable key={f} onPress={() => onChange(f)} style={[st.fit, f === value && st.fitOn]}>
            <Text style={[st.fitText, f === value && { color: color.onAccent }]}>{f}</Text>
          </Pressable>
        ))}
      </View>
      {guess && <Text style={st.hint}>Pre-filled with Gemini&apos;s guess ({guess}). Tap to correct.</Text>}
    </View>
  );
}

/** Every editable tag, shared by Add item (review) and Item detail. `unsure` = Gemini's uncertain fields. */
export function TagFields({ tags, onChange, unsure = [] }: { tags: TaggedItem; onChange: (t: TaggedItem) => void; unsure?: string[] }) {
  const set = <K extends keyof TaggedItem>(key: K, v: TaggedItem[K]) => onChange({ ...tags, [key]: v });
  const u = (f: string) => unsure.includes(f);
  const details = Object.entries(tags.attributes);
  return (
    <View style={{ gap: 18 }}>
      <View style={st.row}>
        <View style={{ flex: 1 }}><Select label="Category" value={tags.category} options={CATEGORIES} warn={u("category")} onChange={(v) => set("category", v)} /></View>
        <View style={{ flex: 1 }}><TextField label="Type" value={tags.subcategory} warn={u("subcategory")} onChange={(v) => set("subcategory", v)} /></View>
      </View>
      <View style={st.row}>
        <View style={{ flex: 1 }}><Select label="Cut" value={tags.cut} options={CUTS} warn={u("cut")} onChange={(v) => set("cut", v)} /></View>
        <View style={{ flex: 1 }}><Select label="Material" value={tags.material} options={MATERIALS} warn={u("material")} onChange={(v) => set("material", v)} /></View>
      </View>
      <View style={st.row}>
        <View style={{ flex: 1 }}><Select label="Pattern" value={tags.pattern} options={PATTERNS} warn={u("pattern")} onChange={(v) => set("pattern", v)} /></View>
        <View style={{ flex: 1 }}><Select label="Texture" value={tags.texture} options={TEXTURES} warn={u("texture")} onChange={(v) => set("texture", v)} /></View>
      </View>
      <Scale label="Formality" value={tags.formality} hint={["gym", "black tie"]} warn={u("formality")} onChange={(v) => set("formality", v)} />
      <Scale label="Warmth" value={tags.warmth} hint={["summer", "deep winter"]} warn={u("warmth")} onChange={(v) => set("warmth", v)} />
      <SeasonPicker value={tags.seasons} onChange={(v) => set("seasons", v)} />
      {details.length > 0 && (
        <View style={st.field}>
          <Label>Details</Label>
          <T>{details.map(([k, v]) => `${pretty(k)}: ${v}`).join(", ")}</T>
        </View>
      )}
      <View style={st.field}>
        <Label>Description</Label>
        <Field value={tags.description} onChangeText={(v) => set("description", v)} multiline />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  field: { gap: 8 },
  row: { flexDirection: "row", gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  select: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: radius.field,
    borderWidth: 1, borderColor: color.line, backgroundColor: color.bgDeep, paddingHorizontal: 14, paddingVertical: 12,
  },
  selectText: { color: color.ink, fontFamily: font.body, fontSize: 15, textTransform: "capitalize" },
  scrim: { flex: 1, backgroundColor: "rgba(15,36,27,0.62)" },
  sheet: { backgroundColor: color.bgDeep, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 10 },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "rgba(245,236,220,0.3)", marginBottom: 12 },
  sheetTitle: { color: color.ink, fontFamily: font.display, fontSize: 20, marginBottom: 8 },
  option: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14, paddingHorizontal: 8, borderRadius: 12 },
  optionText: { color: color.ink, fontFamily: font.body, fontSize: 16, textTransform: "capitalize" },
  step: { flex: 1, height: 38, borderRadius: 999, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  stepOn: { backgroundColor: color.ink, borderColor: color.ink },
  stepText: { color: color.muted, fontFamily: font.medium, fontSize: 14 },
  hint: { color: color.muted, fontFamily: font.body, fontSize: 12 },
  fit: { flex: 1, borderRadius: 999, borderWidth: 1, borderColor: color.line, paddingVertical: 10, alignItems: "center" },
  fitOn: { backgroundColor: color.accent, borderColor: color.accent },
  fitText: { color: color.ink, fontFamily: font.medium, fontSize: 14, textTransform: "capitalize" },
});
