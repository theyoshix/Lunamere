// The apps' own effects in the room, each in the spirit of the app's own
// look, written for the hub (none of the apps' code):
//
// - hexShield, Tenelux: a hex energy lattice. The card projects it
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
// - hologram, Nocturne: a projector on the floor throws the card into the
//   air, and an equalizer made of points of light plays around it, with an
//   orange spark at each bar's peak. Going out, the bars drop. Launching,
//   the light is drawn in to the card, as before a drop, and then bursts.
//
// - pond, the Vis Anima card: rings spreading over dark water from where
//   Lunaris has her feet, and two wisps, one for each app, circling the card.
//
// - threads, Vis Anima: a rig with nothing in it yet, joints tied with glowing
//   thread, drifting, lights running along it. Going out, the threads let go
//   one by one. Launching, it ties the whole window together and lets go.
//
// - afterimage, the Animation Studio: the card's last places, left behind it in
//   fading orange pixels, a frame at a time. Launching, the frames race out.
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

const HOLOGRAM = `
const float DOT = 11.0;

// A bar's height now, 0..1: slow swells, and a soft beat they all share.
float barHeight(float i, float side) {
  float s = i + side * 37.0;
  float swell = 0.5 + 0.5 * sin(s * 0.31 + uTime * 0.9) * sin(s * 0.117 - uTime * 0.53);
  float own = noise(vec2(s * 0.83, uTime * 1.5));
  float beat = exp(-fract(uTime * 1.25) * 3.2);
  return clamp(0.12 + 0.62 * swell * own + 0.34 * own * own + 0.12 * beat * own, 0.0, 1.0);
}

void main() {
  vec2 p = pagePx();
  float d = boxDist(p);

  // The grid of points, each worked out at its centre.
  vec2 id = floor((p - uBox.xy) / DOT);
  vec2 c = (id + 0.5) * DOT;
  vec2 q = abs(c) - uBox.zw;
  float dc = length(max(q, 0.0));

  // Which bar a point belongs to: a column above and below the card, a row
  // at its sides, and rays fanning out from its corners.
  float bar;
  float side;
  if (q.x <= 0.0) { bar = id.x; side = step(0.0, c.y); }
  else if (q.y <= 0.0) { bar = id.y; side = 2.0 + step(0.0, c.x); }
  else { bar = floor(atan(q.y, q.x) * 7.0); side = 4.0 + step(0.0, c.x) + 2.0 * step(0.0, c.y); }

  float tall = (26.0 + uReach * 0.44 * barHeight(bar, side)) * uLevel;
  float on = 1.0 - smoothstep(tall - DOT, tall, dc);
  float peak = exp(-pow((dc - tall - DOT * 0.6) / (DOT * 0.55), 2.0));

  float r = length(p - uBox.xy - c);
  float point = smoothstep(3.1, 1.3, r) + 0.28 * exp(-r * r / 14.0);
  // Points shimmer on their own; a scan band climbs through them all.
  float shimmer = 0.72 + 0.28 * sin(uTime * 2.1 + hash(id) * 6.2831);
  float scan = pow(0.5 + 0.5 * sin(p.y * 0.012 + uTime * 0.9), 10.0);
  float fall = exp(-dc / (uReach * 0.4));

  vec3 col = mix(uB, uA, fall) * on * point * shimmer * (0.42 + 0.35 * scan) * (0.35 + 0.65 * fall);
  col += uC * peak * point * 0.62 * uLevel;
  // The points that aren't lit, barely there.
  col += uB * point * 0.07 * fall;

  // The projector: from the middle of the floor to the foot of the card.
  vec2 lens = vec2(uRes.x * 0.5 / uScale, uRes.y / uScale + 8.0);
  float foot = uBox.y + uBox.w;
  float gap = lens.y - foot;
  if (gap > 12.0 && p.y > foot) {
    float k = clamp((p.y - foot) / gap, 0.0, 1.0);
    float w = mix(uBox.z, 5.0, k);
    float u = (p.x - mix(uBox.x, lens.x, k)) / w;
    float inside = 1.0 - smoothstep(0.86, 1.0, abs(u));
    float streaks = 0.55 + 0.45 * noise(vec2(u * 9.0, uTime * 0.35));
    col += mix(uB, uA, k) * inside * streaks * (0.1 + 0.3 * k * k);
  }

  // The light around it all, and the burst.
  col += uB * exp(-d / (uReach * 0.26)) * 0.16;
  float ring = exp(-pow((d - uReveal) / 60.0, 2.0)) * step(1.0, uReveal);
  col += mix(uA, uC, 0.35) * ring * uFlash * (0.25 + 1.1 * point);
  col += uA * uFlash * point * 0.35;

  col *= smoothstep(uReveal + 1.0, uReveal - 110.0, d);
  col *= 1.0 - smoothstep(uReach * 0.7, uReach, d);
  col *= smoothstep(0.0, 0.2, uLevel);
  gl_FragColor = vec4(col, 1.0);
}
`

const POND = `
// A wisp at a, and the light it trails.
vec3 wisp(vec2 p, float a, vec3 col) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float b = a - k * 0.085;
    vec2 at = uBox.xy + vec2(cos(b) * (uBox.z + 84.0), sin(b) * (uBox.w + 62.0) + 12.0 * sin(b * 3.0 + uTime));
    vec2 q = p - at;
    // The head is a flame: drawn out upward.
    if (i == 0) q.y *= q.y < 0.0 ? 0.62 : 1.15;
    float r = length(q);
    float size = 1.0 - k / 10.0;
    sum += col * exp(-r / (22.0 * size)) * size * size * 0.55;
    if (i == 0) sum += mix(col, vec3(1.0), 0.75) * exp(-r * r / 90.0) + col * exp(-r / 95.0) * 0.22;
  }
  return sum;
}

void main() {
  vec2 p = pagePx();
  float d = boxDist(p);

  // Rings on dark water, seen at a slant, from where her feet go in.
  vec2 q = (p - uBox.xy - vec2(uBox.z * 0.28, uBox.w * 0.78)) * vec2(1.0, 2.5);
  float r = length(q) + (fbm(p / 130.0 + uTime * 0.12) - 0.5) * 46.0;
  float rings = 0.0;
  for (int i = 0; i < 4; i++) {
    float age = fract(uTime / 7.0 + float(i) * 0.25);
    float w = (r - age * (uReach * 1.9)) / (6.0 + 26.0 * age);
    rings += exp(-w * w) * (1.0 - age) * (1.0 - age) * smoothstep(0.0, 0.08, age);
  }
  // Light caught in the surface: thin bright lines where two drifts meet.
  vec2 s = p / vec2(150.0, 62.0);
  float a1 = noise(s + vec2(uTime * 0.16, uTime * 0.08));
  float a2 = noise(s * 1.7 - vec2(uTime * 0.13, uTime * 0.1));
  float glint = pow(1.0 - abs(a1 - a2), 14.0);

  float near = exp(-d / (uReach * 0.42));
  vec3 col = uA * near * 0.16;
  col += mix(uA, uB, a2) * glint * near * 0.17;
  col += mix(uA, vec3(0.85, 0.95, 1.0), 0.45) * rings * (0.16 + 0.4 * near);
  col *= uLevel;
  // Two wisps, one for each app, going round behind the card.
  float turn = uTime * 0.55;
  col += (wisp(p, turn, uB) + wisp(p, turn + 3.1416, uC)) * smoothstep(0.0, 0.8, uLevel);
  col += mix(uA, vec3(1.0), 0.4) * uFlash * (0.3 + 0.7 * glint);
  col *= smoothstep(uReveal + 60.0, uReveal - 90.0, d);
  col *= 1.0 - smoothstep(uReach * 0.7, uReach, d);
  gl_FragColor = vec4(col, 1.0);
}
`

const THREADS = `
const float CELL = 128.0;

// Where a joint is now: each drifts about the middle of its own cell.
vec2 joint(vec2 id) {
  float r = hash(id);
  float s = hash(id + 17.3);
  return (id + 0.5 + 0.34 * vec2(sin(uTime * (0.35 + 0.3 * r) + r * 6.2831), cos(uTime * (0.3 + 0.3 * s) + s * 6.2831))) * CELL;
}

// A thread between two joints, with a light running along it.
vec2 thread(vec2 p, vec2 ia, vec2 ib, vec2 a, vec2 b) {
  float key = hash(ia + ib + 0.37);
  // Not every pair is tied; going out, they let go one by one.
  float tied = step(0.42, key) * smoothstep(key - 0.1, key, uLevel);
  // The same way along it from whichever cell it's drawn.
  if (ia.x + ia.y * 0.013 > ib.x + ib.y * 0.013) { vec2 c = a; a = b; b = c; }
  vec2 ba = b - a;
  float h = clamp(dot(p - a, ba) / dot(ba, ba), 0.0, 1.0);
  float d = length(p - a - ba * h);
  float line = smoothstep(1.7, 0.5, d) * 0.75 + exp(-d / 6.0) * 0.2;
  float run = fract(uTime * (0.16 + 0.14 * key) + key * 9.0) * 1.6 - 0.3;
  float light = exp(-pow((h - run) / 0.07, 2.0)) * exp(-d / 3.5);
  return vec2(line, light) * tied;
}

void main() {
  vec2 p = pagePx();
  float d = boxDist(p);
  // A slow wave through all of it, as a pose moving.
  p += 9.0 * vec2(sin(p.y / 170.0 + uTime * 0.6), cos(p.x / 210.0 - uTime * 0.5));
  vec2 id = floor(p / CELL);

  vec2 ids[9];
  vec2 at[9];
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    ids[i] = id + vec2(mod(k, 3.0) - 1.0, floor(k / 3.0) - 1.0);
    at[i] = joint(ids[i]);
  }
  vec2 lit = vec2(0.0);
  float dots = 0.0;
  float halo = 0.0;
  for (int i = 0; i < 9; i++) {
    if (i != 4) lit += thread(p, ids[4], ids[i], at[4], at[i]);
    float r = length(p - at[i]);
    dots += smoothstep(4.6, 3.2, r);
    halo += exp(-r / 13.0);
  }
  lit += thread(p, ids[1], ids[3], at[1], at[3]) + thread(p, ids[1], ids[5], at[1], at[5]);
  lit += thread(p, ids[7], ids[3], at[7], at[3]) + thread(p, ids[7], ids[5], at[7], at[5]);

  float near = exp(-d / (uReach * 0.4));
  float front = exp(-abs(uReveal - d) / 46.0) * step(1.0, uReveal);
  vec3 col = uA * lit.x * (0.5 + 0.6 * front);
  col += uC * lit.y * 1.3;
  col += mix(uC, vec3(1.0), 0.5) * dots * 0.9 + uA * halo * 0.28;
  col *= near * 0.85 + uFlash;
  col += uB * near * 0.3 + uA * near * near * 0.08;
  col += mix(uA, vec3(1.0), 0.3) * uFlash * 0.16;
  col *= smoothstep(uReveal + 30.0, uReveal - 70.0, d);
  col *= 1.0 - smoothstep(uReach * 0.7, uReach, d);
  col *= smoothstep(0.0, 0.2, uLevel);
  gl_FragColor = vec4(col, 1.0);
}
`

const AFTERIMAGE = `
const float DOT = 7.0;
// It all moves a frame at a time, as a sprite does.
const float FPS = 8.0;

// 0..1 in a fixed 4 x 4 order: shading by how many pixels are lit.
float dither(vec2 c) {
  vec2 a = mod(c, 2.0);
  vec2 b = mod(floor(c / 2.0), 2.0);
  return (4.0 * mod(a.x * 2.0 + a.y * 3.0, 4.0) + mod(b.x * 2.0 + b.y * 3.0, 4.0) + 0.5) / 16.0;
}

void main() {
  vec2 cell = floor(pagePx() / DOT);
  vec2 p = (cell + 0.5) * DOT;
  // Each pixel a little apart from the next.
  vec2 g = abs(fract(pagePx() / DOT) - 0.5);
  float pixel = smoothstep(0.5, 0.4, max(g.x, g.y));
  float d = boxDist(p);
  float beat = floor(uTime * FPS);
  float order = dither(cell);

  // The card's last places: outlines, each further out, later and fainter.
  vec3 col = vec3(0.0);
  for (int i = 1; i <= 8; i++) {
    float k = float(i);
    float then = (beat - k * 2.0) / FPS;
    vec2 off = vec2(sin(then * 1.5) * 15.0, cos(then * 1.1) * 9.0) * k;
    vec2 q = abs(p - uBox.xy - off) - uBox.zw - k * 10.0;
    float sd = max(q.x, q.y);
    float alive = smoothstep(k / 9.0 - 0.1, k / 9.0 + 0.1, uLevel * 1.15);
    float fade = pow(0.7, k) * alive;
    vec3 tint = mix(uA, uC, k / 9.0);
    // One of them lights up in turn, as the frames play through.
    float playing = step(abs(mod(beat, 12.0) - k), 0.5);
    col += tint * step(abs(sd), DOT * 0.6) * (fade * 0.8 + playing * 0.3 * alive);
    col += tint * step(sd, 0.0) * step(order, fade * 0.55) * 0.12;
  }
  // Loose pixels drifting up, and a few in the wisp's blue.
  vec2 up = cell + vec2(0.0, floor(uTime * FPS * 0.5));
  float r = hash(up);
  float spark = step(0.992, r) * (0.5 + 0.5 * step(0.5, hash(up + beat)));
  float near = exp(-d / (uReach * 0.34));
  col += mix(uA, uB, step(0.997, r)) * spark * near * 1.1;
  col += uA * near * step(order, near * 0.5) * 0.14;
  // The launch: frames racing out, and the pixels they fill.
  float front = 1.0 - clamp(abs(uReveal - d) / 150.0, 0.0, 1.0);
  col += mix(uA, vec3(1.0, 0.95, 0.85), 0.35) * uFlash * (step(order, front) * 0.9 + step(order, 0.35) * 0.25);

  col *= 0.25 + 0.75 * pixel;
  col *= step(d, uReveal);
  col *= 1.0 - smoothstep(uReach * 0.7, uReach, d);
  col *= smoothstep(0.0, 0.1, uLevel);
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
  hologram: {
    fragment: HOLOGRAM,
    room: { wave: 760, reach: 700, fadeInS: 0.28, fadeOutS: 0.7 },
    launch(t, far) {
      // Out a little way, drawn back in to the card, and then the drop.
      const drop = 0.42
      if (t < drop) {
        const k = t / drop
        return { reveal: 240 * Math.sin(Math.PI * k ** 0.6), level: 1, flash: 0.15 * k }
      }
      const s = t - drop
      return {
        reveal: (far + 200) * 1.2 * easeOut(s / 0.6),
        level: s < 0.45 ? 1 : Math.max(0, 1 - (s - 0.45) / 0.6),
        flash: Math.max(0, 1 - s / 0.65) ** 1.5 * 0.85,
      }
    },
  },
  pond: {
    fragment: POND,
    room: { wave: 560, reach: 760, fadeInS: 0.35, fadeOutS: 0.8 },
    launch(t, far) {
      const spread = 0.7
      const flare = Math.max(0, 1 - Math.abs(t - spread * 0.8) / 0.3)
      return {
        reveal: (far + 200) * 1.2 * easeOut(t / spread),
        level: t < spread ? 1 : Math.max(0, 1 - (t - spread) / 0.6),
        flash: flare * flare * 0.5,
      }
    },
  },
  threads: {
    fragment: THREADS,
    room: { wave: 820, reach: 740, fadeInS: 0.3, fadeOutS: 0.8 },
    launch(t, far) {
      // The rig runs out to the corners, lights up whole, and lets go.
      const spread = 0.6
      const flare = Math.max(0, 1 - Math.abs(t - spread) / 0.34)
      return {
        reveal: (far + 120) * 1.15 * easeOut(t / spread),
        level: t < spread + 0.12 ? 1 : Math.max(0, 1 - (t - spread - 0.12) / 0.6),
        flash: 0.35 * Math.min(1, t / 0.25) + flare * flare * 0.65,
      }
    },
  },
  afterimage: {
    fragment: AFTERIMAGE,
    room: { wave: 900, reach: 620, fadeInS: 0.2, fadeOutS: 0.7 },
    launch(t, far) {
      // A frame at a time here too.
      const s = Math.floor(t * 14) / 14
      const covered = 0.6
      return {
        reveal: 60 + (far + 200) * Math.min(1, s / covered),
        level: s < covered ? 1 : Math.max(0, 1 - (t - covered) / 0.45),
        flash: s < covered ? 0.9 : Math.max(0, 1 - (s - covered) / 0.4) * 0.9,
      }
    },
  },
}

export const FRAGMENTS = Object.fromEntries(
  Object.entries(EFFECTS).map(([k, v]) => [k, v.fragment]),
) as Record<RoomEffect, string>
