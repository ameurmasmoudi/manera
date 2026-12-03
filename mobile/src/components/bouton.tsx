/* eslint-disable react-hooks/immutability -- Reanimated shared values are mutable by design (`.value = ...` runs the animation). */
import { useEffect, useRef } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue,
  withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue,
} from "react-native-reanimated";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";

/**
 * bouton, Manera's mascot: the same rig as the web (src/components/bouton.tsx + bouton.css), rebuilt with
 * Reanimated so every motion runs on the UI thread.
 *   idle · hey (greeting) · think (the stylist works) · present (outfits arrived) · approved (you liked or wore one)
 *   · laundry (empty states) · dragged (you're moving him: he resists) · dizzy (just after you let go)
 * Idle life (blinks, glances) runs on random timers, so it never repeats like a loop.
 */
export type BoutonState = "idle" | "hey" | "think" | "present" | "approved" | "laundry" | "dragged" | "dizzy";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedG = Animated.createAnimatedComponent(G);

const parse = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);
/** The thread's shapes per pose: same path structure (M + 4 curves), so they morph point by point. */
const TAIL = {
  idle: parse("M18 6 C40 10 60 30 70 56 C78 78 74 100 60 110 C50 118 44 110 50 102 C56 94 68 98 74 108"),
  hey: parse("M18 6 C50 6 84 -8 96 -36 C104 -58 98 -80 82 -84 C70 -86 66 -74 74 -68 C82 -62 94 -68 100 -80"),
  think: parse("M18 6 C56 8 92 -6 104 -36 C114 -66 100 -96 74 -104 C50 -110 36 -94 46 -80 C54 -70 72 -72 80 -84"),
  present: parse("M18 6 C44 10 66 0 84 -14 C100 -26 112 -42 128 -46 C140 -49 150 -42 148 -32 C146 -24 136 -24 136 -32"),
  approved: parse("M18 6 C26 14 34 22 42 30 C46 34 50 34 54 30 C66 14 80 -8 92 -30 C96 -38 100 -46 104 -54"),
  laundry: parse("M18 6 C36 20 44 44 40 66 C38 80 32 92 26 96 C22 98 18 98 18 94 C18 92 18 90 18 88 C18 87 18 86 18 86"),
};
const tailFor = (s: BoutonState) =>
  s === "dragged" || s === "dizzy" ? TAIL.idle : TAIL[s];

/** Per state: body pose (viewBox units / degrees), where the eyes look, how the thread sways. */
const POSE: Record<BoutonState, { rot: number; x: number; y: number; sx: number; sy: number; ex: number; ey: number; sway: number; swayMs: number }> = {
  idle: { rot: 0, x: 0, y: 0, sx: 1, sy: 1, ex: 0, ey: 0, sway: 5, swayMs: 1600 },
  hey: { rot: -10, x: 0, y: 0, sx: 1, sy: 1, ex: 3, ey: -2, sway: 11, swayMs: 550 },
  think: { rot: -6, x: 0, y: 0, sx: 1, sy: 1, ex: -7, ey: -9, sway: 6, swayMs: 1200 },
  present: { rot: 8, x: -30, y: 0, sx: 1, sy: 1, ex: 9, ey: 1, sway: 0, swayMs: 1600 },
  approved: { rot: 0, x: 0, y: 0, sx: 1, sy: 1, ex: 0, ey: 0, sway: 0, swayMs: 1600 },
  laundry: { rot: 0, x: 0, y: 26, sx: 1.06, sy: 0.88, ex: 0, ey: 0, sway: 5, swayMs: 3000 },
  dragged: { rot: 0, x: 0, y: 0, sx: 1, sy: 1, ex: 0, ey: 0, sway: 22, swayMs: 90 },
  dizzy: { rot: 0, x: 0, y: 0, sx: 1, sy: 1, ex: 0, ey: 0, sway: 10, swayMs: 700 },
};

const SPRING = { damping: 11, stiffness: 140, mass: 0.9 };

export function Bouton({ state = "idle", size = 120, ground = false }: { state?: BoutonState; size?: number; ground?: boolean }) {
  const u = size / 400; // px per viewBox unit
  const p = POSE[state];

  // ---- body: hover (never stops) + pose spring + one-off hop ----
  const hover = useSharedValue(0);
  const rot = useSharedValue(0), px = useSharedValue(0), py = useSharedValue(0), sx = useSharedValue(1), sy = useSharedValue(1);
  const hop = useSharedValue(0), hopRot = useSharedValue(0), hopSx = useSharedValue(1), hopSy = useSharedValue(1);
  // ---- face ----
  const ex = useSharedValue(0), ey = useSharedValue(0), glanceX = useSharedValue(0), glanceY = useSharedValue(0), blink = useSharedValue(1);
  const faces = {
    open: useSharedValue(1), happy: useSharedValue(0), closed: useSharedValue(0), resist: useSharedValue(0), dizzy: useSharedValue(0),
  };
  const fx = { think: useSharedValue(0), present: useSharedValue(0), approved: useSharedValue(0), laundry: useSharedValue(0) };
  // ---- thread ----
  const from = useSharedValue(TAIL.idle), to = useSharedValue(TAIL.idle), morph = useSharedValue(1);
  const sway = useSharedValue(0), swayAmp = useSharedValue(5);
  // ---- loops used by effects ----
  const loop = useSharedValue(0); // 0..1, 1.2 s: dots, sparkles, sweat, bubbles
  const spin = useSharedValue(0); // 0..1, 0.9 s: spiral eyes, stars

  useEffect(() => {
    hover.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => [hover, loop, spin].forEach(cancelAnimation);
  }, [hover, loop, spin]);

  // The effect loops run only in the states that show them: every frame they run, SVG paths are rebuilt.
  useEffect(() => {
    const run = (v: SharedValue<number>, on: boolean, ms: number) => {
      cancelAnimation(v);
      v.value = 0;
      if (on) v.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false);
    };
    run(loop, ["think", "present", "approved", "laundry", "dragged"].includes(state), 1200);
    run(spin, state === "dizzy", 900);
  }, [state, loop, spin]);

  // State change: spring into the new pose, morph the thread, swap the face.
  useEffect(() => {
    rot.value = withSpring(p.rot, SPRING);
    px.value = withSpring(p.x, SPRING);
    py.value = withSpring(p.y, SPRING);
    sx.value = withSpring(p.sx, SPRING);
    sy.value = withSpring(p.sy, SPRING);
    ex.value = withSpring(p.ex, SPRING);
    ey.value = withSpring(p.ey, SPRING);

    // Start the morph from wherever the thread is right now, so an interrupted morph doesn't jump.
    const now = lerpArr(from.value, to.value, Math.min(1, morph.value));
    from.value = now;
    to.value = tailFor(state);
    morph.value = 0;
    morph.value = withSpring(1, { damping: 12, stiffness: 120 });

    swayAmp.value = withTiming(p.sway, { duration: 300 });
    cancelAnimation(sway);
    sway.value = withRepeat(withSequence(withTiming(1, { duration: p.swayMs, easing: Easing.inOut(Easing.sin) }), withTiming(-1, { duration: p.swayMs, easing: Easing.inOut(Easing.sin) })), -1, false);

    const show = (v: SharedValue<number>, on: boolean) => { v.value = withTiming(on ? 1 : 0, { duration: 250 }); };
    show(faces.open, !["approved", "laundry", "dragged", "dizzy"].includes(state));
    show(faces.happy, state === "approved");
    show(faces.closed, state === "laundry");
    show(faces.resist, state === "dragged");
    show(faces.dizzy, state === "dizzy");
    show(fx.think, state === "think");
    show(fx.present, state === "present");
    show(fx.laundry, state === "laundry");

    if (state === "approved") {
      // squash, hop, land: plays once
      fx.approved.value = withSequence(withTiming(1, { duration: 300 }), withDelay(1000, withTiming(0, { duration: 400 })));
      hop.value = withSequence(withTiming(-10, { duration: 220 }), withTiming(56, { duration: 380, easing: Easing.out(Easing.quad) }), withTiming(60, { duration: 280 }), withTiming(-8, { duration: 280, easing: Easing.in(Easing.quad) }), withSpring(0, SPRING));
      hopRot.value = withSequence(withTiming(0, { duration: 220 }), withTiming(-8, { duration: 380 }), withTiming(8, { duration: 280 }), withSpring(0, SPRING));
      hopSx.value = withSequence(withTiming(1.14, { duration: 220 }), withTiming(0.92, { duration: 380 }), withTiming(1, { duration: 280 }), withTiming(1.12, { duration: 280 }), withSpring(1, SPRING));
      hopSy.value = withSequence(withTiming(0.84, { duration: 220 }), withTiming(1.1, { duration: 380 }), withTiming(1, { duration: 280 }), withTiming(0.88, { duration: 280 }), withSpring(1, SPRING));
    } else {
      fx.approved.value = withTiming(0, { duration: 200 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shared values are stable
  }, [state]);

  // Idle life: blinks every 2.5-6 s, and when nothing is going on he glances around.
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => {
    let blinkT: ReturnType<typeof setTimeout>;
    let glanceT: ReturnType<typeof setTimeout>;
    const nextBlink = () => {
      blinkT = setTimeout(() => {
        const double = Math.random() < 0.2;
        blink.value = double
          ? withSequence(withTiming(0.1, { duration: 70 }), withTiming(1, { duration: 90 }), withTiming(0.1, { duration: 70 }), withTiming(1, { duration: 110 }))
          : withSequence(withTiming(0.1, { duration: 70 }), withTiming(1, { duration: 120 }));
        nextBlink();
      }, 2500 + Math.random() * 3500);
    };
    const nextGlance = () => {
      glanceT = setTimeout(() => {
        const idle = stateRef.current === "idle";
        const back = !idle || Math.random() < 0.4;
        glanceX.value = withSpring(back ? 0 : (Math.random() * 2 - 1) * 9, SPRING);
        glanceY.value = withSpring(back ? 0 : (Math.random() * 2 - 1) * 6, SPRING);
        nextGlance();
      }, 1500 + Math.random() * 3000);
    };
    nextBlink();
    nextGlance();
    return () => { clearTimeout(blinkT); clearTimeout(glanceT); };
  }, [blink, glanceX, glanceY]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: (-14 * hover.value - hop.value + py.value) * u },
      { translateX: px.value * u },
      { rotate: `${rot.value + hopRot.value}deg` },
      { scaleX: sx.value * hopSx.value },
      { scaleY: sy.value * hopSy.value },
    ],
  }));

  const useEye = (cx: number) => useAnimatedProps(() => ({
    cx: cx + ex.value + glanceX.value, cy: -22 + ey.value + glanceY.value, ry: 13 * blink.value,
  }));
  const useShine = (cx: number) => useAnimatedProps(() => ({
    cx: cx + ex.value + glanceX.value, cy: -26 + ey.value + glanceY.value, opacity: 0.35 * (blink.value > 0.5 ? 1 : 0),
  }));
  const leftEye = useEye(-26), rightEye = useEye(26), leftShine = useShine(-30), rightShine = useShine(22);
  const useOp = (v: SharedValue<number>) => useAnimatedProps(() => ({ opacity: v.value }));
  const openOp = useOp(faces.open), happyOp = useOp(faces.happy), closedOp = useOp(faces.closed), resistOp = useOp(faces.resist), dizzyOp = useOp(faces.dizzy);

  const tailProps = useAnimatedProps(() => ({
    d: tailPath(lerpArr(from.value, to.value, morph.value), sway.value * swayAmp.value),
  }));
  const knotProps = useAnimatedProps(() => {
    const [x, y] = tailEnd(lerpArr(from.value, to.value, morph.value), sway.value * swayAmp.value);
    return { cx: x, cy: y };
  });

  const useDot = (i: number) => useAnimatedProps(() => {
    const ph = (loop.value + 1 - i * 0.167) % 1;
    const v = 0.5 - 0.5 * Math.cos(ph * 2 * Math.PI);
    return { cy: -124 - 8 * v, opacity: (0.35 + 0.65 * v) * fx.think.value };
  });
  const dots = [useDot(0), useDot(1), useDot(2)];

  const sparkProps = useAnimatedProps(() => {
    const t = (loop.value * 1.2 / 1.6) % 1; // ~1.6 s pulse
    const pulse = t < 0.2 ? 0 : t < 0.35 ? (t - 0.2) / 0.15 : t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    return { opacity: Math.max(fx.present.value * pulse, fx.approved.value) };
  });
  const sparkPath = (cx: number, cy: number, s: number) =>
    `M${cx} ${cy - 14 * s} L${cx + 5 * s} ${cy - 5 * s} L${cx + 14 * s} ${cy} L${cx + 5 * s} ${cy + 5 * s} L${cx} ${cy + 14 * s} L${cx - 5 * s} ${cy + 5 * s} L${cx - 14 * s} ${cy} L${cx - 5 * s} ${cy - 5 * s}Z`;

  const sweatProps = useAnimatedProps(() => ({
    transform: [{ translateY: -6 + 32 * loop.value }],
    opacity: faces.resist.value * (loop.value < 0.2 ? loop.value * 5 : 1 - (loop.value - 0.2) / 0.8),
  }));
  const spiralL = useAnimatedProps(() => ({ d: spiralPath(-26, -22, spin.value * 2 * Math.PI) }));
  const spiralR = useAnimatedProps(() => ({ d: spiralPath(26, -22, spin.value * 2 * Math.PI) }));
  const stars = useAnimatedProps(() => ({ d: starsPath(spin.value * 2 * Math.PI * (0.9 / 1.1)) }));

  const useBubble = (i: number) => useAnimatedProps(() => {
    const t = (loop.value * 1.2 / 4 + i / 3) % 1;
    return { cy: [40, 20, -60][i] - 120 * t, r: [12, 8, 10][i] * (0.6 + 0.5 * t), opacity: fx.laundry.value * (t < 0.15 ? t / 0.15 * 0.7 : 0.7 * (1 - (t - 0.15) / 0.85)) };
  });
  const bubbles = [useBubble(0), useBubble(1), useBubble(2)];

  const groundProps = useAnimatedProps(() => ({ rx: 92 * (1 - 0.18 * hover.value), opacity: 0.9 - 0.35 * hover.value }));

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {ground && (
        <Svg viewBox="-200 -200 400 400" width={size} height={size} style={{ position: "absolute" }}>
          <AnimatedEllipse cx={0} cy={150} ry={13} fill="#183d2e" animatedProps={groundProps} />
        </Svg>
      )}
      <Animated.View style={[{ width: size, height: size }, bodyStyle]}>
        <Svg viewBox="-200 -200 400 400" width={size} height={size}>
          {/* thinking dots */}
          {dots.map((d, i) => <AnimatedCircle key={i} cx={-118 + i * 24} r={7} fill="#f5ecdc" animatedProps={d} />)}
          {/* laundry bubbles */}
          <G fill="none" stroke="#f5ecdc" strokeWidth={3}>
            {bubbles.map((b, i) => <AnimatedCircle key={i} cx={[-70, 80, -20][i]} animatedProps={b} />)}
          </G>
          {/* body */}
          <Circle cx={10} cy={14} r={100} fill="#183d2e" opacity={0.35} />
          <Circle r={100} fill="#e8dcc8" />
          <Circle r={89} fill="#f5ecdc" />
          <Circle r={89} fill="none" stroke="#d9cbb4" strokeWidth={6} />
          <G fill="#cfc3ad" stroke="#b9ad97" strokeWidth={3}>
            <Circle cx={-26} cy={30} r={11} /><Circle cx={26} cy={30} r={11} />
          </G>
          {/* faces */}
          <AnimatedG animatedProps={openOp}>
            <AnimatedEllipse rx={13} fill="#141615" animatedProps={leftEye} />
            <AnimatedEllipse rx={13} fill="#141615" animatedProps={rightEye} />
            <AnimatedCircle r={3} fill="#f5ecdc" animatedProps={leftShine} />
            <AnimatedCircle r={3} fill="#f5ecdc" animatedProps={rightShine} />
            <Path d="M-18 6 Q0 18 18 6" fill="none" stroke="#f2c14e" strokeWidth={9} strokeLinecap="round" />
          </AnimatedG>
          <AnimatedG animatedProps={happyOp}>
            <G fill="none" stroke="#141615" strokeWidth={7} strokeLinecap="round">
              <Path d="M-38 -18 Q-26 -34 -14 -18" /><Path d="M14 -18 Q26 -34 38 -18" />
            </G>
            <Path d="M-22 4 Q0 26 22 4" fill="none" stroke="#f2c14e" strokeWidth={9} strokeLinecap="round" />
          </AnimatedG>
          <AnimatedG animatedProps={closedOp}>
            <G fill="none" stroke="#141615" strokeWidth={6} strokeLinecap="round">
              <Path d="M-38 -20 Q-26 -12 -14 -20" /><Path d="M14 -20 Q26 -12 38 -20" />
            </G>
            <Path d="M-18 6 Q0 18 18 6" fill="none" stroke="#f2c14e" strokeWidth={9} strokeLinecap="round" />
          </AnimatedG>
          <AnimatedG animatedProps={resistOp}>
            <G fill="none" stroke="#141615" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M-40 -34 L-18 -22 L-40 -10" /><Path d="M40 -34 L18 -22 L40 -10" />
            </G>
            <Path d="M-20 16 Q-10 6 0 14 Q10 6 20 16" fill="none" stroke="#f2c14e" strokeWidth={9} strokeLinecap="round" />
            <AnimatedPath d="M92 -70 Q104 -50 92 -40 Q80 -50 92 -70z" fill="#f5ecdc" stroke="#cfc3ad" strokeWidth={3} animatedProps={sweatProps} />
          </AnimatedG>
          <AnimatedG animatedProps={dizzyOp}>
            <G fill="none" stroke="#141615" strokeWidth={6} strokeLinecap="round">
              <AnimatedPath animatedProps={spiralL} /><AnimatedPath animatedProps={spiralR} />
            </G>
            <Path d="M-20 12 Q-10 4 0 12 Q10 20 20 12" fill="none" stroke="#f2c14e" strokeWidth={9} strokeLinecap="round" />
            <AnimatedPath fill="#f2c14e" stroke="#183d2e" strokeWidth={3} animatedProps={stars} />
          </AnimatedG>
          {/* thread */}
          <AnimatedPath fill="none" stroke="#f2c14e" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" animatedProps={tailProps} />
          <AnimatedCircle r={6} fill="#f2c14e" animatedProps={knotProps} />
          {/* sparkles */}
          <AnimatedG animatedProps={sparkProps}>
            <Path d={sparkPath(188, -108, 1)} fill="#f2c14e" />
            <Path d={sparkPath(-128, -96, 1)} fill="#f2c14e" />
            <Path d={sparkPath(132, -40, 0.7)} fill="#f5ecdc" />
          </AnimatedG>
        </Svg>
      </Animated.View>
    </View>
  );
}

// ---------- geometry, run on the UI thread ----------

function lerpArr(a: number[], b: number[], t: number): number[] {
  "worklet";
  const out = new Array<number>(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

/** Rotate the thread around where it leaves his body (18, 6). */
function rotPt(x: number, y: number, deg: number): [number, number] {
  "worklet";
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const dx = x - 18, dy = y - 6;
  return [18 + dx * c - dy * s, 6 + dx * s + dy * c];
}

function tailPath(n: number[], deg: number): string {
  "worklet";
  let d = `M${n[0]} ${n[1]}`;
  for (let i = 2; i < n.length; i += 6) {
    const a = rotPt(n[i], n[i + 1], deg), b = rotPt(n[i + 2], n[i + 3], deg), c = rotPt(n[i + 4], n[i + 5], deg);
    d += ` C${a[0]} ${a[1]} ${b[0]} ${b[1]} ${c[0]} ${c[1]}`;
  }
  return d;
}

function tailEnd(n: number[], deg: number): [number, number] {
  "worklet";
  return rotPt(n[n.length - 2], n[n.length - 1], deg);
}

/** A small spinning spiral eye centered on (cx, cy). */
function spiralPath(cx: number, cy: number, angle: number): string {
  "worklet";
  let d = "";
  for (let i = 0; i <= 22; i++) {
    const t = (i / 22) * 3 * Math.PI;
    const r = 1.5 + t * 1.75;
    const x = cx + r * Math.cos(t + angle), y = cy + r * Math.sin(t + angle);
    d += `${i === 0 ? "M" : " L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

/** Three stars circling over his head on a flattened orbit. */
function starsPath(angle: number): string {
  "worklet";
  let d = "";
  for (let k = 0; k < 3; k++) {
    const a = angle + (k * 2 * Math.PI) / 3;
    const x = 104 * Math.cos(a), y = -122 + 40 * Math.sin(a);
    const s = 0.75 + 0.25 * Math.sin(a); // nearer = bigger
    d += `M${x} ${y - 20 * s} L${x + 8 * s} ${y - 8 * s} L${x + 20 * s} ${y} L${x + 8 * s} ${y + 8 * s} L${x} ${y + 20 * s} L${x - 8 * s} ${y + 8 * s} L${x - 20 * s} ${y} L${x - 8 * s} ${y - 8 * s}Z `;
  }
  return d;
}
