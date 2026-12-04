import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
  type HostInstance, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance,
} from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOutUp, useAnimatedStyle, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowUp, Check, Plus, Stop, Warning } from "phosphor-react-native";
import { apiUrl, authHeaders } from "../../lib/api";
import { useApi } from "../../lib/use-api";
import type { ApiItem, OutfitFeedback, StylistUIMessage } from "../../lib/types";
import { useBouton, type Spot } from "../../components/bouton-roamer";
import type { BoutonState } from "../../components/bouton";
import { OutfitCard, OutfitSkeleton } from "../../components/outfit-card";
import { Button, Chip, GhostButton, T } from "../../components/ui";
import { color, font } from "../../theme";

const STARTERS = [
  "Dinner date tonight",
  "Something easy for the office",
  "Casual weekend, nothing boring",
  "Surprise me with a stretch option",
];
const TWEAKS = ["Warmer", "Dressier", "More casual", "Use my inspo"];
/** Where bouton hangs out in a conversation (fractions of the screen), away from the composer. */
const ROAM = [
  { x: 0.84, y: 0.1 }, { x: 0.14, y: 0.3 }, { x: 0.86, y: 0.5 }, { x: 0.13, y: 0.68 }, { x: 0.52, y: 0.14 },
];

type Part = StylistUIMessage["parts"][number];
type OutfitPart = Extract<Part, { type: "tool-propose_outfit" }>;

export default function StylistScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const items = useApi<{ items: ApiItem[] }>("/api/items");
  const availableCount = items.data?.items.filter((i) => i.status === "available").length ?? null;

  const [input, setInput] = useState("");
  const [leaving, setLeaving] = useState(false);
  const transport = useMemo(() => new DefaultChatTransport<StylistUIMessage>({ api: apiUrl("/api/stylist"), headers: authHeaders }), []);
  const { messages, setMessages, sendMessage, status, stop, error, regenerate } = useChat<StylistUIMessage>({ transport });
  const busy = status === "submitted" || status === "streaming" || leaving;
  const empty = messages.length === 0;
  const dock = useDockState(messages, busy);

  // Outfits replaced by an edit are dimmed; reactions the stylist recorded show on the card.
  const { replaced, agentFeedback } = useMemo(() => {
    const replaced = new Set<string>();
    const agentFeedback = new Map<string, OutfitFeedback>();
    for (const m of messages)
      for (const p of m.parts) {
        if (p.type === "tool-propose_outfit" && p.state === "output-available" && p.output.ok && p.output.replaces) replaced.add(p.output.replaces);
        if (p.type === "tool-record_feedback" && p.state === "output-available" && p.output.ok) agentFeedback.set(p.output.outfit_id, p.output.feedback);
      }
    return { replaced, agentFeedback };
  }, [messages]);

  // ---- where bouton is (window px): the greeting spot, the middle while working, perched on the new card, or free ----
  const stage = useRef<HostInstance>(null);
  const hero = useRef<HostInstance>(null);
  const [stageBox, setStageBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [heroAt, setHeroAt] = useState<Spot | null>(null);
  const [perch, setPerch] = useState<Spot | null>(null);
  const carousels = useRef(new Map<string, HostInstance | null>());

  const measureHero = () => {
    if (!stage.current || !hero.current) return;
    stage.current.measureInWindow((sx, sy, w, h) => {
      setStageBox({ x: sx, y: sy, w, h });
      hero.current?.measureInWindow((hx, hy, hw, hh) => setHeroAt({ x: hx + hw / 2, y: hy + hh / 2, size: 240 }));
    });
  };

  // Outfits just arrived: he flies over to perch on the newest card's corner while he presents it.
  const lastId = messages.at(-1)?.id;
  useEffect(() => {
    if (dock !== "present" || !lastId) return;
    const t = setTimeout(() => {
      const view = carousels.current.get(lastId);
      if (!view || !stage.current) return;
      stage.current.measureInWindow((sx, sy, w, h) => {
        view.measureInWindow((cx, cy, cw) => {
          const x = Math.min(w - 50, cx - sx + Math.min(cw, width - 40) - 46);
          const y = Math.max(60, Math.min(h - 160, cy - sy + 8));
          setPerch({ x: sx + x, y: sy + y, size: 96 });
        });
      });
    }, 250);
    return () => clearTimeout(t);
  }, [dock, lastId, width]);

  const thinking = leaving || (busy && dock === "think");
  const center: Spot | null = stageBox ? { x: stageBox.x + stageBox.w / 2, y: stageBox.y + stageBox.h * 0.42, size: 230 } : null;
  const pin = empty && !leaving ? heroAt : thinking ? center : dock === "present" ? perch : null;
  const roamerState: BoutonState = empty ? (leaving ? "think" : "hey") : dock;
  const say = thinking ? (leaving ? "Digging through your wardrobe" : boutonLine(messages, status)) : null;

  // The greeting waves for a couple of seconds, then he idles in his spot.
  const [hello, setHello] = useState(true);
  useEffect(() => { const t = setTimeout(() => setHello(false), 2200); return () => clearTimeout(t); }, []);

  // The one bouton (he lives above all the tabs) comes over from wherever he was.
  useBouton(availableCount !== 0 && (empty ? heroAt : true) ? {
    stops: ROAM, pin, say, size: 92, ground: empty && !leaving,
    state: empty && !leaving ? (hello ? "hey" : "idle") : roamerState,
  } : null);

  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => { if (!empty) setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); }, [messages, status, empty]);

  function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    if (!empty) return void sendMessage({ text: t });
    // bouton takes off right away; the chat appears once the greeting has faded.
    setLeaving(true);
    setTimeout(() => { sendMessage({ text: t }); setLeaving(false); }, 350);
  }

  const scrimStyle = useAnimatedStyle(() => ({ opacity: withTiming(thinking ? 1 : 0, { duration: 900 }) }));

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingTop: insets.top }}>
      <View style={st.header}>
        <Text style={st.wordmark}>manera</Text>
        {!empty && (
          <Animated.View entering={FadeIn}>
            <GhostButton small label="New chat" icon={<Plus size={13} color={color.ink} weight="bold" />}
              onPress={() => { stop(); setMessages([]); setHello(true); setTimeout(() => setHello(false), 2200); }}
              style={{ paddingVertical: 6 }} />
          </Animated.View>
        )}
      </View>

      <View ref={stage} style={{ flex: 1 }} onLayout={measureHero}>
        {empty ? (
          availableCount === 0 ? <EmptyWardrobe /> : (
            <Animated.View key="greet" exiting={FadeOutUp.duration(300)} style={[st.greet, leaving && { opacity: 0 }]}>
              <View ref={hero} style={{ width: 200, height: 200 }} onLayout={measureHero} />
              <Text style={st.hello}>Hey! What are we dressing for?</Text>
              <T muted style={{ textAlign: "center" }}>
                {availableCount === null ? "Getting your wardrobe…" : <>Outfits from the <Text style={{ color: color.accent, fontFamily: font.semi }}>{availableCount}</Text> pieces you can wear today.</>}
              </T>
              <View style={st.starters}>
                {STARTERS.map((s) => <Chip key={s} label={s} onPress={() => send(s)} />)}
              </View>
              {items.error && <T style={{ color: color.warn, textAlign: "center" }}>{items.error}</T>}
            </Animated.View>
          )
        ) : (
          <ScrollView ref={scroll} contentContainerStyle={{ paddingVertical: 14, gap: 14 }} keyboardShouldPersistTaps="handled">
            {messages.map((m) => m.role === "user" ? (
              <Animated.View key={m.id} entering={FadeInDown.duration(350)} style={st.userRow}>
                <Text style={st.user}>{m.parts.map((p) => (p.type === "text" ? p.text : "")).join("")}</Text>
              </Animated.View>
            ) : (
              <AssistantMessage key={m.id} message={m} replaced={replaced} agentFeedback={agentFeedback} width={width}
                register={(v) => carousels.current.set(m.id, v)} />
            ))}
            {status === "submitted" && <View style={st.pad}><Progress label="Thinking" running /></View>}
            {error && (
              <View style={[st.pad, { gap: 10 }]}>
                <View style={st.error}><Warning size={18} color={color.warn} /><Text style={st.errorText}>{readError(error)}</Text></View>
                <Button small label="Try again" onPress={() => regenerate()} style={{ alignSelf: "flex-start" }} />
              </View>
            )}
            {!busy && !error && messages.at(-1)?.role === "assistant" && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
                {TWEAKS.map((t) => <Chip key={t} label={t} onPress={() => send(t)} />)}
              </ScrollView>
            )}
            <View style={{ height: 90 }} />
          </ScrollView>
        )}

        {/* The rest of the screen steps back while he works in the middle. */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim }, scrimStyle]} />


        <View style={st.composerWrap} pointerEvents="box-none">
          <View style={st.composer}>
            <TextInput value={input} onChangeText={setInput} placeholder="What's the occasion?" placeholderTextColor={color.muted}
              style={st.input} multiline selectionColor={color.accent} cursorColor={color.accent} accessibilityLabel="Ask your stylist" />
            {busy ? (
              <Pressable onPress={() => stop()} style={st.send} accessibilityLabel="Stop"><Stop size={16} weight="fill" color={color.onAccent} /></Pressable>
            ) : (
              <Pressable onPress={() => send(input)} disabled={!input.trim()} style={[st.send, !input.trim() && { opacity: 0.45 }]} accessibilityLabel="Send">
                <ArrowUp size={18} weight="bold" color={color.onAccent} />
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function AssistantMessage({ message, replaced, agentFeedback, width, register }: {
  message: StylistUIMessage; replaced: Set<string>; agentFeedback: Map<string, OutfitFeedback>; width: number;
  register: (v: HostInstance | null) => void;
}) {
  const outfits = message.parts.filter((p): p is OutfitPart =>
    p.type === "tool-propose_outfit" && !(p.state === "output-available" && !p.output.ok) && p.state !== "output-error");
  const firstOutfit = message.parts.findIndex((p) => p.type === "tool-propose_outfit");
  const out: ReactNode[] = [];
  message.parts.forEach((part, i) => {
    if (i === firstOutfit && outfits.length) {
      out.push(<Carousel key="carousel" parts={outfits} replaced={replaced} agentFeedback={agentFeedback} width={width} register={register} />);
    }
    const node = renderPart(part);
    if (node) out.push(<View key={i} style={st.pad}>{node}</View>);
  });
  return <View style={{ gap: 10 }}>{out}</View>;
}

function renderPart(part: Part): ReactNode {
  switch (part.type) {
    case "text":
      return part.text.trim() ? <T style={{ fontSize: 15.5, lineHeight: 23 }}>{part.text.trim()}</T> : null;
    case "tool-search_references":
      if (part.state === "output-available") {
        const n = part.output.results.length;
        return <Progress label={n ? `Checked your inspo (${n} ${n === 1 ? "match" : "matches"})` : "Checked your inspo"} />;
      }
      if (part.state === "output-error") return <Progress label="Couldn't read your inspo, continuing without it" />;
      return <Progress label="Looking at your saved inspo" running />;
    case "tool-evaluate_outfit":
      if (part.state === "output-available") {
        const n = part.output.issues.filter((i) => i.severity !== "note").length;
        return <Progress label={part.output.verdict === "ok" ? "Checked an outfit, looks right" : `Checked an outfit, fixing ${n} ${n === 1 ? "thing" : "things"}`} />;
      }
      if (part.state === "output-error") return <Progress label="Couldn't check an outfit, continuing" />;
      return <Progress label="Checking an outfit" running />;
    case "tool-propose_outfit":
      // Cards live in the carousel; only problems show here.
      if (part.state === "output-available" && !part.output.ok) return <Progress label="Fixing an outfit" running />;
      if (part.state === "output-error") return <Progress label="One outfit failed to load" />;
      return null;
    case "tool-record_feedback":
      if (part.state === "output-available" && part.output.ok) return <Progress label="Noted for next time" />;
      if (part.state === "output-available" || part.state === "output-error") return null;
      return <Progress label="Noting that" running />;
    default:
      return null;
  }
}

/** The options side by side: swipe to compare, dots show where you are. */
function Carousel({ parts, replaced, agentFeedback, width, register }: {
  parts: OutfitPart[]; replaced: Set<string>; agentFeedback: Map<string, OutfitFeedback>; width: number; register: (v: HostInstance | null) => void;
}) {
  const cardW = width - 56;
  const [index, setIndex] = useState(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setIndex(Math.round(e.nativeEvent.contentOffset.x / (cardW + 12)));
  return (
    <View ref={register} collapsable={false} style={{ gap: 10, paddingTop: 30 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + 12} decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }} onMomentumScrollEnd={onScroll}>
        {parts.map((p, i) => {
          const label = `Option ${i + 1} of ${parts.length}`;
          return (
            <Animated.View key={p.toolCallId} entering={FadeInDown.springify().damping(14)} style={{ width: cardW }}>
              {p.state === "output-available" && p.output.ok
                ? <OutfitCard outfit={p.output} label={label} replaced={replaced.has(p.output.outfit_id)} feedback={agentFeedback.get(p.output.outfit_id)} />
                : <OutfitSkeleton label={label} />}
            </Animated.View>
          );
        })}
      </ScrollView>
      {parts.length > 1 && (
        <View style={st.dots}>
          {parts.map((p, i) => <View key={p.toolCallId} style={[st.dot, i === index && st.dotOn]} />)}
        </View>
      )}
    </View>
  );
}

function Progress({ label, running }: { label: string; running?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {running ? <ActivityIndicator size={14} color={color.accent} /> : <Check size={14} weight="bold" color={color.accent} />}
      <Text style={{ color: color.muted, fontFamily: font.body, fontSize: 14 }}>{label}</Text>
    </View>
  );
}

function EmptyWardrobe() {
  return (
    <View style={[st.greet, { gap: 14 }]}>
      <View style={{ height: 40 }} />
      <Text style={st.hello}>Nothing to style yet.</Text>
      <T muted style={{ textAlign: "center" }}>Add the clothes you wear most. Ten items is enough to start getting outfits.</T>
      <Button label="Add your first item" onPress={() => router.navigate("/wardrobe")} />
    </View>
  );
}

/** What the conversation's bouton does: thinking while the stylist works, presenting when outfits land. */
function useDockState(messages: StylistUIMessage[], busy: boolean): BoutonState {
  const last = messages.at(-1);
  const lastHasOutfit = last?.role === "assistant" && last.parts.some(
    (p) => p.type === "tool-propose_outfit" && p.state === "output-available" && p.output.ok,
  );
  const [prevBusy, setPrevBusy] = useState(busy);
  const [linger, setLinger] = useState(false);
  if (busy !== prevBusy) {
    setPrevBusy(busy);
    setLinger(!busy && lastHasOutfit);
  }
  useEffect(() => {
    if (!linger) return;
    const t = setTimeout(() => setLinger(false), 3500);
    return () => clearTimeout(t);
  }, [linger]);
  if (busy) return lastHasOutfit ? "present" : "think";
  return linger ? "present" : "idle";
}

/** The working line under him: what the stylist is doing right now. */
function boutonLine(messages: StylistUIMessage[], status: string): string {
  const last = messages.at(-1);
  const part = status === "submitted" || last?.role !== "assistant" ? undefined : last.parts.findLast((p) => p.type !== "step-start");
  switch (part?.type) {
    case "tool-search_references": return "Looking at your inspo";
    case "tool-evaluate_outfit": return "Checking it works for today";
    case "tool-propose_outfit": return "Laying it out";
    case "tool-record_feedback": return "Noting that";
    case "text": return "Writing it up";
    default: return "Digging through your wardrobe";
  }
}

function readError(error: Error): string {
  try {
    return JSON.parse(error.message).error ?? error.message;
  } catch {
    return error.message || "Something went wrong.";
  }
}

const st = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, height: 52 },
  wordmark: { color: color.ink, fontFamily: font.display, fontSize: 22, letterSpacing: -0.5 },
  greet: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 12, paddingBottom: 90 },
  hello: { color: color.ink, fontFamily: font.display, fontSize: 34, lineHeight: 36, textAlign: "center", letterSpacing: -0.8 },
  starters: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 6 },
  pad: { paddingHorizontal: 16 },
  userRow: { paddingHorizontal: 16, alignItems: "flex-end" },
  user: {
    maxWidth: "85%", backgroundColor: color.ink, color: color.bg, fontFamily: font.medium, fontSize: 14.5,
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24, borderBottomRightRadius: 6, overflow: "hidden",
  },
  error: { flexDirection: "row", gap: 8, backgroundColor: color.warnSoft, borderRadius: 16, padding: 14 },
  errorText: { flex: 1, color: color.warn, fontFamily: font.body, fontSize: 14 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.line },
  dotOn: { width: 20, backgroundColor: color.accent },
  composerWrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: 12, zIndex: 50 },
  composer: {
    flexDirection: "row", alignItems: "flex-end", gap: 8, borderRadius: 28, borderWidth: 1, borderColor: color.line,
    backgroundColor: color.surface, padding: 6, paddingLeft: 18, elevation: 8,
    shadowColor: "#0a140f", shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 10 },
  },
  input: { flex: 1, color: color.ink, fontFamily: font.body, fontSize: 15, maxHeight: 120, paddingVertical: 10 },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: color.accent, alignItems: "center", justifyContent: "center" },
});
