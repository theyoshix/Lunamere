// The apps' own effects in the room, each in the spirit of the app's own
// look, written for the hub (none of the apps' code):
//
// - hexShield, Notepad Omega: a hex energy lattice. The card projects it
//   outward; its cell rims glow brighter toward their edges, rings pulse
//   out, three emitter nodes circle the card and pull the rims toward
//   magenta, the odd cell sparks. Going out, cells drop out one by one.
//   Launching, it tessellates over the window, flares, and breaks up.
//
// - ink, Inkwell: ink blooming out from under the card into dark water,
//   with a feathered edge, slow clouds, and an oil-on-water sheen along
//   their ridges. Going out, the ink thins to wisps and clears. Launching, a
//   drop of ink floods the window and clears.
//
// - hearth, Hestia: the warmth of a fire around the card, deep red far out
//   and orange near it, with licks of flame in the rising heat and sparks
//   drifting up and flickering out. Going out, the flames sink and the glow
//   cools. Launching, the fire flares up across the window and dies down.
//
// Each shader gets the uniforms in fieldShader.ts; reveal, level and flash
// are driven by the timings below.
import type { RoomEffect } from './ambient'

export interface EffectSpec {
  fragment: string
  room: {
    /** How fast it spreads from the card, CSS px per second. */
    wave: number
    /** Where it has faded to nothing, CSS px from the card. */
    reach: number
    fadeInS: number
    /** Time to go out entirely once the card is left. */
    fadeOutS: number
  }
  /** The launch at t seconds, given the distance from the card to the farthest corner. */
  launch(t: number, far: number): { reveal: number; level: number; flash: number }
}

const HEX = `
const float CELL = 30.0;
const vec2 S = vec2(1.0, 1.7320508);


// Nearest hex: xy is the offset from its centre, zw its id.
vec4 hexCoords(vec2 uv) {
  vec4 hc = floor(vec4(uv, uv - vec2(0.5, 1.0)) / S.xyxy) + 0.5;
  vec4 h = vec4(uv - hc.xy * S, uv - (hc.zw + 0.5) * S);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hc.xy) : vec4(h.zw, hc.zw + 0.5);
}
// 0 at a hex's centre, 0.5 on its edge.
float hexEdge(vec2 p) { p = abs(p); return max(dot(p, S * 0.5), p.x); }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  vec2 uv = px / CELL;
  // A slow flow through the field, so the lattice breathes.
  uv += 0.06 * vec2(sin(uv.y * 0.45 + uTime * 0.7), cos(uv.x * 0.4 - uTime * 0.55));
  vec4 h = hexCoords(uv);
  vec2 id = h.zw;
  vec2 centre = (uv - h.xy) * CELL;
  float edge = hexEdge(h.xy) * 2.0;
  float r = hash(id);
  float d = boxDist(centre);

  // The wave lights each cell as it passes, a little staggered.
  float lit = smoothstep(0.0, 50.0, uReveal - d - r * 36.0);
  float front = exp(-abs(uReveal - d) / 34.0) * step(1.0, uReveal);
  // Strongest at the card, fading out by uReach.
  float fall = exp(-d / (uReach * 0.38)) * (1.0 - smoothstep(uReach * 0.7, uReach, d));
  float alive = smoothstep(r, r + 0.12, uLevel * 1.12);

  // Rings of energy leaving the card.
  float ring = pow(0.5 + 0.5 * sin(d * 0.016 - uTime * 2.2), 12.0);
  // Emitter nodes circling it.
  float node = 0.0;
  for (int i = 0; i < 3; i++) {
    float a = uTime * 0.21 + float(i) * 2.0944;
    float rad = 150.0 + 50.0 * sin(uTime * 0.6 + float(i) * 1.7);
    vec2 np = uBox.xy + vec2(cos(a) * (uBox.z + rad), sin(a) * (uBox.w + rad * 0.7));
    node += exp(-length(centre - np) / 80.0);
  }
  node = clamp(node, 0.0, 1.0);
  float spark = step(0.993, hash(id + floor(uTime * 6.0)));
  // Each cell's own slow charge, so the lattice isn't uniform.
  float charge = pow(0.5 + 0.5 * sin(uTime * 1.1 + r * 6.2831), 8.0);

  float rim = smoothstep(0.80, 0.96, edge) * (1.0 - 0.6 * smoothstep(0.96, 1.0, edge));
  float fresnel = edge * edge * edge * edge;
  vec3 rimCol = mix(uA, uB, node);

  vec3 col = rimCol * (rim * 0.6 + fresnel * (0.1 + 0.35 * charge));
  col += uA * fresnel * ring * 0.45;
  col += rimCol * node * fresnel * 0.35;
  col += uC * front * (0.25 + rim * 0.9);
  col += mix(uA, vec3(1.0), 0.6) * spark * fresnel * 0.7;
  col *= fall;
  col += mix(uA, vec3(1.0), 0.4) * uFlash * (0.25 + 0.75 * fresnel);
  col *= lit * alive;
  gl_FragColor = vec4(col, 1.0);
}
`

const INK = `
void main() {
  vec2 p = pagePx();
  float d = boxDist(p);

  // Slow clouds: noise warped by noise, drifting.
  vec2 q = p / 360.0;
  float t = uTime * 0.045;
  vec2 w1 = vec2(fbm(q + vec2(0.0, t)), fbm(q + vec2(5.2, 1.3) - t));
  vec2 w2 = vec2(fbm(q + 2.4 * w1 + vec2(1.7, 9.2) + t * 0.6), fbm(q + 2.4 * w1 + vec2(8.3, 2.8) - t * 0.4));
  float dens = fbm(q + 2.1 * w2);

  // The bloom: ink reaches out from under the card, its edge feathered.
  float feather = (fbm(p / 80.0 + w1 * 2.0) - 0.5) * 1.1;
  float front = uReveal * (1.0 + feather);
  float body = smoothstep(front, front - 140.0, d);
  float near = exp(-d / (uReach * 0.42));
  float field = (dens + 0.3 * near) * body;

  // Going out, the threshold rises: thick ink thins to wisps, then clears.
  float thin = (1.0 - uLevel) * 0.5;
  float ink = smoothstep(0.5 + thin, 0.86 + thin, field);
  float ridge = pow(clamp(1.0 - abs(field - (0.6 + thin)) / 0.06, 0.0, 1.0), 2.0);

  // Thin-film colours, as oil on water, leaning to moonlight silver.
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (field * 2.3 + w2.x * 0.8 + t + vec3(0.0, 0.33, 0.67)));
  // Only a hint of the film's colours: the full rainbow strays to yellow-green.
  vec3 sheen = mix(uB, film * vec3(0.9, 0.7, 1.0), 0.22);
  // The ink itself: violet into garnet.
  vec3 inkCol = mix(uC, uA, smoothstep(0.35, 0.75, w2.y));

  vec3 col = inkCol * ink * 0.5 + sheen * ridge * (0.45 + uFlash);
  col += sheen * uFlash * ink * 0.35;
  col *= 1.0 - smoothstep(uReach * 0.7, uReach, d);
  col *= smoothstep(0.0, 0.15, uLevel);
  gl_FragColor = vec4(col, 1.0);
}
`

const HEARTH = `
void main() {
  vec2 p = pagePx();
  float d = boxDist(p);
  float t = uTime;

  // Heat rising: noise that drifts up the window, bent by more noise.
  vec2 q = p / 210.0 + vec2(0.0, t * 0.32);
  float heat = fbm(q + vec2(0.9 * fbm(q * 1.6 + t * 0.07), 0.0));

  // Warmth spreads from the card, a little further above it: heat rises.
  float above = clamp((uBox.y - p.y) / 500.0, -1.0, 1.0);
  float near = exp(-d / (uReach * (0.34 + 0.08 * above)));
  float body = smoothstep(uReveal, uReveal - 170.0, d);
  float flicker = 0.86 + 0.14 * noise(vec2(t * 3.3, 1.7));

  // Licks of flame where the heat runs hot; going out, they sink away.
  float tongue = smoothstep(0.56, 0.86, heat + near * 0.38 - (1.0 - uLevel) * 0.45);

  // Sparks: one in a few cells, carried up and swaying, flickering out.
  vec2 sp = p / 44.0 + vec2(0.0, t * 1.5);
  vec2 id = floor(sp);
  float r = hash(id);
  vec2 off = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
  off.x += 0.18 * sin(t * 1.9 + r * 6.2831);
  float spark = step(0.85, r) * exp(-length(fract(sp) - 0.5 - off * 0.6) * 17.0);
  spark *= 0.55 + 0.45 * sin(t * 5.0 + r * 40.0);

  vec3 warm = mix(uC, uB, clamp(near * 1.5, 0.0, 1.0));
  vec3 col = warm * near * 0.38 * flicker;
  col += mix(uB, uA, tongue) * tongue * near * 0.42;
  col += mix(uA, vec3(1.0, 0.95, 0.8), 0.45) * spark * (0.35 + near);
  col += mix(uA, vec3(1.0, 0.9, 0.7), 0.3) * uFlash * (0.3 + 0.7 * heat);
  col *= body;
  col *= 1.0 - smoothstep(uReach * 0.7, uReach, d);
  col *= smoothstep(0.0, 0.2, uLevel);
  gl_FragColor = vec4(col, 1.0);
}
`

const easeOut = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3

export const EFFECTS: Record<RoomEffect, EffectSpec> = {
  hexShield: {
    fragment: HEX,
    room: { wave: 900, reach: 720, fadeInS: 0.25, fadeOutS: 0.7 },
    launch(t, far) {
      const wave = 2400
      const covered = far / wave + 0.12
      const breakFrom = covered + 0.11
      const flare = Math.max(0, 1 - Math.abs(t - covered) / 0.22)
      return {
        reveal: t * wave,
        level: t < breakFrom ? 1 : Math.max(0, 1 - (t - breakFrom) / 0.5),
        flash: flare * flare * 0.9,
      }
    },
  },
  ink: {
    fragment: INK,
    room: { wave: 520, reach: 760, fadeInS: 0.35, fadeOutS: 0.9 },
    launch(t, far) {
      // The drop spreads fast, then slows as it reaches the corners.
      const spread = 0.75
      const flare = Math.max(0, 1 - Math.abs(t - spread * 0.8) / 0.3)
      return {
        reveal: (far + 200) * 1.3 * easeOut(t / spread),
        level: t < spread ? 1 : Math.max(0, 1 - (t - spread) / 0.6),
        flash: flare * flare * 0.7,
      }
    },
  },
  hearth: {
    fragment: HEARTH,
    room: { wave: 640, reach: 740, fadeInS: 0.3, fadeOutS: 0.85 },
    launch(t, far) {
      // The fire catches and roars up, then settles back to embers.
      const catchS = 0.6
      const flare = Math.max(0, 1 - Math.abs(t - catchS * 0.75) / 0.32)
      return {
        reveal: (far + 200) * 1.25 * easeOut(t / catchS),
        level: t < catchS + 0.1 ? 1 : Math.max(0, 1 - (t - catchS - 0.1) / 0.65),
        flash: flare * flare * 0.8,
      }
    },
  },
}

export const FRAGMENTS = Object.fromEntries(
  Object.entries(EFFECTS).map(([k, v]) => [k, v.fragment]),
) as Record<RoomEffect, string>
