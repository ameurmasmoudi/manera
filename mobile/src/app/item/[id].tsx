import { useState } from "react";
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Trash } from "phosphor-react-native";
import { api, imagePath, imageSource } from "../../lib/api";
import { useApi } from "../../lib/use-api";
import { ITEM_STATUSES, itemName, type ApiItem, type Fit, type ItemStatus, type TaggedItem } from "../../lib/types";
import { FitPicker, TagFields } from "../../components/tag-fields";
import { BackBar, Button, Chip, Field, IconButton, Label, Notice, Spinner, T } from "../../components/ui";
import { color, font, radius } from "../../theme";

const STATUS_HELP: Record<ItemStatus, string> = {
  available: "In the closet, ready to wear.",
  laundry: "In the wash. The stylist skips it until you tap Laundry done.",
  lent: "Someone borrowed it.",
  repair: "Needs fixing.",
  stored: "Packed away for another season.",
  retired: "Gone for good. Kept for history only.",
};

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useApi<{ item: ApiItem }>(`/api/items/${id}`);
  if (error) return <View style={{ flex: 1 }}><BackBar title="Item" /><View style={{ padding: 16 }}><Notice>{error}</Notice></View></View>;
  if (!data) return <View style={{ flex: 1 }}><BackBar title="Item" /><Spinner /></View>;
  return <Editor item={data.item} />;
}

function Editor({ item }: { item: ApiItem }) {
  const insets = useSafeAreaInsets();
  const [tags, setTags] = useState<TaggedItem>(item.tags);
  const [fitOnMe, setFitOnMe] = useState<Fit>(item.fitOnMe);
  const [status, setStatus] = useState<ItemStatus>(item.status);
  const [nickname, setNickname] = useState(item.nickname ?? "");
  const [base, setBase] = useState({ tags: item.tags, fitOnMe: item.fitOnMe, status: item.status, nickname: item.nickname ?? "" });
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = tags !== base.tags || fitOnMe !== base.fitOnMe || status !== base.status || nickname.trim() !== base.nickname.trim();

  async function save() {
    setState("saving");
    try {
      await api(`/api/items/${item.id}`, {
        method: "PATCH",
        // Only send tags when they changed: editing tags recomputes the embedding.
        json: {
          status, fitOnMe,
          ...(tags !== base.tags ? { tags } : {}),
          ...(nickname.trim() !== base.nickname.trim() ? { nickname: nickname.trim() } : {}),
        },
      });
      setBase({ tags, fitOnMe, status, nickname });
      setState("saved");
    } catch {
      setState("error");
    }
  }

  function remove() {
    Alert.alert(`Delete the ${itemName(tags)}?`, "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive",
        onPress: async () => {
          try { await api(`/api/items/${item.id}`, { method: "DELETE" }); router.back(); }
          catch (e) { Alert.alert("Couldn't delete", e instanceof Error ? e.message : "Try again."); }
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <BackBar title={nickname.trim() || itemName(tags)} capitalize
        right={<IconButton label="Delete item" onPress={remove} icon={<Trash size={19} color={color.danger} />} />} />
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
        <View style={st.photo}>
          <Image source={imageSource(imagePath(item.imageId))} style={StyleSheet.absoluteFill} contentFit="contain" />
          <View style={st.colors}>
            {tags.colors.map((c) => <View key={c.hex + c.role} style={[st.swatch, { backgroundColor: c.hex }]} />)}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <Label>Status</Label>
          <View style={st.wrap}>
            {ITEM_STATUSES.map((s) => <Chip key={s} label={s} on={s === status} onPress={() => setStatus(s)} textStyle={{ textTransform: "capitalize" }} />)}
          </View>
          <Text style={st.hint}>{STATUS_HELP[status]}</Text>
        </View>

        <View style={{ gap: 8 }}>
          <Label>Nickname (optional)</Label>
          <Field value={nickname} onChangeText={setNickname} maxLength={60} placeholder="e.g. wedding blazer, the one from my sister" />
          <Text style={st.hint}>Only if you call it something. The stylist understands it when you use it.</Text>
        </View>

        <FitPicker value={fitOnMe} onChange={setFitOnMe} />
        <TagFields tags={tags} onChange={setTags} />
      </ScrollView>

      <View style={[st.saveBar, { paddingBottom: insets.bottom + 12 }]}>
        {state === "saved" && !dirty && <T style={{ color: color.accent, flex: 1 }}>Saved</T>}
        {state === "error" && <T style={{ color: color.danger, flex: 1 }}>Saving failed. Try again.</T>}
        {state !== "error" && !(state === "saved" && !dirty) && <View style={{ flex: 1 }}><T muted>{dirty ? "Unsaved changes" : "No changes"}</T></View>}
        <Button label={state === "saving" ? "Saving" : "Save changes"} onPress={save} busy={state === "saving"}
          disabled={!dirty || tags.seasons.length === 0} />
      </View>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  page: { padding: 16, paddingBottom: 40, gap: 22 },
  photo: { height: 300, borderRadius: radius.card, backgroundColor: "rgba(47,107,82,0.6)", overflow: "hidden", padding: 20 },
  colors: { position: "absolute", left: 12, bottom: 12, flexDirection: "row", gap: 6 },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: color.line },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  hint: { color: color.muted, fontFamily: font.body, fontSize: 12.5 },
  saveBar: {
    flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 12,
    backgroundColor: color.bgDeep, borderTopWidth: 1, borderTopColor: color.line,
  },
});
