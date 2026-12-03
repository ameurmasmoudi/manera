/* eslint-disable react-hooks/immutability -- Reanimated shared values are mutable by design (`.value = ...` runs the animation). */
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDecay, withRepeat,
  withSequence, withSpring, withTiming,
} from "react-native-reanimated";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import * as Haptics from "expo-haptics";
import { useIsFocused } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bouton, type BoutonState } from "./bouton";
import { onCelebrate } from "../lib/events";
import { color, font } from "../theme";

/** Rendered at this size and scaled, so he can grow and shrink smoothly between spots. */
const BASE = 240;
const FLY = Easing.bezier(0.65, 0, 0.35, 1); // glide, no overshoot (same as the web stage)

export type Spot = { x: number; y: number; size: number };

/**
 * The one bouton of a screen, living on top of it:
 *  - free: roams between the screen's free spots (`stops`, as fractions of the screen) every 7-13 s,
 *    leaning into each flight, with a slow drift so he never sits still;
 *  - pinned: `pin` (px) holds him in one place (the stylist's middle, or the card he perches on);
 *  - draggable any time: powerless against your finger (follows it exactly) but resisting all the way;
 *    let go and he is thrown with your finger's speed, lands, and is dizzy for a moment.
 */
type RoamerProps = Parameters<typeof Roamer>[0];

/** Hidden tabs stay mounted; their bouton stops entirely (no loops on the UI thread) until the tab is back. */
export function BoutonRoamer(props: RoamerProps) {
  return useIsFocused() ? <Roamer {...props} /> : null;
}

function Roamer({ state = "idle", size = 88, stops, pin = null, say = null, ground = false }: {
  state?: BoutonState;
  size?: number;
  stops: { x: number; y: number }[];
  pin?: Spot | null;
  say?: string | null;
  ground?: boolean;
}) {
  const [bounds, setBounds] = useState<{ w: number; h: number } | null>(null);
  const [mode, setMode] = useState<"free" | "dragged" | "thrown" | "dizzy">("free");
  const [celebrating, setCelebrating] = useState(false);
  const [stop, setStop] = useState(0);

  const x = useSharedValue(-999), y = useSharedValue(-999), scale = useSharedValue(size / BASE);
  const lean = useSharedValue(0), spin = useSharedValue(0), sx = useSharedValue(1), sy = useSharedValue(1);
  const shake = useSharedValue(0), driftX = useSharedValue(0), driftY = useSharedValue(0), driftR = useSharedValue(0);
  const grabX = useSharedValue(0), grabY = useSharedValue(0), landed = useSharedValue(0);
  const velX = useSharedValue(0), velY = useSharedValue(0), active = useSharedValue(false);
  const placed = useRef(false);

  const onLayout = (e: LayoutChangeEvent) => setBounds({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  // Spots are fractions of the screen, kept clear of the status bar and the edges.
  const top = useSafeAreaInsets().top + size / 2 + 6;
  const toPx = (s: { x: number; y: number }) => {
    const w = bounds?.w ?? 0, h = bounds?.h ?? 0, m = size / 2 + 4;
    return { x: Math.min(w - m, Math.max(m, s.x * w)), y: Math.min(h - m, Math.max(top, s.y * h)) };
  };

  // First placement: appear on the pin or the first free spot, without flying in.
  useEffect(() => {
    if (!bounds || placed.current) return;
    const at = pin ?? toPx(stops[0]);
    x.value = at.x;
    y.value = at.y;
    scale.value = (pin?.size ?? size) / BASE;
    placed.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds]);

  // Pinned spot changed (hero → middle → card): fly there.
  const pinKey = pin ? `${Math.round(pin.x)},${Math.round(pin.y)},${pin.size}` : null;
  useEffect(() => {
    if (!placed.current || mode === "dragged" || mode === "thrown") return;
    const at = pin ?? toPx(stops[stop % stops.length]);
    x.value = withTiming(at.x, { duration: 1100, easing: FLY });
    y.value = withTiming(at.y, { duration: 1100, easing: FLY });
    scale.value = withTiming((pin?.size ?? size) / BASE, { duration: 1100, easing: FLY });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinKey, size]);

  // Roaming: when free and not pinned, a new spot every 7-13 s.
  const roaming = !pin && mode === "free" && (state === "idle" || state === "present") && !!bounds;
  useEffect(() => {
    if (!roaming || stops.length < 2) return;
    const t = setTimeout(() => {
      const options = stops.map((_, n) => n).filter((n) => n !== stop);
      const next = options[Math.floor(Math.random() * options.length)];
      const at = toPx(stops[next]);
      const jitter = () => (Math.random() * 2 - 1) * 18;
      const dir = at.x > x.value ? 1 : -1;
      x.value = withTiming(at.x + jitter(), { duration: 2200, easing: Easing.bezier(0.45, 0, 0.25, 1) });
      y.value = withTiming(at.y + jitter(), { duration: 2200, easing: Easing.bezier(0.45, 0, 0.25, 1) });
      lean.value = withSequence(withTiming(12 * dir, { duration: 660 }), withTiming(12 * dir, { duration: 880 }), withTiming(0, { duration: 660 }));
      setStop(next);
    }, 7000 + Math.random() * 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roaming, stop]);

  // Drift: a slow wander on top of everything, new random targets each lap so it never reads as a loop.
  useEffect(() => {
    const r = () => Math.random() * 2 - 1;
    const lap = () => withSequence(
      withTiming(r() * 14, { duration: 2600 + Math.random() * 1200, easing: Easing.inOut(Easing.sin) }),
      withTiming(r() * 14, { duration: 2600 + Math.random() * 1200, easing: Easing.inOut(Easing.sin) }),
      withTiming(0, { duration: 2600, easing: Easing.inOut(Easing.sin) }),
    );
    driftX.value = withRepeat(lap(), -1, false);
    driftY.value = withRepeat(withSequence(withTiming(-10 - Math.random() * 12, { duration: 3100 }), withTiming(-4, { duration: 2900 }), withTiming(0, { duration: 3300 })), -1, false);
    driftR.value = withRepeat(withSequence(withTiming(-3, { duration: 2700 }), withTiming(3, { duration: 3300 }), withTiming(0, { duration: 2500 })), -1, false);
    return () => [driftX, driftY, driftR].forEach(cancelAnimation);
  }, [driftX, driftY, driftR]);

  // Liked or wore an outfit somewhere on the screen: a happy hop.
  useEffect(() => onCelebrate(() => {
    setCelebrating(true);
    setTimeout(() => setCelebrating(false), 1700);
  }), []);

  // ---- drag, throw, land, dizzy ----
  const grabbed = () => {
    setMode("dragged");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const dizzyThenFree = () => {
    setMode("dizzy");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setTimeout(() => {
      setMode("free");
      // Pinned (the stylist is working): wander back to his spot once he has recovered.
      if (pin) {
        x.value = withTiming(pin.x, { duration: 1100, easing: FLY });
        y.value = withTiming(pin.y, { duration: 1100, easing: FLY });
      }
    }, 1400);
  };

  const pan = usePanGesture({
    minDistance: 4,
    // Only a real drag grabs him (after a few px of movement); a tap leaves him alone.
    onActivate: () => {
      "worklet";
      active.value = true;
      cancelAnimation(x);
      cancelAnimation(y);
      grabX.value = x.value;
      grabY.value = y.value;
      landed.value = 0;
      velX.value = 0;
      velY.value = 0;
      // He shakes "no" the moment he's grabbed.
      shake.value = withRepeat(withSequence(withTiming(1, { duration: 70 }), withTiming(-1, { duration: 70 })), -1, true);
      scheduleOnRN(grabbed);
    },
    onUpdate: (e) => {
      "worklet";
      // No lag: he goes exactly where the finger goes.
      x.value = grabX.value + e.translationX;
      y.value = grabY.value + e.translationY;
      velX.value = e.velocityX;
      velY.value = e.velocityY;
      // Held by the top of his rim, he trails behind the motion and stretches with the pull.
      const v = Math.min(1, Math.hypot(e.velocityX, e.velocityY) / 2500);
      lean.value = withTiming(Math.max(-38, Math.min(38, e.velocityX / 45)), { duration: 120 });
      sx.value = withTiming(1 - 0.16 * v, { duration: 120 });
      sy.value = withTiming(1 + 0.26 * v, { duration: 120 });
    },
    onFinalize: () => {
      "worklet";
      if (!active.value) return;
      active.value = false;
      cancelAnimation(shake);
      shake.value = withTiming(0, { duration: 100 });
      lean.value = withSpring(0, { damping: 9 });
      sx.value = withSpring(1);
      sy.value = withSpring(1);
      if (!bounds) return;
      const vx = Math.max(-3200, Math.min(3200, velX.value));
      const vy = Math.max(-3200, Math.min(3200, velY.value));
      const speed = Math.hypot(vx, vy);
      const r = size / 2 + 4; // fully on screen when he lands
      const land = () => {
        "worklet";
        landed.value += 1;
        if (landed.value !== 2) return;
        // Touchdown: squash, then dizzy.
        sx.value = withSequence(withTiming(1.2, { duration: 90 }), withSpring(1, { damping: 7 }));
        sy.value = withSequence(withTiming(0.8, { duration: 90 }), withSpring(1, { damping: 7 }));
        scheduleOnRN(dizzyThenFree);
      };
      // The throw: keeps the finger's momentum and slows down, never leaving the screen.
      x.value = withDecay({ velocity: vx, deceleration: 0.994, clamp: [r, bounds.w - r] }, land);
      y.value = withDecay({ velocity: vy, deceleration: 0.994, clamp: [top, bounds.h - r - 20] }, land);
      // A fast throw tumbles him a full turn; a slow one just wobbles.
      const dir = vx >= 0 ? 1 : -1;
      spin.value = speed > 1500
        ? withSequence(withTiming(360 * dir, { duration: 650, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: 0 }))
        : withSequence(withTiming(-14 * dir, { duration: 160 }), withSpring(0, { damping: 6 }));
      scheduleOnRN(setMode, "thrown");
    },
  });

  const anchorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: driftX.value * (mode === "free" ? 1 : 0) + shake.value * 3 },
      { translateY: driftY.value * (mode === "free" ? 1 : 0) },
      { scale: scale.value },
      // rotate around the grip point (top of his rim) while dragged: pivot via translate-rotate-translate
      { translateY: -BASE * 0.25 },
      { rotate: `${lean.value + spin.value + driftR.value + shake.value * 6}deg` },
      { translateY: BASE * 0.25 },
      { scaleX: sx.value },
      { scaleY: sy.value },
    ],
  }));
  const sayStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (scale.value * BASE) / 2 + 6 }] }));

  const shown: BoutonState =
    mode === "dragged" ? "dragged" : mode === "dizzy" ? "dizzy" : celebrating ? "approved" : mode === "thrown" ? "idle" : state;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={onLayout}>
      {bounds && (
        <Animated.View style={[styles.anchor, anchorStyle]} pointerEvents="box-none">
          <GestureDetector gesture={pan}>
            <Animated.View style={[styles.body, bodyStyle]}>
              <Bouton state={shown} size={BASE} ground={ground && mode === "free"} />
            </Animated.View>
          </GestureDetector>
          {say && mode === "free" && (
            <Animated.View style={[styles.sayWrap, sayStyle]} pointerEvents="none">
              <Text style={styles.say}>{say}</Text>
            </Animated.View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { position: "absolute", left: 0, top: 0, width: 0, height: 0, zIndex: 40 },
  body: { position: "absolute", left: -BASE / 2, top: -BASE / 2, width: BASE, height: BASE },
  sayWrap: { position: "absolute", left: -160, width: 320, alignItems: "center" },
  say: {
    backgroundColor: color.ink, color: color.bg, fontFamily: font.semi, fontSize: 13.5,
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, overflow: "hidden",
  },
});
