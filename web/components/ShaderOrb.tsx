'use client'

import { useEffect, useRef } from 'react'

const VERT = `
attribute vec4 a_position;
void main() { gl_Position = a_position; }
`

const FRAG = `
precision mediump float;
uniform float u_time;
uniform float u_intensity;
uniform vec2 u_resolution;

// --- Noise helpers ---
float hash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 43.21);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i),               hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0,1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

// 4-octave FBM
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p  = p * 2.1 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - u_resolution * 0.5) / (min(u_resolution.x, u_resolution.y) * 0.5);
  float r  = length(uv);

  // Sphere mask — soft circular boundary
  float sphere = smoothstep(1.0, 0.5, r);
  if (sphere < 0.001) { gl_FragColor = vec4(0.0); return; }

  // Animation speed scales with intensity (idle slow, active fast)
  float t = u_time * (0.10 + u_intensity * 0.32);

  // --- Domain warping (2 passes) — this is what makes it fluid/organic ---
  vec2 q;
  q.x = fbm(uv * 1.6 + t * 0.80);
  q.y = fbm(uv * 1.6 + vec2(5.2, 1.3) + t * 0.72);

  vec2 p;
  p.x = fbm(uv * 1.4 + 0.85 * q + vec2(1.7, 9.2) + t * 0.55);
  p.y = fbm(uv * 1.4 + 0.85 * q + vec2(8.3, 2.8) + t * 0.48);

  float f = fbm(uv * 1.1 + 0.75 * p + t * 0.35);

  // --- Color palette (Morning Brief: amber → orange → coral → pink) ---
  vec3 c0 = vec3(0.06, 0.03, 0.01);   // near-black warm core
  vec3 c1 = vec3(0.55, 0.12, 0.04);   // deep burnt orange
  vec3 c2 = vec3(0.98, 0.50, 0.08);   // vivid orange (accent)
  vec3 c3 = vec3(0.95, 0.25, 0.55);   // hot pink/coral highlight
  vec3 c4 = vec3(0.15, 0.55, 0.85);   // cool teal (contrast, depth)

  float f2 = f * f;
  vec3 col = mix(c0, c1, f);
  col      = mix(col, c2, clamp(f2 * 2.2, 0.0, 1.0));
  col      = mix(col, c3, clamp(f2 * f * 4.5 - 1.8, 0.0, 1.0));
  // Teal bleeds in at the dark valleys for depth (like ChatGPT's cool tones)
  col      = mix(col, c4 * 0.5, (1.0 - f) * (1.0 - f) * 0.28 * sphere);

  // Bright inner glow at centre (the "lit from within" look)
  float glow = smoothstep(0.85, 0.0, r);
  col += vec3(1.0, 0.72, 0.28) * glow * 0.55 * f;

  // Subtle specular highlight (top-left)
  vec2 specUV = uv - vec2(-0.22, 0.28);
  col += vec3(1.0, 0.9, 0.8) * exp(-dot(specUV, specUV) * 5.0) * 0.18 * sphere;

  // Edge vignette so it reads as a sphere
  col *= sphere;

  // Alpha — idle clearly glows, active is full
  float alpha = sphere * (0.92 + 0.08 * f);
  alpha *= 0.72 + u_intensity * 0.28;

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`

interface Props {
  active: boolean
  size?: number
}

export default function ShaderOrb({ active, size = 160 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const activeRef = useRef(active)
  const intensityRef = useRef(active ? 1.0 : 0.70)

  useEffect(() => { activeRef.current = active }, [active])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false })
    if (!gl) return

    function compile(type: number, src: string) {
      const s = gl!.createShader(type)!
      gl!.shaderSource(s, src)
      gl!.compileShader(s)
      return s
    }

    const prog = gl.createProgram()!
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW)
    const pos = gl.getAttribLocation(prog, 'a_position')
    gl.enableVertexAttribArray(pos)
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

    const uTime = gl.getUniformLocation(prog, 'u_time')
    const uIntensity = gl.getUniformLocation(prog, 'u_intensity')
    const uRes = gl.getUniformLocation(prog, 'u_resolution')

    const start = performance.now()
    let raf: number

    function frame() {
      if (!gl) return
      const t = (performance.now() - start) / 1000
      const target = activeRef.current ? 1.0 : 0.70
      intensityRef.current += (target - intensityRef.current) * 0.04

      gl.viewport(0, 0, canvas!.width, canvas!.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(uTime, t)
      gl.uniform1f(uIntensity, intensityRef.current)
      gl.uniform2f(uRes, canvas!.width, canvas!.height)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      raf = requestAnimationFrame(frame)
    }

    frame()
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <canvas
      ref={canvasRef}
      width={size * 2}
      height={size * 2}
      style={{ width: size, height: size }}
    />
  )
}
