import * as THREE from 'three'
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { makeGlowTexture } from '../texture/textures'
const MAP_SIZE = 100

/** 水墨涟漪：地图底缘 3 圈极淡石青水波。复制自 useGuangxiMap3d.js:147 */
export function makeInkRippleGroup({ radii = [46, 55, 64], color = '#4a7c8e', z = -3.8 }: { radii?: number[]; color?: string; z?: number } = {}): THREE.Group {
  const group = new THREE.Group()
  group.position.set(0, -3, z)
  radii.forEach((base, i) => {
    const pts: THREE.Vector3[] = []
    for (let j = 0; j < 200; j++) {
      const a = (j / 200) * Math.PI * 2
      const wobble = Math.sin(a * 3 + i * 1.9) * (1.2 + i * 0.5) + Math.sin(a * 5 - i * 0.7) * 0.6
      const r = base + wobble
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.92, 0))
    }
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.1 - i * 0.025, depthWrite: false, fog: false }))
    line.position.z = -i * 0.3
    group.add(line)
  })
  return group
}

/** 扩散波纹：三圈相位错开。合并自省/城 buildGroundFx 与屏 buildRipple */
export function buildRipple({ count = 3, color = '#27d8ff', opacity = 0.4, z = -0.9 }: { count?: number; color?: string; opacity?: number; z?: number } = {}): { group: THREE.Group; rings: THREE.Mesh[] } {
  const group = new THREE.Group()
  const rings: THREE.Mesh[] = []
  for (let i = 0; i < count; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.16, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }))
    ring.position.z = z
    ring.userData.phase = i / count
    rings.push(ring)
    group.add(ring)
  }
  return { group, rings }
}

/** 旋转虚线光圈。复制自 useGuangxiScreen.js:200 */
export function buildDashLoops({ radii = [46, 56], color = '#3a3a34', dashSize = 3.2, gapSize = 2.2, opacity = 0.3 }: { radii?: number[]; color?: string; dashSize?: number; gapSize?: number; opacity?: number } = {}): { group: THREE.Group; loops: THREE.Line[] } {
  const group = new THREE.Group()
  const loops = radii.map((radius, i) => {
    const loop = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.EllipseCurve(0, 0, radius, radius * 0.96).getPoints(160)), new THREE.LineDashedMaterial({ color: new THREE.Color(color), dashSize, gapSize, transparent: true, opacity: opacity - i * 0.1 }))
    loop.computeLineDistances()
    loop.position.z = -1.2 - i * 0.6
    group.add(loop)
    return loop
  })
  return { group, loops }
}

/** 漂浮粒子：三省参数化合并。省 685 / 城 339 / 屏 340 */
export function buildParticles({ count = 500, size = 1.1, opacity = 0.85, rangeX = 1.4, rangeY = 1.2, zMin = 2, zMax = 14, glowInner = 'rgba(230,225,210,0.9)' }: { count?: number; size?: number; opacity?: number; rangeX?: number; rangeY?: number; zMin?: number; zMax?: number; glowInner?: string } = {}): THREE.Points {
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * MAP_SIZE * rangeX
    positions[i * 3 + 1] = (Math.random() - 0.5) * MAP_SIZE * rangeY
    positions[i * 3 + 2] = zMin + Math.random() * (zMax - zMin)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  return new THREE.Points(geometry, new THREE.PointsMaterial({ size, map: makeGlowTexture(glowInner), transparent: true, opacity, depthWrite: false, blending: THREE.NormalBlending, color: new THREE.Color('#d6d1c4') }))
}

interface BeamItem { x: number; y: number; height: number; name?: string; id?: string }

/** 光柱：三省参数化合并。省 602 / 城 168 / 屏 244 */
export function buildBeams({ items, cBottom, cTop, radiusTop = 0.14, radiusBottom = 0.3, baseOpacity = 0.04, topOpacity = 0.32, glow, hitRadius, hitZ = 1.2, label }: {
  items: BeamItem[]; cBottom: string; cTop: string
  radiusTop?: number; radiusBottom?: number; baseOpacity?: number; topOpacity?: number
  glow?: { texture: THREE.Texture; scale: number; visible?: boolean; baseZ?: number; zOffset?: number }
  hitRadius?: number; hitZ?: number
  label?: { className: string; color?: string; baseZ?: number; offsetZ?: number }
}): { group: THREE.Group; hits: THREE.InstancedMesh | null; items: BeamItem[] } {
  const group = new THREE.Group()
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
    uniforms: { cBottom: { value: new THREE.Color(cBottom) }, cTop: { value: new THREE.Color(cTop) }, uBase: { value: baseOpacity }, uTop: { value: topOpacity } },
    vertexShader: 'varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 cBottom; uniform vec3 cTop; uniform float uBase; uniform float uTop; varying float vY; void main() { gl_FragColor = vec4(mix(cBottom, cTop, pow(vY, 0.7)), uBase + (1.0 - vY) * uTop); }',
  })
  const hits = hitRadius && items.length ? new THREE.InstancedMesh(new THREE.SphereGeometry(hitRadius, 12, 12), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), items.length) : null
  items.forEach((item, index) => {
    const beam = new THREE.Group()
    beam.position.set(item.x, item.y, 0)
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, item.height, 12, 1, true), material)
    cylinder.rotation.x = Math.PI / 2
    cylinder.position.z = item.height / 2
    beam.add(cylinder)
    if (glow) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow.texture, transparent: true, depthWrite: false, blending: THREE.NormalBlending }))
      sprite.scale.setScalar(glow.scale)
      sprite.position.z = (glow.baseZ ?? 0) + item.height + (glow.zOffset ?? 0.7)
      sprite.visible = glow.visible ?? true
      beam.add(sprite)
    }
    if (label) {
      const element = document.createElement('div')
      element.className = label.className
      if (label.color) element.style.setProperty('--spot-color', label.color)
      element.textContent = item.name ?? ''
      const object = new CSS2DObject(element)
      object.position.set(item.x, item.y, (label.baseZ ?? 0) + item.height + (label.offsetZ ?? 1.1))
      group.add(object)
    }
    if (hits) hits.setMatrixAt(index, new THREE.Matrix4().makeTranslation(item.x, item.y, hitZ))
    beam.userData = { cityKey: item.name, item }
    group.add(beam)
  })
  if (hits) hits.instanceMatrix.needsUpdate = true
  return { group, hits, items }
}

/** 飞线：省/屏参数化合并。省 653 / 屏 297 */
export function buildFlights({ centers, hubName, flowTexture, z = 5, lift = 0.38, segments = 64, tubeRadius = 0.11, color = '#7f8781', opacity = 0.6, landing }: {
  centers: Array<{ name: string; x: number; y: number }>; hubName: string; flowTexture: THREE.Texture
  z?: number; lift?: number; segments?: number; tubeRadius?: number; color?: string; opacity?: number
  landing?: { color: string; inner?: number; outer?: number; opacity?: number }
}): THREE.Group {
  const group = new THREE.Group()
  const hub = centers.find((center) => center.name === hubName)
  if (!hub) return group
  const from = new THREE.Vector3(hub.x, hub.y, z)
  centers.forEach((center) => {
    if (center.name === hubName) return
    const to = new THREE.Vector3(center.x, center.y, z)
    const mid = from.clone().add(to).multiplyScalar(0.5)
    mid.z += from.distanceTo(to) * lift
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), segments, tubeRadius, 8, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), map: flowTexture, transparent: true, depthWrite: false, blending: THREE.NormalBlending, opacity })))
    if (landing) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(landing.inner ?? 0.5, landing.outer ?? 0.72, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(landing.color), transparent: true, opacity: landing.opacity ?? 0.2, side: THREE.DoubleSide, depthWrite: false }))
      ring.position.copy(to)
      group.add(ring)
    }
  })
  return group
}

/** CSS2D 标签：省/屏参数化合并。省 706 / 屏 361 */
export function buildLabels(items: Array<{ name: string; x: number; y: number; z: number; html?: string; className?: string }>, parent: THREE.Object3D): CSS2DObject[] {
  return items.map((item) => {
    const element = document.createElement('div')
    element.className = item.className ?? 'gx-map-label'
    if (item.html) element.innerHTML = item.html
    else element.textContent = item.name
    const object = new CSS2DObject(element)
    object.position.set(item.x, item.y, item.z)
    parent.add(object)
    return object
  })
}

/** 倒影：克隆 + z 镜像。复制自 useGuangxiScreen.js:180（城市版用 predicate 限定区县） */
export function buildReflection(source: THREE.Object3D, { color = '#8fb3a4', opacity = 0.05, predicate = (object: THREE.Object3D) => object instanceof THREE.Mesh }: { color?: string; opacity?: number; predicate?: (object: THREE.Object3D) => boolean } = {}): THREE.Group {
  const reflection = source.clone(true)
  reflection.scale.z = -1
  reflection.traverse((object) => {
    if (!predicate(object)) {
      object.visible = false
      return
    }
    if (object instanceof THREE.Mesh) object.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity, depthWrite: false })
  })
  const group = new THREE.Group()
  group.add(reflection)
  return group
}

/** 地面装饰：刻度/细圆/亮弧/光晕/波纹/水墨涟漪/接触阴影。合并自省 497 与城 261 */
export function buildGroundFx({ visible = true, tickColor = '#3a3a34', tickOpacity = 0.26, circleColor = '#333330', circleOpacity = 0.2, arcColor = '#4a4a42', arcOpacity = 0.3, glow, ripple, inkRipple, shadow }: {
  visible?: boolean; tickColor?: string; tickOpacity?: number; circleColor?: string; circleOpacity?: number; arcColor?: string; arcOpacity?: number
  glow?: { texture: THREE.Texture; color?: string; opacity?: number; visible?: boolean }
  ripple?: { color: string; opacity: number }
  inkRipple?: { radii?: number[]; color?: string; z?: number }
  shadow?: { texture: THREE.Texture; opacity?: number; width?: number; height?: number; x?: number; y?: number; z?: number }
} = {}): { group: THREE.Group; rings: THREE.Mesh[]; spin: Array<{ obj: THREE.Object3D; speed: number }> } {
  const group = new THREE.Group()
  group.visible = visible
  const tickPts: THREE.Vector3[] = []
  const R1 = 62
  for (let i = 0; i < 120; i++) {
    const angle = (i / 120) * Math.PI * 2
    const inner = R1 - (i % 10 === 0 ? 2.2 : 1.1)
    tickPts.push(new THREE.Vector3(Math.cos(angle) * inner, Math.sin(angle) * inner, 0))
    tickPts.push(new THREE.Vector3(Math.cos(angle) * R1, Math.sin(angle) * R1, 0))
  }
  const ticks = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPts), new THREE.LineBasicMaterial({ color: new THREE.Color(tickColor), transparent: true, opacity: tickOpacity }))
  ticks.position.z = -1.6
  group.add(ticks)
  const circle = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.EllipseCurve(0, 0, 68, 68).getPoints(180)), new THREE.LineBasicMaterial({ color: new THREE.Color(circleColor), transparent: true, opacity: circleOpacity }))
  circle.position.z = -1.6
  group.add(circle)
  const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.EllipseCurve(0, 0, 62, 62, 0, Math.PI * 0.5).getPoints(60)), new THREE.LineBasicMaterial({ color: new THREE.Color(arcColor), transparent: true, opacity: arcOpacity }))
  arc.position.z = -1.4
  group.add(arc)
  if (glow) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(118, 118), new THREE.MeshBasicMaterial({ map: glow.texture, color: glow.color ? new THREE.Color(glow.color) : undefined, transparent: true, opacity: glow.opacity ?? 1, blending: THREE.AdditiveBlending, depthWrite: false }))
    mesh.position.z = -2.2
    mesh.visible = glow.visible ?? true
    group.add(mesh)
  }
  const rippleResult = ripple ? buildRipple({ color: ripple.color, opacity: ripple.opacity, z: -0.9 }) : { group: new THREE.Group(), rings: [] as THREE.Mesh[] }
  group.add(rippleResult.group)
  if (inkRipple) group.add(makeInkRippleGroup(inkRipple))
  if (shadow) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(shadow.width ?? 116, shadow.height ?? 56), new THREE.MeshBasicMaterial({ map: shadow.texture, transparent: true, opacity: shadow.opacity ?? 0.5, depthWrite: false, fog: false }))
    plane.position.set(shadow.x ?? 0, shadow.y ?? -26, shadow.z ?? -4.05)
    group.add(plane)
  }
  return { group, rings: rippleResult.rings, spin: [{ obj: ticks, speed: 0.0011 }, { obj: arc, speed: -0.004 }] }
}
