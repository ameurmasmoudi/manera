import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CaretRight, MapPin, Sparkle, X } from "phosphor-react-native";
import { api } from "../../lib/api";
import { useApi } from "../../lib/use-api";
import { COLD_OFFSETS, type Profile, type TasteVersion } from "../../lib/types";
import { BoutonRoamer } from "../../components/bouton-roamer";
import { Button, Chip, Field, H1, IconButton, Label, Notice, Spinner, T } from "../../components/ui";
import { color, font, radius } from "../../theme";

type Place = { label: string; lat: number; lon: number };
const ROAM = [{ x: 0.85, y: 0.05 }, { x: 0.88, y: 0.42 }, { x: 0.12, y: 0.62 }, { x: 0.6, y: 0.9 }];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const profile = useApi<{ profile: Profile }>("/api/profile");
  const taste = useApi<{ versions: TasteVersion[]; pending: number }>("/api/taste");
  return (
    <KeyboardAvoidingView style={{ flex: 1, paddingTop: insets.top }} behavior="padding">
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
        <H1>Profile</H1>
        <TasteCard current={taste.data?.versions[0] ?? null} pending={taste.data?.pending ?? 0} loading={!taste.data} />
        {profile.error && <Notice>{profile.error}</Notice>}
        {!profile.data && !profile.error && <Spinner />}
        {profile.data && <ProfileForm initial={profile.data.profile} />}
      </ScrollView>
      <BoutonRoamer stops={ROAM} size={72} />
    </KeyboardAvoidingView>
  );
}

function TasteCard({ current, pending, loading }: { current: TasteVersion | null; pending: number; loading: boolean }) {
  return (
    <Pressable onPress={() => router.push("/taste")} style={({ pressed }) => [st.taste, pressed && { opacity: 0.85 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Sparkle size={18} color={color.accent} weight="fill" />
        <Text style={st.tasteTitle}>Your taste</Text>
        <View style={{ flex: 1 }} />
        {pending > 0 && <Text style={st.newBadge}>{pending} new</Text>}
        <CaretRight size={16} color={color.muted} weight="bold" />
      </View>
      <T style={{ fontSize: 14.5, lineHeight: 21 }} numberOfLines={3}>
        {loading ? "…" : current?.core || "Not written yet. The stylist writes it from your ratings, wears and inspo, or you can write it yourself."}
      </T>
    </Pressable>
  );
}

function ProfileForm({ initial }: { initial: Profile }) {
  const [styleLine, setStyleLine] = useState(initial.styleLine);
  const [bodyNotes, setBodyNotes] = useState(initial.bodyNotes);
  const [location, setLocation] = useState<Place | null>(initial.location);
  const [coldOffset, setColdOffset] = useState(initial.coldOffset ?? 0);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setState("idle"); };

  // Search cities as you type (debounced).
  useEffect(() => {
    if (query.trim().length < 2) return;
    const t = setTimeout(async () => {
      const res = await api<{ results: Place[] }>(`/api/geocode?q=${encodeURIComponent(query)}`).catch(() => ({ results: [] }));
      setPlaces(res.results);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  async function save() {
    setState("saving");
    try {
      await api("/api/profile", { method: "PATCH", json: { styleLine, bodyNotes, location, coldOffset } });
      setState("saved");
    } catch {
      setState("error");
    }
  }

  return (
    <View style={{ gap: 22 }}>
      <View style={st.field}>
        <Label>Your style in one line</Label>
        <Field value={styleLine} onChangeText={edit(setStyleLine)} maxLength={300} placeholder="e.g. relaxed and clean, earth tones, nothing flashy" />
        <Text style={st.hint}>A starting point. Your picks, ratings and inspo refine it over time.</Text>
      </View>
      <View style={st.field}>
        <Label>Body and fit notes</Label>
        <Field value={bodyNotes} onChangeText={edit(setBodyNotes)} maxLength={600} multiline placeholder="e.g. 1.80 m, broad shoulders, prefer roomy trousers" />
        <Text style={st.hint}>Optional. Helps with proportions and how cuts sit on you.</Text>
      </View>
      <View style={st.field}>
        <Label>How do you feel the cold?</Label>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {COLD_OFFSETS.map((o) => <Chip key={o.value} label={o.label} on={coldOffset === o.value} onPress={() => edit(setColdOffset)(o.value)} />)}
        </View>
        <Text style={st.hint}>
          {coldOffset === 0
            ? "The stylist dresses you for the forecast."
            : `The stylist dresses you as if it were ${Math.abs(coldOffset)}°C ${coldOffset > 0 ? "warmer" : "colder"} than the forecast${coldOffset > 0 ? ", but still brings a jacket when it's actually cool" : ""}.`}
        </Text>
      </View>
      <View style={st.field}>
        <Label>City for weather</Label>
        {location ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Chip on label={location.label} icon={<MapPin size={14} color={color.bg} />} style={{ flexShrink: 1 }} />
            <IconButton label="Remove city" icon={<X size={14} color={color.ink} />} onPress={() => edit(setLocation)(null)} />
          </View>
        ) : (
          <View>
            <Field value={query} onChangeText={setQuery} placeholder="Search a city" />
            {places.length > 0 && query.trim().length >= 2 && (
              <View style={st.places}>
                {places.map((p) => (
                  <Pressable key={`${p.lat},${p.lon}`} style={({ pressed }) => [st.place, pressed && { backgroundColor: color.bg }]}
                    onPress={() => { edit(setLocation)(p); setQuery(""); setPlaces([]); }}>
                    <Text style={st.placeText}>{p.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}
        <Text style={st.hint}>Only the city&apos;s coordinates are used, to get today&apos;s weather from Open-Meteo.</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Button label={state === "saving" ? "Saving" : "Save"} busy={state === "saving"} onPress={save} />
        {state === "saved" && <T style={{ color: color.accent }}>Saved</T>}
        {state === "error" && <T style={{ color: color.danger }}>Saving failed. Try again.</T>}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  page: { padding: 16, paddingBottom: 60, gap: 22 },
  field: { gap: 8 },
  hint: { color: color.muted, fontFamily: font.body, fontSize: 12.5, lineHeight: 18 },
  taste: { gap: 10, borderRadius: radius.card, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, padding: 16 },
  tasteTitle: { color: color.ink, fontFamily: font.display, fontSize: 18 },
  newBadge: { color: color.onAccent, backgroundColor: color.accent, fontFamily: font.semi, fontSize: 12, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  places: { marginTop: 6, borderRadius: radius.field, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, overflow: "hidden" },
  place: { paddingHorizontal: 14, paddingVertical: 12 },
  placeText: { color: color.ink, fontFamily: font.body, fontSize: 14.5 },
});
