import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, CircleDashed } from "phosphor-react-native";
import { api, filePart } from "../lib/api";
import { cutOut, modelReady, onWhite, shrinkImage } from "../lib/image";
import type { Fit, TaggedItem } from "../lib/types";
import { Bouton } from "../components/bouton";
import { FitPicker, TagFields } from "../components/tag-fields";
import { BackBar, Button, Field, GhostButton, Label, Notice, T } from "../components/ui";
import { color, font, radius } from "../theme";

type StepKey = "shrink" | "cutout" | "tag";
type Step =
  | { name: "pick" }
  | { name: "working"; at: StepKey; progress?: number }
  | { name: "review"; tags: TaggedItem; fitOnMe: Fit; nickname: string }
  | { name: "error"; message: string };

const LABELS: Record<StepKey, string> = {
  shrink: "Getting the photo ready",
  cutout: "Removing the background",
  tag: "Gemini is reading the tags",
};

export default function AddItemScreen() {
  const { source, removeBg } = useLocalSearchParams<{ source?: "camera" | "gallery"; removeBg?: string }>();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>({ name: "pick" });
  const [photo, setPhoto] = useState<{ uri: string; type: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const cutBg = removeBg !== "0";
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  async function handle(uri: string) {
    try {
      setStep({ name: "working", at: "shrink" });
      const small = await shrinkImage(uri);
      let display = { uri: small, type: "image/jpeg" };
      let forModel = small;
      if (cutBg) {
        setPhoto(display);
        setStep({ name: "working", at: "cutout", progress: modelReady() ? undefined : 0 });
        const cut = await cutOut(small, (p) => alive.current && setStep({ name: "working", at: "cutout", progress: p }));
        display = { uri: cut, type: "image/png" };
        forModel = await onWhite(cut);
      }
      if (!alive.current) return;
      setPhoto(display);
      setStep({ name: "working", at: "tag" });
      const body = new FormData();
      body.append("image", filePart(forModel, "image/jpeg", "item.jpg"));
      const { tags } = await api<{ tags: TaggedItem }>("/api/tag", { method: "POST", body });
      if (alive.current) setStep({ name: "review", tags, fitOnMe: tags.fit_on_me_guess, nickname: "" });
    } catch (e) {
      if (alive.current) setStep({ name: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  // Straight into the camera or the gallery, as picked in the Wardrobe's menu.
  useEffect(() => {
    (async () => {
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.9, exif: false };
      let result: ImagePicker.ImagePickerResult;
      if (source === "gallery") {
        result = await ImagePicker.launchImageLibraryAsync(options);
      } else {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return setStep({ name: "error", message: "Manera needs the camera to photograph your clothes. Allow it in your phone's settings, or choose from the gallery." });
        result = await ImagePicker.launchCameraAsync(options);
      }
      if (result.canceled || !result.assets[0]) return router.back();
      handle(result.assets[0].uri);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(s: Extract<Step, { name: "review" }>) {
    if (!photo) return;
    setSaving(true);
    try {
      const body = new FormData();
      body.append("image", filePart(photo.uri, photo.type, photo.type === "image/png" ? "item.png" : "item.jpg"));
      body.append("tags", JSON.stringify(s.tags));
      body.append("fitOnMe", s.fitOnMe);
      body.append("nickname", s.nickname.trim());
      await api("/api/items", { method: "POST", body });
      router.back();
    } catch (e) {
      setSaving(false);
      setStep({ name: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  const title = step.name === "review" ? [step.tags.colors[0]?.name, step.tags.subcategory].filter(Boolean).join(" ") : "Add an item";

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <BackBar title={title} capitalize={step.name === "review"} />

      {step.name === "working" && <Working step={step} photo={photo?.uri ?? null} cutBg={cutBg} />}

      {step.name === "error" && (
        <View style={{ padding: 16, gap: 14 }}>
          <Notice>{step.message}</Notice>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label="Try another photo" onPress={() => router.replace({ pathname: "/add", params: { source, removeBg } })} />
            <GhostButton label="Back" onPress={() => router.back()} />
          </View>
        </View>
      )}

      {step.name === "review" && (
        <>
          <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
            <View style={st.summary}>
              {photo && <Image source={{ uri: photo.uri }} style={st.thumb} contentFit="contain" />}
              <View style={{ flex: 1, gap: 8 }}>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {step.tags.colors.map((c) => <View key={c.hex + c.role} style={[st.swatch, { backgroundColor: c.hex }]} />)}
                </View>
                <T muted style={{ fontSize: 14, lineHeight: 20 }}>{step.tags.description}</T>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Label>Nickname (optional)</Label>
              <Field value={step.nickname} onChangeText={(v) => setStep({ ...step, nickname: v })} maxLength={60}
                placeholder="e.g. wedding blazer, the one from my sister" />
              <Text style={st.hint}>Only if you call it something. The stylist understands it when you use it.</Text>
            </View>

            <FitPicker value={step.fitOnMe} guess={step.tags.fit_on_me_guess} onChange={(f) => setStep({ ...step, fitOnMe: f })} />

            {step.tags.uncertain_fields.length > 0 && (
              <Notice>Gemini wasn&apos;t sure about: {step.tags.uncertain_fields.join(", ")}. Check those first.</Notice>
            )}

            <TagFields tags={step.tags} unsure={step.tags.uncertain_fields} onChange={(tags) => setStep({ ...step, tags })} />
          </ScrollView>
          <View style={[st.saveBar, { paddingBottom: insets.bottom + 12 }]}>
            <GhostButton label="Cancel" onPress={() => router.back()} disabled={saving} />
            <Button label={saving ? "Saving" : "Save to wardrobe"} busy={saving} onPress={() => save(step)}
              disabled={step.tags.seasons.length === 0} style={{ flex: 1 }} />
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

function Working({ step, photo, cutBg }: { step: Extract<Step, { name: "working" }>; photo: string | null; cutBg: boolean }) {
  const order: StepKey[] = cutBg ? ["shrink", "cutout", "tag"] : ["shrink", "tag"];
  const now = order.indexOf(step.at);
  const downloading = step.at === "cutout" && step.progress !== undefined && step.progress < 1;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, alignItems: "center", gap: 16 }}>
      <View style={st.preview}>
        {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="contain" transition={250} /> : <ActivityIndicator color={color.accent} />}
      </View>
      <Bouton state="think" size={130} />
      <Text style={st.workLine}>{downloading ? "Downloading the background remover (first time only, about 44 MB)" : LABELS[step.at]}</Text>
      {step.progress !== undefined && (
        <View style={st.track}><View style={[st.fill, { width: `${Math.round(step.progress * 100)}%` }]} /></View>
      )}
      <View style={{ alignSelf: "stretch", gap: 10, marginTop: 6 }}>
        {order.map((k, i) => (
          <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {i < now ? <Check size={16} color={color.accent} weight="bold" />
              : i === now ? <ActivityIndicator size={16} color={color.accent} />
                : <CircleDashed size={16} color={color.muted} />}
            <Text style={[st.stepText, i > now && { color: color.muted }]}>{LABELS[k]}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  page: { padding: 16, paddingBottom: 40, gap: 22 },
  summary: { flexDirection: "row", gap: 14 },
  thumb: { width: 120, height: 150, borderRadius: radius.card, backgroundColor: "rgba(47,107,82,0.6)" },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: color.line },
  hint: { color: color.muted, fontFamily: font.body, fontSize: 12.5 },
  preview: { width: "100%", height: 260, borderRadius: radius.card, backgroundColor: "rgba(47,107,82,0.6)", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  workLine: { color: color.ink, fontFamily: font.semi, fontSize: 15, textAlign: "center" },
  track: { width: 200, height: 4, borderRadius: 2, backgroundColor: color.line, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: color.accent },
  stepText: { color: color.ink, fontFamily: font.body, fontSize: 14.5 },
  saveBar: {
    flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 12,
    backgroundColor: color.bgDeep, borderTopWidth: 1, borderTopColor: color.line,
  },
});
