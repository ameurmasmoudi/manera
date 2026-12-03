import { useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ImageSquare, X } from "phosphor-react-native";
import { api, filePart, imagePath, imageSource } from "../../lib/api";
import { shrinkImage } from "../../lib/image";
import { useApi } from "../../lib/use-api";
import type { ApiReference } from "../../lib/types";
import { BoutonRoamer } from "../../components/bouton-roamer";
import { Bouton } from "../../components/bouton";
import { Chip, H1, Notice, Spinner, T } from "../../components/ui";
import { color, font, radius } from "../../theme";

const FORMALITY = ["", "lounge", "casual", "smart casual", "business", "formal"];
const ROAM = [{ x: 0.85, y: 0.06 }, { x: 0.12, y: 0.45 }, { x: 0.86, y: 0.7 }, { x: 0.5, y: 0.28 }];

type State = { name: "idle" } | { name: "working"; done: number; total: number } | { name: "result"; message: string; tone: "ok" | "warn" };

export default function InspoScreen() {
  const insets = useSafeAreaInsets();
  const { data, error, loading, reload } = useApi<{ references: ApiReference[] }>("/api/references");
  const [state, setState] = useState<State>({ name: "idle" });
  const refs = data?.references ?? [];

  /** Screenshots go straight to the vision model: no background removal, people and context matter here. */
  async function add() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, quality: 0.9 });
    if (result.canceled || result.assets.length === 0) return;
    let saved = 0, duplicates = 0;
    const problems: string[] = [];
    for (let i = 0; i < result.assets.length; i++) {
      setState({ name: "working", done: i, total: result.assets.length });
      try {
        // Screenshots are tall: a bigger long side than clothing photos.
        const small = await shrinkImage(result.assets[i].uri, 1600, 85);
        const body = new FormData();
        body.append("image", filePart(small, "image/jpeg", "screenshot.jpg"));
        const data = await api<{ references: unknown[]; duplicates: string[] }>("/api/references", { method: "POST", body });
        saved += data.references.length;
        duplicates += data.duplicates.length;
      } catch (e) {
        problems.push(e instanceof Error ? e.message : String(e));
      }
    }
    const parts = [
      saved && `Saved ${saved} ${saved === 1 ? "outfit" : "outfits"}.`,
      duplicates && `Skipped ${duplicates} you already had.`,
      problems.length && problems[0] + (problems.length > 1 ? ` (+${problems.length - 1} more)` : ""),
    ].filter(Boolean);
    setState({ name: "result", message: parts.join(" ") || "Nothing saved.", tone: problems.length ? "warn" : "ok" });
    reload();
  }

  function remove(id: string) {
    Alert.alert("Delete this inspo?", "The stylist stops using it.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { await api(`/api/references/${id}`, { method: "DELETE" }).catch(() => {}); reload(); } },
    ]);
  }

  // Two columns, each card to the shorter one: a simple masonry.
  const cols: ApiReference[][] = [[], []];
  refs.forEach((r, i) => cols[i % 2].push(r));
  const working = state.name === "working";

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={st.page}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor={color.accent} colors={[color.accent]} progressBackgroundColor={color.surface} />}>
        <View style={{ gap: 4 }}>
          <H1>Inspo</H1>
          <T muted>Screenshots of outfits you like, from any app. They show the stylist what you want to look like, not just what you own.</T>
        </View>
        <Pressable onPress={add} disabled={working} style={({ pressed }) => [st.drop, (pressed || working) && { borderColor: color.accent }, working && { opacity: 0.7 }]}>
          <ImageSquare size={28} color={color.accent} />
          <View style={{ flex: 1 }}>
            <Text style={st.dropTitle}>{working ? `Reading screenshot ${state.done + 1} of ${state.total}` : "Add screenshots"}</Text>
            <Text style={st.dropSub}>One or several at once. Interface clutter is ignored.</Text>
          </View>
        </Pressable>
        {state.name === "result" && <Notice tone={state.tone}>{state.message}</Notice>}
        {error && <Notice>{error}</Notice>}
        {!data && !error && <Spinner />}
        {data && refs.length === 0 && (
          <View style={{ alignItems: "center", gap: 10, paddingTop: 10 }}>
            <Bouton size={160} />
            <T muted style={{ textAlign: "center" }}>No inspo yet. Five or six screenshots already give the stylist a good read on your taste.</T>
          </View>
        )}
        <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
          {cols.map((col, c) => (
            <View key={c} style={{ flex: 1, gap: 12 }}>
              {col.map((r) => {
                const multiple = refs.filter((x) => x.screenshotId === r.screenshotId).length > 1;
                return (
                  <View key={r.id} style={st.card}>
                    <View>
                      <Image source={imageSource(imagePath(r.imageId))} style={{ width: "100%", aspectRatio: 0.8 }} contentFit="cover" transition={150} />
                      <Pressable onPress={() => remove(r.id)} style={st.del} accessibilityLabel="Delete this reference" hitSlop={6}>
                        <X size={13} color={color.ink} weight="bold" />
                      </Pressable>
                    </View>
                    <View style={{ padding: 10, gap: 8 }}>
                      {multiple && <Text style={[st.who]}>{r.who}</Text>}
                      <Text style={st.annotation}>{r.annotation}</Text>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                        {r.vibe.slice(0, 3).map((v) => <Chip key={v} small label={v} />)}
                        <Chip small label={FORMALITY[r.formality]} />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      {refs.length > 0 && <BoutonRoamer stops={ROAM} size={76} />}
    </View>
  );
}

const st = StyleSheet.create({
  page: { padding: 16, paddingBottom: 40, gap: 16 },
  drop: {
    flexDirection: "row", alignItems: "center", gap: 14, borderRadius: radius.card, borderWidth: 2, borderStyle: "dashed",
    borderColor: color.line, backgroundColor: color.surface, padding: 18,
  },
  dropTitle: { color: color.ink, fontFamily: font.semi, fontSize: 15.5 },
  dropSub: { color: color.muted, fontFamily: font.body, fontSize: 13 },
  card: { backgroundColor: color.surface, borderRadius: radius.card, borderWidth: 1, borderColor: color.line, overflow: "hidden" },
  del: { position: "absolute", right: 8, top: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(31,74,56,0.85)", alignItems: "center", justifyContent: "center" },
  who: { color: color.muted, fontFamily: font.medium, fontSize: 12, textTransform: "capitalize" },
  annotation: { color: color.ink, fontFamily: font.body, fontSize: 13.5, lineHeight: 19 },
});
