import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useApi } from "../../lib/use-api";
import type { History } from "../../lib/types";
import { OutfitCard } from "../../components/outfit-card";
import { BoutonRoamer } from "../../components/bouton-roamer";
import { Bouton } from "../../components/bouton";
import { Button, H1, Notice, Spinner, T } from "../../components/ui";
import { color, font } from "../../theme";

const ROAM = [{ x: 0.82, y: 0.06 }, { x: 0.12, y: 0.4 }, { x: 0.88, y: 0.62 }, { x: 0.5, y: 0.08 }];
const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const { data, error, loading, reload } = useApi<History>("/api/history");
  const empty = data && data.days.length === 0;

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={st.page}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor={color.accent} colors={[color.accent]} progressBackgroundColor={color.surface} />}>
        <View style={{ gap: 4 }}>
          <H1>History</H1>
          <T muted>Rate the outfits you tried. Every rating teaches the stylist your taste.</T>
        </View>
        {error && <Notice>{error}</Notice>}
        {!data && !error && <Spinner />}
        {empty && (
          <View style={st.empty}>
            <Bouton size={170} />
            <Text style={st.emptyTitle}>No outfits yet.</Text>
            <T muted style={{ textAlign: "center" }}>Everything the stylist suggests lands here, so you can rate it after you wear it.</T>
            <Button label="Ask the stylist" onPress={() => router.navigate("/")} />
          </View>
        )}
        {data && !empty && (
          <>
            <View style={st.stats}>
              {data.stats.unrated > 0 && <Pill strong>{data.stats.unrated} to rate</Pill>}
              <Pill>{data.stats.used} of {data.stats.wearable} pieces used</Pill>
              <Pill>{data.stats.fromInspo} of {data.stats.last} from your inspo</Pill>
            </View>
            {data.days.map(({ day, outfits }) => (
              <View key={day} style={{ gap: 12 }}>
                <Text style={st.day}>{dayLabel(outfits[0].created_at)}</Text>
                {outfits.map((o) => <OutfitCard key={o.outfit_id} outfit={o} wornOn={o.worn_on} />)}
              </View>
            ))}
          </>
        )}
      </ScrollView>
      {!empty && <BoutonRoamer stops={ROAM} size={80} />}
    </View>
  );
}

function Pill({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <View style={[st.pill, strong && { backgroundColor: color.accent, borderColor: color.accent }]}>
      <Text style={[st.pillText, strong && { color: color.onAccent, fontFamily: font.semi }]}>{children}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  page: { padding: 16, paddingBottom: 40, gap: 20 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { borderRadius: 999, borderWidth: 1, borderColor: color.line, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: color.bgDeep },
  pillText: { color: color.muted, fontFamily: font.medium, fontSize: 13 },
  day: { color: color.muted, fontFamily: font.semi, fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase" },
  empty: { alignItems: "center", gap: 12, paddingVertical: 24 },
  emptyTitle: { color: color.ink, fontFamily: font.display, fontSize: 22 },
});
