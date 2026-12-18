// The GL side of the apps' room effects (effects.ts has the effects
// themselves). One full-window triangle per effect, one fragment shader
// each, WebGL 1, which every WebView2 has. Several effects can be drawn into
// the same frame: they add up, so one app's effect can fade out while the
// next one's fades in.
import type { RoomEffect } from './ambient'

export type RGB = [number, number, number]

/** What every effect's shader is given each frame. */
export interface FieldFrame {
  /** Seconds on the effect's own clock. */
  time: number
  /** The card, in CSS pixels: centre and half size. */
  box: { x: number; y: number; hw: number; hh: number }
  /** How far the effect has spread from the card, CSS px. */
  reveal: number
  /** Where the effect has faded out, CSS px from the card. */
  reach: number
  /** 1: fully there. Toward 0: going out, in the effect's own way. */
  level: number
  /** 0..1: the launch's peak. */
  flash: number
  palette: [RGB, RGB, RGB]
}

export interface FieldRenderer {
  /** Size the drawing buffer: the window, at this many pixels per CSS pixel. */
  resize(width: number, height: number, scale: number): void
  /** Start a frame: clear to black. */
  clear(): void
  /** Add one effect to the frame. */
  draw(effect: RoomEffect, frame: FieldFrame): void
  dispose(): void
}

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

/** Uniforms and helpers every effect's fragment shader starts with. */
export const FIELD_HEADER = `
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

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
// This pixel in CSS px, from the window's top left.
vec2 pagePx() { return vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale; }
// Distance from the card's rectangle; 0 inside it.
float boxDist(vec2 p) { vec2 q = abs(p - uBox.xy) - uBox.zw; return length(max(q, 0.0)); }
`

interface Program {
  program: WebGLProgram
  shaders: WebGLShader[]
  u: Record<string, WebGLUniformLocation | null>
}

const UNIFORMS = ['uRes', 'uScale', 'uTime', 'uBox', 'uReveal', 'uReach', 'uLevel', 'uFlash', 'uA', 'uB', 'uC']

export function createFieldRenderer(
  canvas: HTMLCanvasElement,
  fragments: Record<RoomEffect, string>,
): FieldRenderer | null {
  // Opaque black canvas, composited with mix-blend-mode: screen, so black adds nothing.
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('Room effect shader:', gl.getShaderInfoLog(shader))
      return null
    }
    return shader
  }
  const link = (fragment: string): Program | null => {
    const vs = compile(gl.VERTEX_SHADER, VERTEX)
    const fs = compile(gl.FRAGMENT_SHADER, FIELD_HEADER + fragment)
    if (!vs || !fs) return null
    const program = gl.createProgram()!
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.bindAttribLocation(program, 0, 'aPos')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('Room effect program:', gl.getProgramInfoLog(program))
      return null
    }
    const u: Program['u'] = {}
    for (const name of UNIFORMS) u[name] = gl.getUniformLocation(program, name)
    return { program, shaders: [vs, fs], u }
  }

  const programs = {} as Record<RoomEffect, Program>
  for (const [effect, fragment] of Object.entries(fragments) as [RoomEffect, string][]) {
    const p = link(fragment)
    if (!p) return null
    programs[effect] = p
  }

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  gl.clearColor(0, 0, 0, 1)

  let scale = 1
  return {
    resize(width, height, s) {
      scale = s
      canvas.width = Math.max(1, Math.round(width * s))
      canvas.height = Math.max(1, Math.round(height * s))
      gl.viewport(0, 0, canvas.width, canvas.height)
    },
    clear() {
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    draw(effect, f) {
      const { program, u } = programs[effect]
      gl.useProgram(program)
      gl.uniform2f(u.uRes, canvas.width, canvas.height)
      gl.uniform1f(u.uScale, scale)
      gl.uniform1f(u.uTime, f.time)
      gl.uniform4f(u.uBox, f.box.x, f.box.y, f.box.hw, f.box.hh)
      gl.uniform1f(u.uReveal, f.reveal)
      gl.uniform1f(u.uReach, f.reach)
      gl.uniform1f(u.uLevel, f.level)
      gl.uniform1f(u.uFlash, f.flash)
      const [a, b, c] = f.palette.map((p) => p.map((v) => v / 255)) as [RGB, RGB, RGB]
      gl.uniform3f(u.uA, ...a)
      gl.uniform3f(u.uB, ...b)
      gl.uniform3f(u.uC, ...c)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      for (const { program, shaders } of Object.values(programs)) {
        gl.deleteProgram(program)
        shaders.forEach((s) => gl.deleteShader(s))
      }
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
