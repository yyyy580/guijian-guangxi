import * as THREE from 'three'

function canvas2d(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')
  return { canvas, ctx }
}

/** 程序化地形贴图：宣纸浅底 + 石绿/石青晕染 + 纤维噪点。复制自 useGuangxiMap3d.js:58 */
export function makeTerrainTexture({ base = '#dcebe0' }: { base?: string } = {}): THREE.CanvasTexture {
  const { canvas, ctx: g } = canvas2d(384, 384)
  const S = 384
  g.fillStyle = base
  g.fillRect(0, 0, S, S)
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * S
    const y = Math.random() * S
    const r = 30 + Math.random() * 90
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    const kind = Math.random()
    const col = kind > 0.62
      ? 'rgba(92,138,106,0.16)'
      : kind > 0.28
        ? 'rgba(74,124,142,0.1)'
        : 'rgba(43,43,43,0.03)'
    grad.addColorStop(0, col)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.beginPath()
    g.ellipse(x, y, r, r * (0.5 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 3200; i++) {
    const v = Math.random()
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.4)' : 'rgba(43,43,43,0.025)'
    g.fillRect(Math.random() * S, Math.random() * S, 1.6, 1.6)
  }
  g.strokeStyle = 'rgba(74,124,142,0.1)'
  g.lineWidth = 1
  for (let i = 0; i < 60; i++) {
    g.beginPath()
    const x = Math.random() * S
    const y = Math.random() * S
    g.arc(x, y, 8 + Math.random() * 26, Math.random() * 6, Math.random() * 6 + 1)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(0.02, 0.02)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 径向柔光贴图（暖白）：签名统一为省图/大屏两参兼容。复制自 useGuangxiMap3d.js:108 */
export function makeGlowTexture(
  inner = 'rgba(230,225,210,0.9)',
  outer = 'rgba(0,0,0,0)',
): THREE.CanvasTexture {
  const { canvas, ctx: g } = canvas2d(128, 128)
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, inner)
  grad.addColorStop(0.3, 'rgba(150,145,130,0.35)')
  grad.addColorStop(1, outer)
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 墨迹流光贴图：横向暗→亮→暗两段，RepeatWrapping 靠 offset 动画流动。复制自 useGuangxiMap3d.js:124 */
export function makeFlowTexture(): THREE.CanvasTexture {
  const { canvas, ctx: g } = canvas2d(256, 16)
  for (let i = 0; i < 2; i++) {
    const grad = g.createLinearGradient(i * 128, 0, i * 128 + 128, 0)
    grad.addColorStop(0, 'rgba(90,95,88,0)')
    grad.addColorStop(0.5, 'rgba(90,95,88,0.85)')
    grad.addColorStop(1, 'rgba(90,95,88,0)')
    g.fillStyle = grad
    g.fillRect(i * 128, 0, 128, 16)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.repeat.x = 2
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 侧壁材质：底略深、顶浅，顶棱压深墨线。复制自 useGuangxiMap3d.js:195 */
export function makeSideMaterial(
  depth: number,
  { cBottom = '#263a32', cTop = '#3b5247', cEdge = '#1f2b26' }: { cBottom?: string; cTop?: string; cEdge?: string } = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      uDepth: { value: depth },
      cBottom: { value: new THREE.Color(cBottom) },
      cTop: { value: new THREE.Color(cTop) },
      uEdge: { value: new THREE.Color(cEdge) },
    },
    vertexShader: /* glsl */`
      varying float vH;
      void main() {
        vH = position.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uDepth; uniform vec3 cBottom; uniform vec3 cTop; uniform vec3 uEdge;
      varying float vH;
      void main() {
        float t = clamp(vH / uDepth, 0.0, 1.0);
        vec3 col = mix(cBottom, cTop, pow(t, 0.75));
        col += uEdge * smoothstep(0.78, 1.0, t);
        gl_FragColor = vec4(col, 0.97);
      }`,
  })
}

/** 墨色接触阴影贴图：中心深、边缘渐隐。复制自 useGuangxiMap3d.js:177 */
export function makeInkShadowTexture(): THREE.CanvasTexture {
  const { canvas, ctx: g } = canvas2d(256, 256)
  const S = 256
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  grad.addColorStop(0, 'rgba(30, 32, 28, 0.5)')
  grad.addColorStop(0.55, 'rgba(30, 32, 28, 0.5)')
  grad.addColorStop(0.78, 'rgba(30, 32, 28, 0.4)')
  grad.addColorStop(0.92, 'rgba(30, 32, 28, 0.2)')
  grad.addColorStop(1, 'rgba(30, 32, 28, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, S, S)
  return new THREE.CanvasTexture(canvas)
}
