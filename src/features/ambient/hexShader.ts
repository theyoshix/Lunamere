// Notepad Omega's room: a hex energy shield, written for the hub in the
// spirit of Omega's HexShield skin (none of its code). The card projects it:
// a wave lights the cells outward from the card's edges, brightest near the
// card and fading with distance. Cell rims glow brighter toward their edges,
// rings of energy pulse outward, three emitter nodes circle the card and pull
// the rims toward magenta, and a few cells spark at random. When the field
// goes out, cells drop out one by one instead of fading together.
//
// One full-window quad and one fragment shader; WebGL 1, which every WebView2
// has. The page draws nothing when no one asked for the shield.

export type RGB = [number, number, number]

export interface HexFrame {
  /** Seconds on the effect's own clock. */
  time: number
  /** The card, in CSS pixels: centre and half size. */
  box: { x: number; y: number; hw: number; hh: number }
  /** How far the lighting wave has travelled from the card, CSS px. */
  reveal: number
  /** Where the field has faded out, CSS px from the card. */
  reach: number
  /** 1: every cell alive. Toward 0: cells drop out. */
  level: number
  /** 0..1: every lit cell flares (the launch). */
  flash: number
  palette: [RGB, RGB, RGB]
}

export interface HexRenderer {
  /** Size the drawing buffer: the window, at this many pixels per CSS pixel. */
  resize(width: number, height: number, scale: number): void
  draw(frame: HexFrame): void
  dispose(): void
}

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uScale;
uniform float uTime;
uniform vec4 uBox;
uniform float uReveal;
uniform float uReach;
uniform float uLevel;
uniform float uFlash;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;

const float CELL = 30.0;
const vec2 S = vec2(1.0, 1.7320508);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// Nearest hex: xy is the offset from its centre, zw its id.
vec4 hexCoords(vec2 uv) {
  vec4 hc = floor(vec4(uv, uv - vec2(0.5, 1.0)) / S.xyxy) + 0.5;
  vec4 h = vec4(uv - hc.xy * S, uv - (hc.zw + 0.5) * S);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hc.xy) : vec4(h.zw, hc.zw + 0.5);
}
// 0 at a hex's centre, 0.5 on its edge.
float hexEdge(vec2 p) { p = abs(p); return max(dot(p, S * 0.5), p.x); }
// Distance from the card's rectangle; 0 inside it.
float boxDist(vec2 p) { vec2 q = abs(p - uBox.xy) - uBox.zw; return max(length(max(q, 0.0)), 0.0); }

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

export function createHexRenderer(canvas: HTMLCanvasElement): HexRenderer | null {
  // Opaque black canvas, composited with mix-blend-mode: screen, so black adds nothing.
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('Hex shield shader:', gl.getShaderInfoLog(shader))
      return null
    }
    return shader
  }
  const vs = compile(gl.VERTEX_SHADER, VERTEX)
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT)
  if (!vs || !fs) return null
  const program = gl.createProgram()!
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Hex shield program:', gl.getProgramInfoLog(program))
    return null
  }
  gl.useProgram(program)

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(program, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

  const u = (name: string) => gl.getUniformLocation(program, name)
  const uRes = u('uRes')
  const uScale = u('uScale')
  const uTime = u('uTime')
  const uBox = u('uBox')
  const uReveal = u('uReveal')
  const uReach = u('uReach')
  const uLevel = u('uLevel')
  const uFlash = u('uFlash')
  const uA = u('uA')
  const uB = u('uB')
  const uC = u('uC')

  let scale = 1
  return {
    resize(width, height, s) {
      scale = s
      canvas.width = Math.max(1, Math.round(width * s))
      canvas.height = Math.max(1, Math.round(height * s))
      gl.viewport(0, 0, canvas.width, canvas.height)
    },
    draw(f) {
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uScale, scale)
      gl.uniform1f(uTime, f.time)
      gl.uniform4f(uBox, f.box.x, f.box.y, f.box.hw, f.box.hh)
      gl.uniform1f(uReveal, f.reveal)
      gl.uniform1f(uReach, f.reach)
      gl.uniform1f(uLevel, f.level)
      gl.uniform1f(uFlash, f.flash)
      const [a, b, c] = f.palette.map((p) => p.map((v) => v / 255)) as [RGB, RGB, RGB]
      gl.uniform3f(uA, ...a)
      gl.uniform3f(uB, ...b)
      gl.uniform3f(uC, ...c)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      // Not loseContext(): the canvas keeps its context, and React may set
      // the effect up again on the same canvas (StrictMode does).
    },
  }
}

export function hexToRGB(hex: string): RGB {
  const v = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) as RGB
}

/**
 * Pixels per CSS pixel to draw at: the screen's, capped, and lowered while
 * frames run slow. The glow hides the softness.
 */
export function renderScale(slowness: number) {
  return Math.min(window.devicePixelRatio || 1, 1.5) * slowness
}

/** Tracks frame times and lowers the render scale after a run of slow frames. */
export function createGovernor() {
  let slow = 0
  let factor = 1
  return {
    get factor() {
      return factor
    },
    /** Returns true when the factor changed and the canvas should be resized. */
    frame(stepS: number) {
      slow = stepS > 0.024 ? slow + 1 : 0
      if (slow >= 12 && factor > 0.5) {
        factor = Math.max(0.5, factor * 0.8)
        slow = 0
        return true
      }
      return false
    },
  }
}

/** Frames are drawn at most this often, whatever the monitor's refresh rate. */
export const FRAME_MIN_MS = 1000 / 60 - 1
