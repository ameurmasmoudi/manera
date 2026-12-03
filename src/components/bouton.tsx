"use client";

import { useEffect, useId, useState } from "react";
import "./bouton.css";

/**
 * bouton, Manera's mascot (design/README.md). One per screen, always hovering.
 * idle: default · hey: greeting · think: the stylist is working · present: an outfit just arrived
 * (the app shows the real card next to him) · approved: you liked or wore it (plays once) · laundry: empty states.
 */
export type BoutonState = "idle" | "hey" | "think" | "present" | "approved" | "laundry";

const SPARK = "l5 -14 l5 14 l14 5 l-14 5 l-5 14 l-5 -14 l-14 -5z";

export function Bouton({ state = "idle", size = 120, className = "" }: {
  state?: BoutonState;
  size?: number;
  className?: string;
}) {
  // useId can contain characters that break url(#...), so keep only safe ones.
  const knot = `knot-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg className={`bt bt-s-${state} ${className}`} viewBox="-200 -200 400 400" width={size} height={size} aria-hidden="true">
      <defs>
        <marker id={knot} viewBox="-6 -6 12 12" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse">
          <circle r="6" fill="#f2c14e" />
        </marker>
      </defs>
      <ellipse className="bt-ground" cx="0" cy="150" rx="92" ry="13" fill="#183d2e" />
      <g className="bt-hover">
        <g className="bt-fx bt-fx-think">
          {[-118, -94, -70].map((cx) => <circle key={cx} className="bt-dot" cx={cx} cy="-124" r="7" fill="#f5ecdc" />)}
        </g>
        <g className="bt-fx bt-fx-laundry" fill="none" stroke="#f5ecdc" strokeWidth="3">
          <circle className="bt-bubble" cx="-70" cy="40" r="12" />
          <circle className="bt-bubble" cx="80" cy="20" r="8" />
          <circle className="bt-bubble" cx="-20" cy="-60" r="10" />
        </g>
        <g className="bt-fx bt-fx-present">
          <path className="bt-spark" d={`M178 -108 ${SPARK}`} fill="#f2c14e" />
        </g>
        <g className="bt-pose">
          <circle cx="10" cy="14" r="100" fill="#183d2e" opacity=".35" />
          <circle r="100" fill="#e8dcc8" />
          <circle r="89" fill="#f5ecdc" />
          <circle r="89" fill="none" stroke="#d9cbb4" strokeWidth="6" />
          <g fill="#cfc3ad" stroke="#b9ad97" strokeWidth="3">
            <circle cx="-26" cy="30" r="11" /><circle cx="26" cy="30" r="11" />
          </g>
          <g className="bt-eyes">
            <g className="bt-open">
              <g className="bt-eye"><circle cx="-26" cy="-22" r="13" fill="#141615" /><circle cx="-30" cy="-26" r="3" fill="#f5ecdc" opacity=".35" /></g>
              <g className="bt-eye"><circle cx="26" cy="-22" r="13" fill="#141615" /><circle cx="22" cy="-26" r="3" fill="#f5ecdc" opacity=".35" /></g>
            </g>
            <g className="bt-happy" fill="none" stroke="#141615" strokeWidth="7" strokeLinecap="round">
              <path d="M-38 -18 Q-26 -34 -14 -18" /><path d="M14 -18 Q26 -34 38 -18" />
            </g>
            <g className="bt-closed" fill="none" stroke="#141615" strokeWidth="6" strokeLinecap="round">
              <path d="M-38 -20 Q-26 -12 -14 -20" /><path d="M14 -20 Q26 -12 38 -20" />
            </g>
          </g>
          <path d="M-18 6 Q0 18 18 6" fill="none" stroke="#f2c14e" strokeWidth="9" strokeLinecap="round" />
          <g className="bt-tailwrap">
            <path className="bt-tail" fill="none" stroke="#f2c14e" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" markerEnd={`url(#${knot})`} />
          </g>
        </g>
        <g className="bt-fx bt-fx-approved">
          <path className="bt-spark" d={`M-128 -96 ${SPARK}`} fill="#f2c14e" />
          <path className="bt-spark" d="M124 -40 l4 -10 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4z" fill="#f5ecdc" />
        </g>
      </g>
    </svg>
  );
}

/** Says hey once, then settles into idle. For the first thing you see on a screen. */
export function BoutonHello({ size, className, after = "idle" }: { size?: number; className?: string; after?: BoutonState }) {
  const [state, setState] = useState<BoutonState>("hey");
  useEffect(() => {
    const t = setTimeout(() => setState(after), 2200);
    return () => clearTimeout(t);
  }, [after]);
  return <Bouton state={state} size={size} className={className} />;
}

/**
 * bouton as a floating helper (styles in bouton.css): "center" takes the middle of the screen and dims
 * the rest, "perch" hovers off to the side. Moving between spots is a spring flight. `say` is a short
 * speech bubble ("Checking an outfit"), or nothing.
 */
export function BoutonStage({ state, spot, say, heroAt }: {
  state: BoutonState;
  /** hero = the big greeting spot on the empty chat, at `heroAt` (viewport px, set by the page). */
  spot: "hero" | "center" | "perch";
  say?: string | null;
  heroAt?: { x: number; y: number } | null;
}) {
  const roam = useRoam(spot === "perch" && state === "idle");
  const at = spot === "center" ? CENTER : spot === "hero" ? HERO : ROAM_SPOTS[roam.index];
  const vars = heroAt ? ({ "--hero-x": `${heroAt.x}px`, "--hero-y": `${heroAt.y}px` } as React.CSSProperties) : undefined;
  return (
    <>
      <div className="bt-scrim" data-on={spot === "center"} aria-hidden="true" />
      <div className="bt-stage" style={vars} data-spot={at.name} data-side={at.side}
        data-roaming={spot === "perch" && roam.flying} data-heading={roam.heading}>
        <div className="bt-wander">
          <div className="bt-lean"><Bouton state={state} /></div>
        </div>
        {say && <p key={say} className="bt-say" role="status">{say}</p>}
      </div>
    </>
  );
}

/** Where he can hang out (positions per screen size in bouton.css). The first one is home. */
const ROAM_SPOTS = [
  { name: "perch", side: "right" },
  { name: "roam-a", side: "left" },
  { name: "roam-b", side: "right" },
  { name: "roam-c", side: "left" },
] as const;
const CENTER = { name: "center", side: undefined } as const;
const HERO = { name: "hero", side: undefined } as const;

/** While `active`, picks a new spot every 7 to 13 s. Stays put when not active or motion is reduced. */
function useRoam(active: boolean) {
  const [index, setIndex] = useState(0);
  const [flying, setFlying] = useState(false);
  const [heading, setHeading] = useState<"left" | "right">("left");
  useEffect(() => {
    if (!active || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => {
      const options = ROAM_SPOTS.map((_, n) => n).filter((n) => n !== index);
      const to = options[Math.floor(Math.random() * options.length)];
      setHeading(ROAM_SPOTS[to].side);
      setIndex(to);
      setFlying(true);
    }, 7000 + Math.random() * 6000);
    return () => clearTimeout(t);
  }, [active, index]);
  // Landing is separate, so a flight always finishes even if he stops roaming mid-air.
  useEffect(() => {
    if (!flying) return;
    const t = setTimeout(() => setFlying(false), 2200);
    return () => clearTimeout(t);
  }, [flying]);
  return { index, flying, heading };
}

/** bouton's still face, for the logo and other tiny spots. No motion. */
export function BoutonFace({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="-104 -104 208 208" width={size} height={size} className={className} aria-hidden="true">
      <circle r="100" fill="#e8dcc8" />
      <circle r="88" fill="#f5ecdc" />
      <circle cx="-28" cy="-20" r="17" fill="#141615" />
      <circle cx="28" cy="-20" r="17" fill="#141615" />
      <path d="M-24 18 Q0 36 24 18" fill="none" stroke="#f2c14e" strokeWidth="16" strokeLinecap="round" />
    </svg>
  );
}

/** Other components call this to make bouton celebrate (rating "good", "Wearing this"). */
export const celebrate = () => window.dispatchEvent(new Event("bouton:approved"));
