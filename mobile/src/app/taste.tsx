import { useState } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ArrowCounterClockwise, PencilSimple, Sparkle } from "phosphor-react-native";
import { api } from "../lib/api";
import { useApi } from "../lib/use-api";
import type { Taste, TasteVersion } from "../lib/types";
import { BackBar, Button, Card, Field, GhostButton, Label, Notice, Spinner, T } from "../components/ui";
import { color, font } from "../theme";

type TasteData = { versions: TasteVersion[]; pending: number; updateAt: number };

const PARTS: { key: keyof Taste; label: string; hint: string; max: number }[] = [
  { key: "core", label: "Core taste", hint: "What stays true about your style", max: 700 },
  { key: "mood", label: "Current mood", hint: "What you lean toward lately", max: 500 },
  { key: "avoid", label: "Avoid", hint: "What keeps not working", max: 500 },
];
const SOURCE: Record<TasteVersion["source"], string> = { ai: "by the stylist", user: "by you", restore: "restored" };
const date = (iso: string) => new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" });

/** The taste profile: the stylist writes it from your signals, you can edit or roll it back. */
export default function TasteScreen() {
  const { data, error, reload } = useApi<TasteData>("/api/taste");
  const [editing, setEditing] = useState<Taste | null>(null);
  const [busy, setBusy] = useState<"update" | "save" | "restore" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const current = data?.versions[0];

  async function call(kind: NonNullable<typeof busy>, path: string, init: { method: string; json?: unknown }) {
    setBusy(kind);
    setMessage(null);
    try {
      const body = await api<{ updated?: boolean; reason?: string }>(path, init);
      if (body.updated === false && body.reason) setMessage(body.reason);
      await reload();
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  const updateButton = (label: string) => (
    <GhostButton label={busy === "update" ? "Writing…" : label} busy={busy === "update"} disabled={busy !== null || !data?.pending}
      icon={<Sparkle size={16} color={color.ink} />} onPress={() => call("update", "/api/taste/update", { method: "POST" })} />
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <BackBar title="Your taste" />
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
        <T muted>The stylist writes this from your ratings, wears and saved inspo, and reads it before every outfit. Edit anything: your words win.</T>
        {error && <Notice>{error}</Notice>}
        {!data && !error && <Spinner />}

        {data && !current && !editing && (
          <Card style={{ padding: 16, gap: 12, borderStyle: "dashed", backgroundColor: "transparent" }}>
            <T>Not written yet. It starts after {data.updateAt} signals (ratings, wears or saved inspo). You have {data.pending}.</T>
            <View style={st.row}>
              {data.pending > 0 && updateButton("Write it now")}
              <GhostButton label="Write it myself" icon={<PencilSimple size={16} color={color.ink} />} onPress={() => setEditing({ core: "", mood: "", avoid: "" })} />
            </View>
          </Card>
        )}

        {data && current && !editing && (
          <Card style={{ padding: 16, gap: 16 }}>
            {PARTS.map(({ key, label }) => (
              <View key={key} style={{ gap: 4 }}>
                <Label>{label}</Label>
                <T style={!current[key] && { color: color.muted }}>{current[key] || "Nothing yet."}</T>
              </View>
            ))}
            <Text style={st.meta}>
              {date(current.createdAt)}, {SOURCE[current.source]}{current.summary && current.source === "ai" ? `: ${current.summary}` : ""}
            </Text>
            <View style={st.row}>
              <GhostButton label="Edit" icon={<PencilSimple size={16} color={color.ink} />} onPress={() => setEditing({ core: current.core, mood: current.mood, avoid: current.avoid })} />
              {updateButton(data.pending ? `Update now (${data.pending} new)` : "Up to date")}
            </View>
            {data.pending > 0 && data.pending < data.updateAt && <Text style={st.meta}>Updates on its own after {data.updateAt} new signals.</Text>}
          </Card>
        )}

        {editing && (
          <Card style={{ padding: 16, gap: 16 }}>
            {PARTS.map(({ key, label, hint, max }) => (
              <View key={key} style={{ gap: 6 }}>
                <Label>{label}</Label>
                <Field value={editing[key]} maxLength={max} multiline placeholder={hint} onChangeText={(v) => setEditing({ ...editing, [key]: v })} />
              </View>
            ))}
            <View style={st.row}>
              <Button label={busy === "save" ? "Saving" : "Save"} busy={busy === "save"}
                onPress={async () => { if (await call("save", "/api/taste", { method: "PUT", json: editing })) setEditing(null); }} />
              <GhostButton label="Cancel" onPress={() => setEditing(null)} />
            </View>
          </Card>
        )}

        {message && <T muted>{message}</T>}

        {data && data.versions.length > 1 && (
          <View style={{ gap: 4 }}>
            <Label>Earlier versions</Label>
            {data.versions.slice(1).map((v) => (
              <View key={v.id} style={st.version}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T style={{ fontSize: 14 }}>{date(v.createdAt)}, {SOURCE[v.source]}</T>
                  {v.summary ? <Text style={st.meta}>{v.summary}</Text> : null}
                  <Text style={st.meta} numberOfLines={2}>{v.core}</Text>
                </View>
                <GhostButton small label="Restore" disabled={busy !== null} icon={<ArrowCounterClockwise size={14} color={color.ink} />}
                  onPress={() => call("restore", "/api/taste/restore", { method: "POST", json: { id: v.id } })} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  page: { padding: 16, paddingBottom: 40, gap: 18 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  meta: { color: color.muted, fontFamily: font.body, fontSize: 12.5, lineHeight: 18 },
  version: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.line },
});
