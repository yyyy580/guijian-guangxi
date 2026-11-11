/**
 * 城市三维地图 —— Three.js 版（视觉语言与首页省图完全一致）
 *
 * 结构：本 composable 负责全部 Three.js 生命周期，CityMap.vue 只管 HUD/景点清单 UI。
 *   1. 区县板块：d3-geo 投影 → 挤出凸台（顶面城市暗色 × 地形纹理、明度微错落）
 *      + 发光侧壁 shader（深底 → 城市色渐变）+ EdgesGeometry 城市色亮边
 *   2. 景点：细光柱（城市色 → 亮白）+ 顶端辉光 + 透明拾取球 + CSS2D 名称标签
 *   3. 氛围：青色透视网格地面、刻度弧环 + 旋转亮弧、底座光晕（城市色）、
 *      扩散波纹、漂浮粒子、倒影
 *   4. 交互：射线拾取——光柱/拾取球点击 → onPick(attraction)；区县 hover 整块提亮
 *   5. 后期：UnrealBloom 0.35/0.4/0.38（与首页同一收敛档）
 * 数据：/geojson/<city.id>.json（区县级，与省图数据同源——同样需过 normalizeRingWinding）
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { geoMercator } from 'd3-geo'
import gsap from 'gsap'
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { makeTerrainTexture, makeGlowTexture, makeSideMaterial, normalizeRingWinding } from './useGuangxiMap3d'
import { createLightingRig } from './useLighting'
import { createStatsPanel } from './useStatsPanel'

const MAP_SIZE = 100 // 城市边界 fitSize 后的平面尺寸（各市归一化，密度一致）
const DEPTH = 2.2    // 区县凸台厚度

/** mergeGeometries 前置处理：ExtrudeGeometry 本身 non-indexed，避免 toNonIndexed 警告 */
const toNI = (g) => (g.index ? g.toNonIndexed() : g)

export function useCityMap3d() {
  let scene, camera, renderer, labelRenderer, composer, controls, rafId = 0
  let mapRoot = null
  let statsPanel = null // dev-only 性能面板（FPS/draw calls）
  let lightingRig = null // 时间光照装置（applyTheme GSAP 过渡）
  let flyTween = null    // 景点飞行运镜（进行中时新点击先打断）
  const layers = {}        // { reflection, ringFx, ripple, beams, particles, beamInst }
  const beamMats = []      // 景点光柱 ShaderMaterial（夜晚发光倍率调节）
  const flowTextures = []
  const rippleRings = []
  const spinLoops = []     // 旋转部件：刻度环 / 亮弧
  const labelObjects = []  // CSS2D 景点名标签
  const disposables = new Set()
  const reg = (x) => (disposables.add(x), x)

  /** 墨卡托投影：经纬度 → 居中平面坐标（y 翻转为数学系） */
  function makeProjector(geojson) {
    const proj = geoMercator().fitSize([MAP_SIZE, MAP_SIZE], geojson)
    return ([lon, lat]) => {
      const [x, y] = proj([lon, lat])
      return [x - MAP_SIZE / 2, MAP_SIZE / 2 - y]
    }
  }

  /** 多边形（含洞）→ THREE.Shape */
  function polygonToShape(ring, project) {
    const shape = new THREE.Shape()
    ring[0].forEach(([lon, lat], i) => {
      const [x, y] = project([lon, lat])
      i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)
    })
    for (let h = 1; h < ring.length; h++) {
      const hole = new THREE.Path()
      ring[h].forEach(([lon, lat], i) => {
        const [x, y] = project([lon, lat])
        i === 0 ? hole.moveTo(x, y) : hole.lineTo(x, y)
      })
      shape.holes.push(hole)
    }
    return shape
  }

  // ---------- 区县板块：合批渲染（性能） ----------
  // 顶面合并为 1 个 Mesh（vertex colors 保留区县明度错落）+ 侧壁合并为 1 个 Mesh
  // （共享城市色 shader）+ 描边合并为 1 条 LineSegments：
  // 区县凸台 draw call 从 ~2N+1 降到 3，低端机帧率的关键削减项。
  // 让步记录：原"区县 hover 整块提亮"依赖逐区县独立材质，合批后不可行，已随合批移除。
  function splitExtrudeByGroups(geo) {
    // ExtrudeGeometry 为 non-indexed 三角序列，groups 按 materialIndex 分段（0=盖面 1=侧壁）
    const pos = geo.attributes.position.array
    const nor = geo.attributes.normal.array
    const uv = geo.attributes.uv.array
    return geo.groups.map((gr) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos.slice(gr.start * 3, (gr.start + gr.count) * 3), 3))
      g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(gr.start * 3, (gr.start + gr.count) * 3), 3))
      g.setAttribute('uv', new THREE.BufferAttribute(uv.slice(gr.start * 2, (gr.start + gr.count) * 2), 2))
      return { geo: g, mi: gr.materialIndex }
    })
  }

  function buildDistricts(geojson, project, city) {
    const terrain = reg(makeTerrainTexture())
    const cityColor = new THREE.Color(city.color)
    // 侧壁：很深的城市色底 → 城市色亮顶，棱线用城市色增亮（全省县共享 1 个材质）
    const sideMat = reg(makeSideMaterial(DEPTH, {
      cBottom: `#${cityColor.clone().multiplyScalar(0.18).getHexString()}`,
      cTop: `#${cityColor.clone().lerp(new THREE.Color('#eafcff'), 0.35).getHexString()}`,
      cEdge: cityColor.clone().lerp(new THREE.Color('#ffffff'), 0.4),
    }))
    const edgeColor = `#${cityColor.clone().lerp(new THREE.Color('#bff4ff'), 0.55).getHexString()}`

    // 顶面共享材质：vertex colors 承载区县明度错落（原 per-区县材质 L 微调搬进顶点色）
    const topMat = reg(new THREE.MeshPhongMaterial({
      color: new THREE.Color('#ffffff'),
      vertexColors: true,
      map: terrain, shininess: 30, specular: new THREE.Color('#1a6478'),
    }))

    const topParts = []
    const sideParts = []
    const edgeGeos = []

    geojson.features.forEach((f, idx) => {
      const name = f.properties.name || ''
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates

      // 区县明度错落（原 topMat 色差等价迁移）：HSL L 0.36 + (idx%4)*0.008
      const hsl = { h: 0, s: 0, l: 0 }
      cityColor.getHSL(hsl)
      const tint = new THREE.Color().setHSL(hsl.h, Math.min(hsl.s, 0.42), 0.36 + (idx % 4) * 0.008)

      polys.forEach((poly) => {
        const geo = new THREE.ExtrudeGeometry(polygonToShape(poly, project), {
          depth: DEPTH, bevelEnabled: false,
        })
        splitExtrudeByGroups(geo).forEach(({ geo: g, mi }) => {
          if (mi === 0) {
            // 顶面：注入区县色顶点色（每顶点同色）
            const n = g.attributes.position.count
            const colors = new Float32Array(n * 3)
            for (let i = 0; i < n; i++) {
              colors[i * 3] = tint.r; colors[i * 3 + 1] = tint.g; colors[i * 3 + 2] = tint.b
            }
            g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
            topParts.push(g)
          } else {
            sideParts.push(g)
          }
        })
        geo.dispose()

        edgeGeos.push(new THREE.EdgesGeometry(
          new THREE.ExtrudeGeometry(polygonToShape(poly, project), { depth: DEPTH, bevelEnabled: false }), 30))
      })
    })

    if (topParts.length) {
      const mergedTop = reg(mergeVertices(mergeGeometries(topParts.map(toNI), false)))
      topParts.forEach((g) => g.dispose())
      const topMesh = new THREE.Mesh(mergedTop, topMat)
      topMesh.userData.district = 'merged' // 倒影构建按该标记替换倒影材质
      mapRoot.add(topMesh)
    }
    if (sideParts.length) {
      const mergedSide = reg(mergeGeometries(sideParts.map(toNI), false))
      sideParts.forEach((g) => g.dispose())
      mapRoot.add(new THREE.Mesh(mergedSide, sideMat))
    }
    if (edgeGeos.length) {
      const mergedEdges = reg(mergeGeometries(edgeGeos.map(toNI), false))
      edgeGeos.forEach((g) => g.dispose())
      mapRoot.add(new THREE.LineSegments(
        mergedEdges,
        reg(new THREE.LineBasicMaterial({ color: new THREE.Color(edgeColor), transparent: true, opacity: 0.7 })),
      ))
    }
  }

  // ---------- 景点：细光柱 InstancedMesh 合批（1 draw call）+ 顶辉光 + CSS2D 标签 ----------
  function buildSpots(attractions, project, city, labelEl) {
    const group = new THREE.Group()
    const cityColor = new THREE.Color(city.color)
    const glowTex = reg(makeGlowTexture())
    const items = []

    attractions.forEach((a, idx) => {
      if (!a.coord) return
      const [x, y] = project(a.coord)
      items.push({ x, y, h: 6.5 + idx * 0.6, a })
    })
    layers.beamItems = items

    if (items.length) {
      // 光柱 InstancedMesh：单位高圆柱 → 实例矩阵承载位置/旋转/高度，全部光柱 1 draw call
      const beamGeo = reg(new THREE.CylinderGeometry(0.16, 0.34, 1, 12, 1, true))
      const beamMat = reg(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: {
          cBottom: { value: cityColor.clone().multiplyScalar(0.4) },
          cTop: { value: new THREE.Color('#eaffff') },
          uBoost: { value: 1.0 }, // 时间光照倍率：夜晚 1.35 更亮，清晨 0.9 柔和
        },
        vertexShader: /* glsl */`
          varying float vY;
          void main() {
            vY = uv.y;
            vec4 p = vec4(position, 1.0);
            #ifdef USE_INSTANCING
              p = instanceMatrix * p;
            #endif
            gl_Position = projectionMatrix * modelViewMatrix * p;
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 cBottom; uniform vec3 cTop; uniform float uBoost; varying float vY;
          void main() {
            vec3 col = mix(cBottom, cTop, pow(vY, 0.7)) * uBoost;
            gl_FragColor = vec4(col, clamp(0.16 * uBoost + vY * 0.78 * uBoost, 0.0, 1.0));
          }`,
      }))
      beamMats.push(beamMat)

      const beams = reg(new THREE.InstancedMesh(beamGeo, beamMat, items.length))
      // 透明拾取球 InstancedMesh：光柱太细难点中，大半径隐形球兜底点击
      const hits = reg(new THREE.InstancedMesh(
        reg(new THREE.SphereGeometry(2.1, 12, 12)),
        reg(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.01, depthWrite: false })),
        items.length,
      ))
      hits.userData.noReflect = true // 倒影克隆时排除，避免隐形球变成微光斑

      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))
      const rot = new THREE.Matrix4().makeRotationFromQuaternion(q)
      const tLocal = new THREE.Matrix4().makeTranslation(0, 0, DEPTH + 0.5)
      const tPos = new THREE.Matrix4()
      const scale = new THREE.Matrix4()

      items.forEach((it, i) => {
        // M = T(x,y,0) · Rx(π/2) · T(0,0,DEPTH+h/2) · S(1,h,1)：单位柱沿世界 z 抬升 h
        const m = new THREE.Matrix4().multiplyMatrices(tPos.makeTranslation(it.x, it.y, 0), rot)
        m.multiply(tLocal.makeTranslation(0, 0, DEPTH + it.h / 2 - 0.5))
        m.multiply(scale.makeScale(1, it.h, 1))
        beams.setMatrixAt(i, m)
        hits.setMatrixAt(i, new THREE.Matrix4().makeTranslation(it.x, it.y, DEPTH + 1.2))

        const sprite = new THREE.Sprite(reg(new THREE.SpriteMaterial({
          map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        })))
        sprite.scale.setScalar(2.2)
        sprite.position.set(it.x, it.y, DEPTH + it.h + 0.6)
        group.add(sprite)

        // CSS2D 景点名标签：白字 + 城市色辉光（样式类在 CityMap.vue 全局块）
        if (labelEl) {
          const el = document.createElement('div')
          el.className = 'gx-spot-label'
          el.style.setProperty('--spot-color', city.color)
          el.textContent = it.a.name
          const obj = new CSS2DObject(el)
          obj.position.set(it.x, it.y, DEPTH + it.h + 1.1)
          labelObjects.push(obj)
          mapRoot.add(obj)
        }
      })
      beams.instanceMatrix.needsUpdate = true
      hits.instanceMatrix.needsUpdate = true
      group.add(beams)
      group.add(hits)
      layers.beamInst = { beams, hits, items }
    }
    layers.beams = group
    mapRoot.add(group)
  }

  // ---------- 地面装饰：刻度弧环 + 旋转亮弧 + 底座光晕（城市色）+ 波纹 ----------
  function buildGroundFx(city) {
    const group = new THREE.Group()

    const tickPts = []
    const R1 = 62
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2
      const inner = R1 - (i % 10 === 0 ? 2.2 : 1.1)
      tickPts.push(new THREE.Vector3(Math.cos(a) * inner, Math.sin(a) * inner, 0))
      tickPts.push(new THREE.Vector3(Math.cos(a) * R1, Math.sin(a) * R1, 0))
    }
    const ticks = new THREE.LineSegments(
      reg(new THREE.BufferGeometry().setFromPoints(tickPts)),
      reg(new THREE.LineBasicMaterial({ color: new THREE.Color('#2fb6e8'), transparent: true, opacity: 0.5 })),
    )
    ticks.position.z = -1.6
    spinLoops.push({ obj: ticks, speed: 0.0011 })
    group.add(ticks)

    const circlePts = new THREE.EllipseCurve(0, 0, 68, 68).getPoints(180)
    const circle = new THREE.Line(
      reg(new THREE.BufferGeometry().setFromPoints(circlePts)),
      reg(new THREE.LineBasicMaterial({ color: new THREE.Color('#1f7fd0'), transparent: true, opacity: 0.4 })),
    )
    circle.position.z = -1.6
    group.add(circle)

    const arcPts = new THREE.EllipseCurve(0, 0, 62, 62, 0, Math.PI * 0.5).getPoints(60)
    const arc = new THREE.Line(
      reg(new THREE.BufferGeometry().setFromPoints(arcPts)),
      reg(new THREE.LineBasicMaterial({ color: new THREE.Color('#5fe6ff'), transparent: true, opacity: 0.9 })),
    )
    arc.position.z = -1.4
    spinLoops.push({ obj: arc, speed: -0.004 })
    group.add(arc)

    // 底座光晕：城市色一团辉光。城市色是彩的（首页为青蓝背景系），
    // 浓度须再低一档（0.16→0.08），否则百色红光晕把下半屏染成红海
    const glow = new THREE.Mesh(
      reg(new THREE.PlaneGeometry(118, 118)),
      reg(new THREE.MeshBasicMaterial({
        map: reg(makeGlowTexture()), color: new THREE.Color(city.color),
        transparent: true, opacity: 0.08,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })),
    )
    glow.position.z = -2.2
    group.add(glow)

    layers.ringFx = group
    mapRoot.add(group)

    // 波纹：三圈相位错开扩散（RingGeometry 在 mapRoot 局部系天然朝上，勿加旋转）
    const rippleGroup = new THREE.Group()
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        reg(new THREE.RingGeometry(1, 1.16, 96)),
        reg(new THREE.MeshBasicMaterial({
          color: new THREE.Color(city.color), transparent: true, opacity: 0.2,
          side: THREE.DoubleSide, depthWrite: false,
        })),
      )
      ring.position.z = -0.9
      ring.userData.phase = i / 3
      rippleRings.push(ring)
      rippleGroup.add(ring)
    }
    layers.ripple = rippleGroup
    mapRoot.add(rippleGroup)
  }

  // ---------- 漂浮粒子（白色光点） ----------
  function buildParticles() {
    const N = 380
    const pos = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * MAP_SIZE * 1.4
      pos[i * 3 + 1] = (Math.random() - 0.5) * MAP_SIZE * 1.2
      pos[i * 3 + 2] = 2 + Math.random() * 13
    }
    const geo = reg(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const points = new THREE.Points(geo, reg(new THREE.PointsMaterial({
      size: 1.1, map: reg(makeGlowTexture()),
      transparent: true, opacity: 0.8, depthWrite: false,
      blending: THREE.AdditiveBlending, color: new THREE.Color('#dff6ff'),
    })))
    layers.particles = points
    mapRoot.add(points)
  }

  // ---------- 交互：射线拾取（景点 InstancedMesh instanceId → 景点，hover 光柱提示） ----------
  function bindPicking(dom, { onPick, onHoverSpot }) {
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let downPos = null

    const pickSpot = (ev) => {
      const inst = layers.beamInst
      if (!inst) return null
      const r = dom.getBoundingClientRect()
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const hit = raycaster.intersectObjects([inst.beams, inst.hits], false)[0]
      if (!hit || hit.instanceId == null) return null
      return inst.items[hit.instanceId]?.a ?? null
    }

    dom.addEventListener('pointerdown', (e) => { downPos = [e.clientX, e.clientY] })
    dom.addEventListener('pointerup', (e) => {
      // 拖拽旋转结束不触发下钻：位移小于阈值才算"点击"
      if (!downPos || Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 6) return
      const a = pickSpot(e)
      if (a) onPick(a)
    })
    dom.addEventListener('pointermove', (e) => {
      const a = pickSpot(e)
      dom.style.cursor = a ? 'pointer' : 'grab'
      onHoverSpot(a ? { attraction: a, x: e.clientX, y: e.clientY } : null)
    })
  }

  // ---------- 渲染循环 ----------
  function animate(clock) {
    const t = clock.getElapsedTime()
    spinLoops.forEach(({ obj, speed }) => { obj.rotation.z += speed })
    rippleRings.forEach((r) => {
      const p = (t * 0.45 + r.userData.phase) % 1
      r.scale.setScalar(14 + p * 30)
      r.material.opacity = 0.2 * (1 - p)
    })
    flowTextures.forEach((tex) => { tex.offset.x -= 0.011 })
    if (layers.particles) layers.particles.rotation.z = t * 0.03
    controls.update()
    composer.render()
    labelRenderer?.render(scene, camera)
    statsPanel?.update(renderer)
    rafId = requestAnimationFrame(() => animate(clock))
  }

  // ---------- 初始化 ----------
  async function init(container, labelEl, { city, attractions, onPick, onHoverSpot }) {
    let geojson
    try {
      const resp = await fetch(`/geojson/${city.id}.json`)
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      geojson = normalizeRingWinding(await resp.json())
      if (!geojson.features?.length) throw new Error('features 为空')
    } catch (err) {
      throw new Error(`${city.fullName}地图数据加载失败：${err.message}`)
    }
    const project = makeProjector(geojson)
    const w = container.clientWidth || window.innerWidth
    const h = container.clientHeight || window.innerHeight
    statsPanel = createStatsPanel()

    scene = new THREE.Scene()
    scene.background = new THREE.Color('#03101e')
    scene.fog = new THREE.Fog('#03101e', 150, 340)

    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 1000)
    camera.position.set(0, 66, 84)

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    // DPR 自适应（低端机流畅）：核数 ≤4 视为低端设备，压到 1.25；其余上限 1.75（原 2）
    const dprCap = (navigator.hardwareConcurrency || 8) <= 4 ? 1.25 : 1.75
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap))
    renderer.setSize(w, h)
    container.appendChild(renderer.domElement)
    // EffectComposer 多 pass 下 info 逐 pass 清零——关 autoReset，由 stats 面板每帧读完手动 reset
    renderer.info.autoReset = false

    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = 30
    controls.maxDistance = 200
    controls.maxPolarAngle = 1.35
    controls.target.set(0, 0, 0)

    const ambient = new THREE.AmbientLight('#8ab8d8', 1.15)
    scene.add(ambient)
    const sun = new THREE.DirectionalLight('#cfeaff', 1.5)
    sun.position.set(60, 90, 40)
    scene.add(sun)
    const fill = new THREE.DirectionalLight('#1e6f9f', 0.8)
    fill.position.set(-70, 40, -50)
    scene.add(fill)

    // 青色透视网格地面：延展入雾（与首页同款氛围）
    const grid = new THREE.GridHelper(460, 46, new THREE.Color('#1a5f7a'), new THREE.Color('#0e3d54'))
    grid.position.y = -7
    grid.material.transparent = true
    grid.material.opacity = 0.32
    scene.add(grid)

    mapRoot = new THREE.Group()
    mapRoot.rotation.x = -Math.PI / 2 // 局部 z 轴 = 世界高度轴
    scene.add(mapRoot)

    buildDistricts(geojson, project, city)
    buildSpots(attractions, project, city, labelEl)
    buildGroundFx(city)
    buildParticles()

    // 倒影：只让区县地形参与镜像。光柱 cylinder 自带 rotation.x=π/2，
    // 被 scale.z=-1 镜像后不会沉到地下，而是横躺悬在地图上方
    // （射线诊断实锤 y≈6~18 的红色半透明幽灵罩，把顶面盖出大块黑区）
    const refl = mapRoot.clone(true)
    refl.scale.z = -1
    refl.traverse((o) => {
      if (o.isMesh && o.userData.district) {
        o.material = reg(new THREE.MeshBasicMaterial({
          color: new THREE.Color(city.color), transparent: true, opacity: 0.08, depthWrite: false,
        }))
      } else {
        o.visible = false
      }
    })
    const reflGroup = new THREE.Group()
    reflGroup.add(refl)
    layers.reflection = reflGroup
    mapRoot.add(reflGroup)

    // CSS2D 标签渲染器（景点名）
    if (labelEl) {
      labelRenderer = new CSS2DRenderer()
      labelRenderer.setSize(labelEl.clientWidth || window.innerWidth, labelEl.clientHeight || window.innerHeight)
      labelRenderer.domElement.className = 'gx-label-layer'
      labelEl.appendChild(labelRenderer.domElement)
    }

    composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.4, 0.38)
    composer.addPass(bloomPass)
    composer.addPass(new OutputPass())

    // 时间光照装置：主题切换 GSAP 1.5s 过渡（灯光/背景/雾/Bloom/光柱倍率/网格亮度）
    lightingRig = createLightingRig({ scene, ambient, sun, fill, grid, bloomPass, beamMats })

    bindPicking(renderer.domElement, { onPick, onHoverSpot })

    // 无头调试探针（仅 dev 注入，生产剔除）：projectWorld 供测试脚本
    // 把景点拾取球局部坐标换算成屏幕点击靶点
    if (import.meta.env.DEV) {
      window.__cityDebug = {
        scene,
        camera,
        controls,
        mapRoot,
        projectWorld: (x, y, z) => {
          const v = mapRoot.localToWorld(new THREE.Vector3(x, y, z)).project(camera)
          return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, z: v.z }
        },
      }
    }

    const onResize = () => {
      const nw = container.clientWidth || window.innerWidth
      const nh = container.clientHeight || window.innerHeight
      if (!nw || !nh) return
      camera.aspect = nw / nh
      camera.updateProjectionMatrix()
      renderer.setSize(nw, nh)
      composer.setSize(nw, nh)
      labelRenderer?.setSize(nw, nh)
    }
    window.addEventListener('resize', onResize)
    container.__gxOnResize = onResize

    animate(new THREE.Clock())
  }

  /**
   * 景点飞行运镜：相机沿二次贝塞尔曲线（起→高空侧偏控制点→景点光柱上方）平滑飞抵，
   * onComplete 后再弹卡片，替代硬切。进行中再次点击会先打断旧飞行。
   */
  function flyTo(attractionId, { onArrive } = {}) {
    const it = (layers.beamItems || []).find((i) => i.a.id === attractionId)
    if (!it || !camera || !mapRoot) {
      onArrive?.()
      return
    }
    // mapRoot 局部 (x, y, z=高度) → 世界坐标（Rx(-π/2)：局部 z 轴 = 世界高度轴）
    const target = mapRoot.localToWorld(new THREE.Vector3(it.x, it.y, DEPTH + it.h * 0.5))

    flyTween?.kill()
    controls.enabled = false
    const from = camera.position.clone()
    const fromLook = controls.target.clone()
    const targetLook = target.clone()
    const dest = target.clone().add(new THREE.Vector3(0, 10, 18)) // 光柱上方后仰俯视

    // 控制点：起点与终点中点向上抬升 → 划出"先升高再俯冲"的弧线
    const ctrl = from.clone().lerp(dest, 0.45)
    ctrl.y += 16

    const state = { t: 0 }
    const curve = new THREE.QuadraticBezierCurve3(from, ctrl, dest)
    flyTween = gsap.to(state, {
      t: 1,
      duration: 1.25,
      ease: 'power2.inOut',
      onUpdate: () => {
        const p = curve.getPoint(state.t)
        camera.position.copy(p)
        controls.target.lerpVectors(fromLook, targetLook, state.t)
      },
      onComplete: () => {
        controls.enabled = true
        flyTween = null
        onArrive?.()
      },
    })
  }

  /** 时间光照主题切换（CityMap HUD / store 同步驱动） */
  function setLightTheme(key, opts) {
    lightingRig?.applyTheme(key, opts)
  }

  /** 完整销毁（几何/材质/贴图/渲染器/DOM/监听） */
  function dispose(container, labelEl) {
    cancelAnimationFrame(rafId)
    rafId = 0
    statsPanel?.dispose()
    statsPanel = null
    flyTween?.kill()
    flyTween = null
    lightingRig?.dispose()
    lightingRig = null
    controls?.dispose()
    scene?.traverse((o) => {
      o.geometry?.dispose?.()
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      mats.forEach((m) => {
        if (!m) return
        m.map?.dispose?.()
        m.dispose?.()
      })
    })
    disposables.forEach((d) => d.dispose?.())
    disposables.clear()
    composer?.dispose()
    renderer?.dispose()
    renderer?.forceContextLoss?.()
    container?.removeChild?.(renderer?.domElement)
    labelEl && (labelEl.innerHTML = '')
    if (container?.__gxOnResize) {
      window.removeEventListener('resize', container.__gxOnResize)
      delete container.__gxOnResize
    }
    scene = camera = renderer = composer = controls = labelRenderer = mapRoot = null
    if (typeof window !== 'undefined' && window.__cityDebug) delete window.__cityDebug
    Object.keys(layers).forEach((k) => delete layers[k])
    labelObjects.length = 0
    flowTextures.length = 0
    rippleRings.length = 0
    spinLoops.length = 0
    beamMats.length = 0
  }

  return { init, dispose, flyTo, setLightTheme }
}
