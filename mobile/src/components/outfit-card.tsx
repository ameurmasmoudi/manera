import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import {
  Check, ImagesSquare, Lightning, Scales, ThumbsDown, ThumbsUp, TShirt, WashingMachine, Warning,
} from "phosphor-react-native";
import { api, imageSource, localToday } from "../lib/api";
import { celebrate } from "../lib/events";
import { FEEDBACK_CHIPS, type FeedbackChip, type OutfitFeedback, type OutfitView, type Rating } from "../lib/types";
import { Button, Chip, Field, GhostButton, T } from "./ui";
import { color, font, radius } from "../theme";

/** How an outfit reads at a glance: pieces first, then why it works, then your reaction. */
export function OutfitCard({ outfit, replaced, feedback, wornOn, label }: {
  outfit: OutfitView;
  /** Dimmed when a follow-up edit replaced it; it can't be rated then. */
  replaced?: boolean;
  /** Overrides outfit.feedback, e.g. when the stylist recorded a reaction from the chat. */
  feedback?: OutfitFeedback | null;
  /** Dates it was logged as worn (History). */
  wornOn?: string[];
  /** "Option 1 of 3" on the stylist's carousel. */
  label?: string;
}) {
  return (
    <View style={[st.card, replaced && { opacity: 0.45 }]}>
      <View style={st.top}>
        {label ? <Text style={st.optionLabel}>{label}</Text> : <View />}
        <View style={{ flexDirection: "row", gap: 6 }}>
          {outfit.stretch && (
            <View style={[st.badge, { backgroundColor: color.accent }]}>
              <Lightning size={12} weight="fill" color={color.onAccent} /><Text style={[st.badgeText, { color: color.onAccent }]}>Stretch</Text>
            </View>
          )}
          {outfit.inspired_by && (
            <View style={[st.badge, st.badgeLine]}>
              <ImagesSquare size={12} color={color.muted} /><Text style={st.badgeText}>Inspo</Text>
            </View>
          )}
        </View>
      </View>
      <View style={st.pieces}>
        {outfit.items.slice(0, 5).map((item) => (
          <Image key={item.id} source={imageSource(item.image)} style={st.piece} contentFit="contain" accessibilityLabel={item.name} transition={200} />
        ))}
      </View>
      <View style={st.body}>
        <Text style={st.title}>{outfit.title}</Text>
        <Text style={st.names}>{outfit.items.map((i) => i.name).join(", ")}</Text>
        <T style={{ fontSize: 14.5, lineHeight: 21 }}>{outfit.reasoning}</T>
        <View style={st.wrap}>
          <Chip small label={outfit.method.color} />
          <Chip small label={outfit.method.silhouette} />
          {replaced && <Text style={st.muted}>Replaced below</Text>}
        </View>
        {outfit.missing && (
          <View style={st.missing}>
            <Warning size={16} color={color.warn} />
            <Text style={st.missingText}>Missing: {outfit.missing}.{outfit.workaround ? ` ${outfit.workaround}` : ""}</Text>
          </View>
        )}
      </View>
      {!replaced && (
        <FeedbackBar outfitId={outfit.outfit_id} feedback={feedback === undefined ? outfit.feedback : feedback} wornOn={wornOn ?? []} />
      )}
    </View>
  );
}

export function OutfitSkeleton({ label }: { label?: string }) {
  return (
    <View style={[st.card, { padding: 16, gap: 14 }]} accessibilityLabel="Building an outfit">
      {label && <Text style={st.optionLabel}>{label}</Text>}
      <View style={{ flexDirection: "row", gap: 10 }}>
        {[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1, aspectRatio: 0.75, borderRadius: 12, backgroundColor: color.bgDeep, opacity: 0.6 }} />)}
      </View>
      <View style={{ height: 16, width: 160, borderRadius: 8, backgroundColor: color.line }} />
      <View style={{ height: 12, width: 220, borderRadius: 6, backgroundColor: color.line }} />
    </View>
  );
}

const RATING_BUTTONS: { rating: Rating; label: string; Icon: typeof ThumbsUp }[] = [
  { rating: "good", label: "Good", Icon: ThumbsUp },
  { rating: "bad", label: "Bad", Icon: ThumbsDown },
  { rating: "nuance", label: "Nuance", Icon: Scales },
];

type LaundryPiece = { id: string; name: string; suggested: boolean };
type WearState =
  | { step: "logging" }
  | { step: "ask"; wearId: string; pieces: LaundryPiece[]; picked: string[] }
  | { step: "done"; wearId: string; moved: number };

const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" });

/** Rating (good / bad / nuance + chips + note) and "Wearing this". Every tap saves: no submit button. */
function FeedbackBar({ outfitId, feedback, wornOn }: { outfitId: string; feedback: OutfitFeedback | null; wornOn: string[] }) {
  // Follow the prop when it changes (the stylist recorded a reaction), otherwise keep local edits.
  const [synced, setSynced] = useState(feedback);
  const [current, setCurrent] = useState(feedback);
  if (feedback !== synced) {
    setSynced(feedback);
    setCurrent(feedback);
  }
  const [note, setNote] = useState(feedback?.note ?? "");
  const [wear, setWear] = useState<WearState | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(next: { rating: Rating; chips: FeedbackChip[]; note: string } | null) {
    const before = current;
    setCurrent(next && { ...next, at: new Date().toISOString() });
    setError(null);
    try {
      await api(`/api/outfits/${outfitId}`, { method: "PATCH", json: next ?? { rating: null } });
      if (next?.rating === "good" && before?.rating !== "good") celebrate();
    } catch (e) {
      setCurrent(before);
      setError(e instanceof Error ? e.message : "Saving the rating failed.");
    }
  }

  function rate(rating: Rating) {
    // Tapping the active rating clears it. Switching to "good" drops the complaint chips.
    if (current?.rating === rating) return save(null);
    save({ rating, chips: rating === "good" ? [] : (current?.chips ?? []), note });
  }

  function toggleChip(chip: FeedbackChip) {
    if (!current) return;
    const chips = current.chips.includes(chip) ? current.chips.filter((c) => c !== chip) : [...current.chips, chip];
    save({ rating: current.rating, chips, note });
  }

  function saveNote() {
    if (current && note.trim() !== current.note) save({ rating: current.rating, chips: current.chips, note: note.trim() });
  }

  async function logWear() {
    setWear({ step: "logging" });
    setError(null);
    try {
      const data = await api<{ wear: { id: string }; laundry: LaundryPiece[] }>("/api/wears", {
        method: "POST", json: { outfitId, wornOn: localToday() },
      });
      celebrate();
      setWear(data.laundry.length
        ? { step: "ask", wearId: data.wear.id, pieces: data.laundry, picked: data.laundry.filter((p) => p.suggested).map((p) => p.id) }
        : { step: "done", wearId: data.wear.id, moved: 0 });
    } catch (e) {
      setWear(null);
      setError(e instanceof Error ? e.message : "Logging failed.");
    }
  }

  async function undoWear(wearId: string) {
    try {
      await api(`/api/wears/${wearId}`, { method: "DELETE" });
      setWear(null);
    } catch {
      setError("Couldn't undo. Try again.");
    }
  }

  async function moveToLaundry(state: Extract<WearState, { step: "ask" }>) {
    if (state.picked.length === 0) return setWear({ step: "done", wearId: state.wearId, moved: 0 });
    try {
      const { changed } = await api<{ changed: number }>("/api/items/laundry", { method: "POST", json: { ids: state.picked } });
      setWear({ step: "done", wearId: state.wearId, moved: changed });
    } catch {
      setError("Couldn't update the laundry. Try again.");
    }
  }

  const wornToday = wornOn.includes(localToday());

  return (
    <View style={st.bar}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {RATING_BUTTONS.map(({ rating, label, Icon }) => {
          const on = current?.rating === rating;
          return (
            <Chip key={rating} on={on} onPress={() => rate(rating)} label={on ? label : ""} small
              style={{ paddingVertical: 7, paddingHorizontal: on ? 12 : 10 }}
              icon={<Icon size={16} weight={on ? "fill" : "regular"} color={on ? color.bg : color.muted} />} />
          );
        })}
        <View style={{ flex: 1 }} />
        {!wear && (
          <GhostButton small tone="accent" onPress={logWear} label={wornToday ? "Wearing it again" : "Wearing this"}
            icon={<TShirt size={15} color={color.accent} />} style={{ paddingVertical: 6 }} />
        )}
      </View>

      {current && current.rating !== "good" && (
        <View style={st.wrap}>
          {FEEDBACK_CHIPS.map((chip) => <Chip key={chip} small label={chip} on={current.chips.includes(chip)} onPress={() => toggleChip(chip)} />)}
        </View>
      )}

      {current && (
        <Field value={note} onChangeText={setNote} onBlur={saveNote} onSubmitEditing={saveNote} maxLength={500} returnKeyType="done"
          placeholder={current.rating === "good" ? "What did you like? (optional)" : "Anything else? (optional)"}
          style={{ paddingVertical: 8, fontSize: 14 }} />
      )}

      {wear?.step === "logging" && <Text style={st.muted}>Logging…</Text>}

      {wear?.step === "ask" && (
        <View style={st.ask}>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <WashingMachine size={16} color={color.muted} />
            <T style={{ fontSize: 14, flex: 1 }}>Logged for today. Put these in the laundry after?</T>
          </View>
          <View style={st.wrap}>
            {wear.pieces.map((p) => {
              const on = wear.picked.includes(p.id);
              return <Chip key={p.id} small label={p.name} on={on} textStyle={{ textTransform: "capitalize" }}
                onPress={() => setWear({ ...wear, picked: on ? wear.picked.filter((id) => id !== p.id) : [...wear.picked, p.id] })} />;
            })}
          </View>
          <View style={[st.wrap, { gap: 6 }]}>
            <Button small label={`Move ${wear.picked.length || ""} to laundry`} onPress={() => moveToLaundry(wear)} disabled={wear.picked.length === 0} />
            <GhostButton small label="Not now" onPress={() => setWear({ step: "done", wearId: wear.wearId, moved: 0 })} />
            <GhostButton small label="Undo" onPress={() => undoWear(wear.wearId)} />
          </View>
        </View>
      )}

      {wear?.step === "done" && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Check size={14} color={color.muted} />
          <Text style={st.muted}>
            Logged for today{wear.moved ? `, ${wear.moved} ${wear.moved === 1 ? "piece" : "pieces"} in the laundry` : ""}.{" "}
            <Text style={{ textDecorationLine: "underline" }} onPress={() => undoWear(wear.wearId)}>Undo</Text>
          </Text>
        </View>
      )}

      {!wear && wornOn.length > 0 && (
        <Text style={[st.muted, { fontSize: 12 }]}>
          Worn {wornOn.slice(0, 3).map(shortDate).join(", ")}{wornOn.length > 3 ? ` +${wornOn.length - 3}` : ""}
        </Text>
      )}

      {error && <Text style={{ color: color.danger, fontFamily: font.body, fontSize: 14 }}>{error}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.card + 4, borderWidth: 1, borderColor: color.line, overflow: "hidden" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 14 },
  optionLabel: { color: color.muted, fontFamily: font.medium, fontSize: 13 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeLine: { borderWidth: 1, borderColor: color.line, backgroundColor: color.bgDeep },
  badgeText: { color: color.muted, fontFamily: font.semi, fontSize: 11.5 },
  pieces: { flexDirection: "row", gap: 4, paddingHorizontal: 12, paddingVertical: 10 },
  piece: { flex: 1, aspectRatio: 0.75, maxHeight: 110 },
  body: { paddingHorizontal: 16, paddingBottom: 14, gap: 8 },
  title: { color: color.ink, fontFamily: font.display, fontSize: 20, letterSpacing: -0.3 },
  names: { color: color.muted, fontFamily: font.body, fontSize: 13.5, textTransform: "capitalize" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  muted: { color: color.muted, fontFamily: font.body, fontSize: 13.5 },
  missing: { flexDirection: "row", gap: 8, borderRadius: 12, backgroundColor: color.warnSoft, padding: 10 },
  missingText: { flex: 1, color: color.warn, fontFamily: font.body, fontSize: 13.5, lineHeight: 19 },
  bar: { borderTopWidth: 1, borderTopColor: color.line, padding: 12, gap: 10 },
  ask: { gap: 10, borderRadius: 12, backgroundColor: color.bgDeep, padding: 12 },
});
