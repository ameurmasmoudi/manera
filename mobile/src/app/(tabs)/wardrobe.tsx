import { useMemo, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Camera, CaretRight, Images, MagicWand, MagnifyingGlass, Plus, WashingMachine, X } from "phosphor-react-native";
import { api, imagePath, imageSource } from "../../lib/api";
import { useApi } from "../../lib/use-api";
import { itemName, type ApiItem } from "../../lib/types";
import { BoutonRoamer } from "../../components/bouton-roamer";
import { Bouton } from "../../components/bouton";
import { Button, Chip, Field, H1, IconButton, Notice, Spinner, T } from "../../components/ui";
import { color, font, radius } from "../../theme";

const CATEGORY_ORDER = ["top", "bottom", "outerwear", "full_body", "shoes", "accessory"];
const ROAM = [{ x: 0.84, y: 0.16 }, { x: 0.12, y: 0.5 }, { x: 0.86, y: 0.72 }, { x: 0.5, y: 0.05 }];

export default function WardrobeScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { data, error, loading, reload } = useApi<{ items: ApiItem[] }>("/api/items");
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const items = useMemo(() => data?.items ?? [], [data]);

  const categories = useMemo(() => CATEGORY_ORDER.filter((c) => items.some((i) => i.tags.category === c)), [items]);
  const wearable = items.filter((i) => i.status === "available" && i.tags.category !== "shoes").length;
  const inLaundry = items.filter((i) => i.status === "laundry").length;
  const q = search?.trim().toLowerCase() ?? "";
  const shown = items.filter((i) =>
    (!category || i.tags.category === category) &&
    (!q || `${itemName(i.tags)} ${i.nickname ?? ""} ${i.tags.description}`.toLowerCase().includes(q)));
  // Floored: three tiles that add up to exactly the row width can wrap on rounding.
  const tile = Math.floor((width - 32 - 2 * 10) / 3);

  async function laundryDone() {
    setBusy(true);
    try { await api("/api/items/laundry-done", { method: "POST" }); await reload(); } finally { setBusy(false); }
  }

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor={color.accent} colors={[color.accent]} progressBackgroundColor={color.surface} />}>
        <View style={st.head}>
          <View style={{ flex: 1, gap: 2 }}>
            <H1>Wardrobe</H1>
            {data && <T muted>{items.length} pieces · {wearable} you can wear today</T>}
          </View>
          {items.length > 0 && (
            <IconButton label="Search" onPress={() => setSearch(search === null ? "" : null)}
              icon={search === null ? <MagnifyingGlass size={20} color={color.ink} /> : <X size={20} color={color.ink} />} />
          )}
        </View>
        {search !== null && <Field value={search} onChangeText={setSearch} placeholder="Search your clothes" autoFocus returnKeyType="search" />}

        {error && <Notice>{error}</Notice>}
        {!data && !error && <Spinner />}

        {data && items.length === 0 && (
          <View style={st.empty}>
            <Bouton state="laundry" size={180} />
            <Text style={st.emptyTitle}>Your wardrobe is empty.</Text>
            <T muted style={{ textAlign: "center" }}>
              Ten items is enough for the stylist to start: a few tops, two bottoms, your shoes, one jacket. Each photo takes about a minute.
            </T>
            <Button label="Add your first item" onPress={() => setMenu(true)} />
          </View>
        )}

        {items.length > 0 && (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -16 }}
             >
              <View style={{ width: 8 }} />
              <Chip label="All" on={category === null} onPress={() => setCategory(null)} />
              {categories.map((c) => (
                <Chip key={c} label={c.replace("_", " ")} on={category === c} onPress={() => setCategory(c)} textStyle={{ textTransform: "capitalize" }} />
              ))}
              <View style={{ width: 8 }} />
            </ScrollView>

            {inLaundry > 0 && (
              <View style={st.laundry}>
                <WashingMachine size={20} color={color.muted} />
                <T style={{ flex: 1, fontSize: 14 }}>{inLaundry} {inLaundry === 1 ? "piece" : "pieces"} in the laundry</T>
                <Button small label="Laundry done" busy={busy} onPress={laundryDone} />
              </View>
            )}

            <View style={st.grid}>
              {shown.map((item) => (
                <Pressable key={item.id} style={{ width: tile, gap: 6 }} onPress={() => router.push(`/item/${item.id}`)}>
                  <View style={[st.tile, { height: tile * 1.25 }]}>
                    <Image source={imageSource(imagePath(item.imageId))} style={[StyleSheet.absoluteFill, { margin: 10 }, item.status !== "available" && { opacity: 0.4 }]}
                      contentFit="contain" transition={150} />
                    {item.status !== "available" && <Text style={st.badge}>{item.status}</Text>}
                  </View>
                  <Text style={st.name} numberOfLines={1}>{item.nickname || itemName(item.tags)}</Text>
                </Pressable>
              ))}
            </View>
            {shown.length === 0 && <T muted style={{ textAlign: "center" }}>Nothing matches.</T>}
          </>
        )}
        <View style={{ height: 70 }} />
      </ScrollView>

      {/* One bouton at a time: the add menu has its own. */}
      {items.length > 0 && !menu && <BoutonRoamer stops={ROAM} size={76} />}

      {items.length > 0 && (
        <Button label="Add item" icon={<Plus size={18} color={color.onAccent} weight="bold" />} onPress={() => setMenu(true)} style={st.fab} />
      )}
      <AddMenu open={menu} onClose={() => setMenu(false)} />
    </View>
  );
}

/** The short menu before adding: camera or gallery, and whether to remove the background. */
function AddMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [removeBg, setRemoveBg] = useState(true);
  const go = (source: "camera" | "gallery") => {
    onClose();
    router.push({ pathname: "/add", params: { source, removeBg: removeBg ? "1" : "0" } });
  };
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={st.scrim} onPress={onClose} />
      <View style={[st.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <View style={st.sheetBouton}><Bouton size={74} /></View>
        <View style={st.handle} />
        <Text style={st.sheetTitle}>Add an item</Text>
        <Pressable onPress={() => go("camera")} style={({ pressed }) => [st.option, st.optionMain, pressed && { opacity: 0.85 }]}>
          <View style={[st.optionIcon, { backgroundColor: "rgba(20,22,21,0.12)" }]}><Camera size={22} color={color.onAccent} weight="bold" /></View>
          <View style={{ flex: 1 }}>
            <Text style={[st.optionTitle, { color: color.onAccent }]}>Take photo</Text>
            <Text style={[st.optionSub, { color: color.onAccent, opacity: 0.75 }]}>One item, laid flat or on a hanger</Text>
          </View>
          <CaretRight size={16} color={color.onAccent} weight="bold" />
        </Pressable>
        <Pressable onPress={() => go("gallery")} style={({ pressed }) => [st.option, pressed && { backgroundColor: color.bg }]}>
          <View style={st.optionIcon}><Images size={22} color={color.accent} /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.optionTitle}>Choose from gallery</Text>
            <Text style={st.optionSub}>A photo you already took</Text>
          </View>
          <CaretRight size={16} color={color.muted} weight="bold" />
        </Pressable>
        <View style={st.toggle}>
          <MagicWand size={20} color={color.muted} />
          <View style={{ flex: 1 }}>
            <Text style={[st.optionTitle, { fontSize: 14 }]}>Remove the background</Text>
            <Text style={[st.optionSub, { fontSize: 12 }]}>Runs on your phone</Text>
          </View>
          <Switch value={removeBg} onValueChange={setRemoveBg} trackColor={{ true: color.accent, false: color.line }} thumbColor={removeBg ? color.onAccent : color.ink} />
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  page: { padding: 16, gap: 16 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  laundry: {
    flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.card, borderWidth: 1, borderColor: color.line,
    backgroundColor: color.bgDeep, paddingVertical: 8, paddingLeft: 14, paddingRight: 8,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, rowGap: 14 },
  tile: { borderRadius: radius.card, backgroundColor: "rgba(47,107,82,0.6)", overflow: "hidden" },
  badge: {
    position: "absolute", left: 6, top: 6, backgroundColor: "rgba(20,22,21,0.85)", color: color.paper, fontFamily: font.medium,
    fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden", textTransform: "capitalize",
  },
  name: { color: color.ink, fontFamily: font.medium, fontSize: 13, textTransform: "capitalize" },
  empty: { alignItems: "center", gap: 12, paddingVertical: 24 },
  emptyTitle: { color: color.ink, fontFamily: font.display, fontSize: 22 },
  fab: { position: "absolute", right: 16, bottom: 16, paddingHorizontal: 20, paddingVertical: 14 },
  scrim: { flex: 1, backgroundColor: "rgba(15,36,27,0.62)" },
  sheet: { backgroundColor: color.bgDeep, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  sheetBouton: { position: "absolute", right: 24, top: -50 },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "rgba(245,236,220,0.3)", marginBottom: 6 },
  sheetTitle: { color: color.ink, fontFamily: font.display, fontSize: 22, marginBottom: 4 },
  option: {
    flexDirection: "row", alignItems: "center", gap: 14, borderRadius: radius.card, borderWidth: 1, borderColor: color.line,
    backgroundColor: color.surface, padding: 14,
  },
  optionMain: { backgroundColor: color.accent, borderColor: color.accent },
  optionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: color.bgDeep },
  optionTitle: { color: color.ink, fontFamily: font.semi, fontSize: 15.5 },
  optionSub: { color: color.muted, fontFamily: font.body, fontSize: 13 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 4, paddingTop: 6 },
});
