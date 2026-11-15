﻿/**
 * 首页省图 Three.js 渲染编排 —— 《桂见广西》广西浮雕地图（深蓝科技风·参考版）
 *
 * 对外交互契约（与旧 ECharts 版一致）：
 *   - 点击四城任意区域 → onDrill(city)；点击其余 10 市 → onPendingCity(name)
 *   - hover 城市 → onHover({ name, city, x, y } / null)
 * 视觉（对标参考截图逐项实现）：
 *   1. 顶面青绿地形纹理（Canvas 程序化卫星地貌贴图，四城叠城市暗色）
 *   2. 侧壁亮蓝发光渐变（shader 按高度过渡，顶部边缘增亮）
 *   3. 白色省名裸字标签贴顶面（CSS2D，四城加大）
 *   4. 大刻度弧环（雷达刻度圈 + 细圆环 + 旋转亮弧）+ 底座光晕
 *   5. 青色透视网格地面延展入雾
 *   6. 细长白亮光柱（底部城市色、顶端亮白 + 辉光）
 *   7. 粒子 / 倒影 / 南宁中心飞线 / UnrealBloom 辉光
 * 动画：开卷升起（地形隆起 → 四城依次拔起点亮，间隔 2s，返回直接终态）
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { geoMercator, geoArea } from 'd3-geo'
import gsap from 'gsap'
import { createStatsPanel } from './useStatsPanel'

const GEO_URL = '/geo/450000_full.json'
const MAP_SIZE = 100      // 地图平面尺寸（世界单位）
const DEPTH_PLAIN = 2.4   // 其余 10 市矮层厚度
const DEPTH_CITY = 5      // 四城高台厚度（层级语言与旧版一致：5 vs 2.4）
const INTRO_ORDER = ['百色', '桂林', '南宁', '北海'] // 开卷拔起顺序（用户定稿）
const INTRO_STEP = 2      // 每城间隔（秒）

/** mergeGeometries 前置处理：ExtrudeGeometry 本身 non-indexed，避免 toNonIndexed 警告 */
const toNI = (g) => (g.index ? g.toNonIndexed() : g)

/** 按 ExtrudeGeometry 的 materialIndex 分组拆分（0=盖面 1=侧壁），供合批合并 */
function splitExtrudeByGroupsShared(geo) {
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

// ---------- 画布纹理工厂（零外部资源） ----------

/** 程序化地形贴图：宣纸浅底 + 石绿/石青晕染 + 细纤维噪点，模拟青绿山水皴染。
 * 性能：分辨率 384（沿用），GPU 内存不变。
 * 说明：全部 3D 纹理均为 Canvas 程序化生成（零外部图片资源）。
 * （export：城市地图 useCityMap3d 复用同一套视觉语言） */
export function makeTerrainTexture({ base = '#dcebe0' } = {}) {
  const S = 384
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  g.fillStyle = base
  g.fillRect(0, 0, S, S)
  // 大块地貌斑：石绿、石青、浅墨的柔和晕染
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * S
    const y = Math.random() * S
    const r = 30 + Math.random() * 90
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    const kind = Math.random()
    const col = kind > 0.62
      ? 'rgba(92,138,106,0.16)'   // 石绿
      : kind > 0.28
        ? 'rgba(74,124,142,0.1)' // 石青
        : 'rgba(43,43,43,0.03)'  // 淡墨
    grad.addColorStop(0, col)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.beginPath()
    g.ellipse(x, y, r, r * (0.5 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2)
    g.fill()
  }
  // 细噪点：宣纸纤维感
  for (let i = 0; i < 3200; i++) {
    const v = Math.random()
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.4)' : 'rgba(43,43,43,0.025)'
    g.fillRect(Math.random() * S, Math.random() * S, 1.6, 1.6)
  }
  // 山脊细纹：短弧线模拟皴法/等高走势
  g.strokeStyle = 'rgba(74,124,142,0.1)'
  g.lineWidth = 1
  for (let i = 0; i < 60; i++) {
    g.beginPath()
    const x = Math.random() * S
    const y = Math.random() * S
    g.arc(x, y, 8 + Math.random() * 26, Math.random() * 6, Math.random() * 6 + 1)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(0.02, 0.02) // ExtrudeGeometry 顶面 UV 即 shape 坐标（±50），缩放后约两个周期
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 径向柔光贴图（暖白）：仅少量残留特效使用；水墨版不参与发光 */
export function makeGlowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(230,225,210,0.9)')
  grad.addColorStop(0.3, 'rgba(150,145,130,0.35)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 墨迹流光贴图：横向暗→亮→暗 两段，RepeatWrapping 靠 offset 动画流动（灰白墨迹） */
function makeFlowTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 16
  const g = c.getContext('2d')
  for (let i = 0; i < 2; i++) {
    const grad = g.createLinearGradient(i * 128, 0, i * 128 + 128, 0)
    grad.addColorStop(0, 'rgba(90,95,88,0)')
    grad.addColorStop(0.5, 'rgba(90,95,88,0.85)')
    grad.addColorStop(1, 'rgba(90,95,88,0)')
    g.fillStyle = grad
    g.fillRect(i * 128, 0, 128, 16)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.repeat.x = 2
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 水墨涟漪：地图底缘 3 圈极淡石青水波（1px 细线、透明度 ≤10%，非发光非雷达）
 *  双频正弦让圆环轻微起伏，模仿手绘水纹而非机械刻度。
 *  export：城市地图 / 数据大屏复用同一视觉语言 */
export function makeInkRippleGroup({ radii = [46, 55, 64], color = '#4a7c8e', z = -3.8 } = {}) {
  const group = new THREE.Group()
  group.position.set(0, -3, z)
  radii.forEach((base, i) => {
    const pts = []
    const seg = 200
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const wobble = Math.sin(a * 3 + i * 1.9) * (1.2 + i * 0.5) + Math.sin(a * 5 - i * 0.7) * 0.6
      const r = base + wobble
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.92, 0))
    }
    const line = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({
        color: new THREE.Color(color),
        transparent: true,
        opacity: 0.1 - i * 0.025,
        depthWrite: false,
        fog: false,
      }),
    )
    line.position.z = -i * 0.3
    group.add(line)
  })
  return group
}

/** 墨色接触阴影贴图：中心深、边缘渐隐，叠在地图底部模拟水面倒影/接触感
 *  （非发光、非白盘，配合青绿山水画背景使用） */
function makeInkShadowTexture() {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  grad.addColorStop(0, 'rgba(30, 32, 28, 0.5)')
  grad.addColorStop(0.55, 'rgba(30, 32, 28, 0.5)')
  grad.addColorStop(0.78, 'rgba(30, 32, 28, 0.4)')
  grad.addColorStop(0.92, 'rgba(30, 32, 28, 0.2)')
  grad.addColorStop(1, 'rgba(30, 32, 28, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, S, S)
  return new THREE.CanvasTexture(c)
}

/** 侧壁材质：青绿山水侧壁（底略深、顶浅），顶棱压一道深墨线。
 * export + 参数化：城市版可传自定义青绿色；默认即省图配色 */
export function makeSideMaterial(depth, { cBottom = '#263a32', cTop = '#3b5247', cEdge = '#1f2b26' } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide, // 部分边界环绕向相反，双面渲染避免侧壁缺面露出白底
    uniforms: {
      uDepth: { value: depth },
      cBottom: { value: new THREE.Color(cBottom) },
      cTop: { value: new THREE.Color(cTop) },
      uEdge: { value: new THREE.Color(cEdge) },
    },
    vertexShader: /* glsl */`
      varying float vH;
      void main() {
        vH = position.z; // ExtrudeGeometry 侧壁顶点局部 z ∈ [0, depth]
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uDepth; uniform vec3 cBottom; uniform vec3 cTop; uniform vec3 uEdge;
      varying float vH;
      void main() {
        float t = clamp(vH / uDepth, 0.0, 1.0);
        vec3 col = mix(cBottom, cTop, pow(t, 0.75));
        col += uEdge * smoothstep(0.78, 1.0, t); // 顶部棱线增亮
        gl_FragColor = vec4(col, 0.97);
      }`,
  })
}

/** 城市色压暗（保持四城凸台品牌色语言，叠在地形纹理上） */
function darken(hex, ratio = 0.55) {
  const n = hex.replace('#', '')
  const f = (i) => Math.round(parseInt(n.slice(i, i + 2), 16) * (1 - ratio))
  return new THREE.Color(`rgb(${f(0)},${f(2)},${f(4)})`)
}

/**
 * 环绕向归一（关键修复）：本份数据的环绕向与 d3 球面几何约定相反，
 * d3 会把每个市解读成"除该市外的整个球面"（geoArea≈4π 实锤），
 * fitSize 随之按全世界定比例尺，全省坐标坍缩成中心一座 ~4 单位的小岛——
 * 地图不可见、14 市标签/光柱/飞线全部叠在同一个点。
 * 自愈式修复：逐要素检测球面面积，超过半球（2π）即反转该市全部环；
 * THREE.ShapeUtils 对形状/洞的绕向自适应，反转对挤出几何无副作用。
 * （export：城市级区县数据同源，同样需要归一）
 */
export function normalizeRingWinding(geojson) {
  for (const f of geojson.features) {
    const g = f.geometry
    if (!g) continue
    if (geoArea(f) <= Math.PI * 2) continue // 已是正常围合，不动
    if (g.type === 'MultiPolygon') {
      g.coordinates = g.coordinates.map((poly) => poly.map((ring) => ring.slice().reverse()))
    } else if (g.type === 'Polygon') {
      g.coordinates = g.coordinates.map((ring) => ring.slice().reverse())
    }
  }
  return geojson
}

export function useGuangxiMap3d() {
  let scene, camera, renderer, labelRenderer, composer, controls, rafId = 0
  let mapRoot = null
  let statsPanel = null // dev-only 性能面板（FPS/draw calls）
  let introTlRef = null // 开卷动画 timeline 引用（thenable 陷阱：绝不放进 init 的返回链）
  const layers = {}          // { ringFx, ripple, beams, flights, particles }
  const flowTextures = []
  const rippleRings = []
  const spinLoops = []       // 旋转部件：刻度环 / 亮弧
  const cityPicks = []       // 射线拾取登记：{ mesh, name, city|null }
  const cityGroups = {}      // 开卷动画：按城市名索引凸台组
  let plainPickMesh = null   // 普通 10 市合并网格（拾取经 plainRanges 落段查市名）
  const labelObjects = []    // CSS2D 省名标签
  let hoverMesh = null
  let hoverName = null       // hover 高亮按城市名整组切换（多 polygon 城市避免残留）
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

  /** 环坐标抽稀（LOD 低档）：每 stride 个点保留 1 个，首尾点必留（环闭合不受影响） */
  function simplifyRing(ring, stride) {
    if (stride <= 1 || ring.length < 8) return ring
    const kept = ring.filter((_, i) => i % stride === 0 || i === ring.length - 1)
    return kept
  }

  // ---------- 14 市挤出凸台：暗墨地形顶面 + 墨色侧壁 + 暗墨描边 ----------
  // 性能设计（低端机流畅）：
  //   1. 每市 THREE.LOD 两档：近距离高档全量坐标；远距 >130 低档环坐标抽稀（省 50% 顶点）
  //   2. 挤出几何 mergeVertices 去冗余顶点（dev 控制台输出合并前后对比）
  //   3. 描边 EdgesGeometry 全省合并为 1 个 LineSegments（原来每市 1 条 → 25+ draw call）
  function buildMap(geojson, project, cities) {
    mapRoot = new THREE.Group()
    mapRoot.rotation.x = -Math.PI / 2 // 局部 z 轴 = 世界高度轴
    scene.add(mapRoot)

    const terrain = reg(makeTerrainTexture())
    // 顶面：宣纸青绿晕染，哑光无高光。
    // 背景换成青绿山水画后整体压深一档（#ffffff→#dce9e0），避免浅色顶面融进画中亮水面
    const plainTop = reg(new THREE.MeshPhongMaterial({
      color: new THREE.Color('#dce9e0'),
      map: terrain, shininess: 0, specular: new THREE.Color('#000000'),
    }))
    const sidePlain = reg(makeSideMaterial(DEPTH_PLAIN))
    const sideCity = reg(makeSideMaterial(DEPTH_CITY))

    const edgeGeos = []     // 全省描边合并（1 个 LineSegments）
    const topEdgePts = []   // 顶面轮廓线段（贴顶面 +0.012，勾出城市边界，避免没入背景画）
    const plainTopParts = []    // 其余 10 市顶面合并（同材质 plainTop → 1 draw call）
    const plainSideParts = []   // 其余 10 市侧壁合并（共享 sidePlain）
    const plainRanges = []      // 合并后市名拾取映射：{ start, end, name }（hit.faceIndex 落段查表，单位=三角形序号）
    let plainTriCursor = 0
    const vertStats = { before: 0, after: 0 } // mergeVertices 前后顶点统计（dev 输出）

    geojson.features.forEach((f) => {
      const name = (f.properties.name || '').replace('市', '')
      const city = cities.find((c) => c.name.replace('市', '') === name) || null
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
      const group = new THREE.Group()
      const isFour = !!city
      const depth = isFour ? DEPTH_CITY : DEPTH_PLAIN

      // 四城顶面：石绿/浅青渐变，废弃城市原色暗红/深褐
      const INK_CITY = { 百色: '#b7c9a8', 南宁: '#a9cdb8', 桂林: '#c3ddcf', 北海: '#9fc7c7' }
      const topMat = isFour
        ? reg(new THREE.MeshPhongMaterial({
            color: new THREE.Color(INK_CITY[name] || '#b7d3c2'),
            map: terrain, shininess: 0, specular: new THREE.Color('#000000'),
          }))
        : plainTop

      // 四城 LOD：拆分盖面/侧壁 → 各自 mergeVertices 去重 → 分材质合并。
      // ⚠️ 不能对"带 groups 的多材质挤出几何"直接 mergeVertices——输出会丢失/错位 groups，
      //    多材质分配崩坏（百色/北海顶面消失只剩侧壁线框，真机截图实锤）。
      //    因此 LOD 每档为 Group{ 顶面 mesh(topMat), 侧壁 mesh(sideCity) }，完全不依赖 groups。
      // 低档抽稀陷阱：复杂边界（百色山区锯齿/北海海岸线）按序抽稀会自交，挤出产出 0 三角形，
      //    校验低档顶面三角数骤降即回退高档几何（正确性优先）。
      const buildGeoParts = (stride) => {
        const topParts = [], sideParts = []
        polys.forEach((poly) => {
          const ring = stride > 1 ? poly.map((r) => simplifyRing(r, stride)) : poly
          const raw = new THREE.ExtrudeGeometry(polygonToShape(ring, project), { depth, bevelEnabled: false })
          splitExtrudeByGroupsShared(raw).forEach(({ geo, mi }) => {
            const dedup = mergeVertices(geo)
            geo.dispose()
            ;(mi === 0 ? topParts : sideParts).push(dedup)
          })
          raw.dispose()
        })
        const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3
        const topGeo = topParts.length === 1 ? topParts[0] : mergeGeometries(topParts, false)
        const sideGeo = sideParts.length === 1 ? sideParts[0] : mergeGeometries(sideParts, false)
        return {
          topGeo, sideGeo,
          topTris: tris(topGeo), sideTris: tris(sideGeo),
          dispose() { topGeo.dispose(); sideGeo.dispose() },
        }
      }

      const makeLevel = (parts, mat) => {
        const g = new THREE.Group()
        g.add(new THREE.Mesh(reg(parts.topGeo), mat))
        g.add(new THREE.Mesh(reg(parts.sideGeo), sideCity))
        return g
      }

      if (isFour) {
        const lod = new THREE.LOD()
        const high = buildGeoParts(1)
        const low = buildGeoParts(2)
        // 低档抽稀安全性校验：正常抽稀顶面三角数约减半（≈0.5），自交失败会骤降至接近 0
        // ——阈值取 0.25，避免把正常减半误判为失败而全部回退高档
        if (low.topTris < high.topTris * 0.25 || low.topTris === 0) {
          low.dispose()
          if (import.meta.env.DEV) console.info(`[GX 性能] ${name} 低档抽稀三角化失败（顶面 ${low.topTris} / 高档 ${high.topTris}），该市 LOD 低档回退全量坐标`)
          lod.addLevel(makeLevel(high, topMat), 0)
          lod.addLevel(makeLevel(high, topMat), 130)
        } else {
          vertStats.before += high.topTris + high.sideTris
          vertStats.after += low.topTris + low.sideTris
          lod.addLevel(makeLevel(high, topMat), 0)
          lod.addLevel(makeLevel(low, topMat), 130)
        }

        lod.userData.pick = { name, city }
        group.add(lod)
        cityPicks.push({ mesh: lod, name, city, mat: topMat }) // mat：hover 提亮直接改共享材质
      } else {
        // 普通市：合并渲染；拾取经 plainRanges 按 hit.faceIndex 落段查市名
        polys.forEach((poly) => {
          const raw = new THREE.ExtrudeGeometry(polygonToShape(poly, project), { depth, bevelEnabled: false })
          splitExtrudeByGroupsShared(raw).forEach(({ geo, mi }) => {
            const dedup = mergeVertices(geo) // indexed 化，faceIndex 与合并顺序一致
            geo.dispose()
            if (mi === 0) {
              const tris = dedup.index ? dedup.index.count / 3 : dedup.attributes.position.count / 3
              plainRanges.push({ start: plainTriCursor, end: plainTriCursor + tris, name })
              plainTriCursor += tris
              plainTopParts.push(dedup)
            } else {
              plainSideParts.push(dedup)
            }
          })
          raw.dispose()
        })
      }

      // 描边：全省收集后合并为 1 条 LineSegments
      polys.forEach((poly) => {
        const eg = new THREE.EdgesGeometry(
          new THREE.ExtrudeGeometry(polygonToShape(poly, project), { depth, bevelEnabled: false }), 30)
        edgeGeos.push(eg)
      })

      // 顶面轮廓：沿各市边界在顶面高度勾一圈细墨线（浅色顶面在画中水面上的可读性保障）
      polys.forEach((poly) => {
        poly.forEach((ring) => {
          for (let i = 0; i < ring.length; i++) {
            const [x1, y1] = project(ring[i])
            const [x2, y2] = project(ring[(i + 1) % ring.length])
            if (x1 === x2 && y1 === y2) continue
            topEdgePts.push(x1, y1, depth + 0.012, x2, y2, depth + 0.012)
          }
        })
      })

      if (isFour) cityGroups[name] = group // 开卷动画按城市名索引凸台组
      mapRoot.add(group)
    })

    // 四城 LOD 挂载 + 普通市合并网格挂载
    if (plainTopParts.length) {
      const mergedPlainTop = reg(mergeVertices(mergeGeometries(plainTopParts.map(toNI), false)))
      plainTopParts.forEach((g) => g.dispose())
      const plainMesh = new THREE.Mesh(mergedPlainTop, plainTop)
      plainMesh.userData.plainRanges = plainRanges // 拾取落段查表
      plainMesh.userData.pick = { name: '', city: null }
      mapRoot.add(plainMesh)
      plainPickMesh = plainMesh
    }
    if (plainSideParts.length) {
      const mergedPlainSide = reg(mergeGeometries(plainSideParts.map(toNI), false))
      plainSideParts.forEach((g) => g.dispose())
      mapRoot.add(new THREE.Mesh(mergedPlainSide, sidePlain))
    }
    if (edgeGeos.length) {
      const mergedEdges = reg(mergeGeometries(edgeGeos.map(toNI), false))
      edgeGeos.forEach((g) => g.dispose())
      const edgeLine = new THREE.LineSegments(
        mergedEdges,
        reg(new THREE.LineBasicMaterial({ color: new THREE.Color('#2f4438'), transparent: true, opacity: 0.55, fog: false })),
      )
      // 水墨版隐藏逐面结构线：密集竖边会在侧壁形成"剖面图"白条纹
      edgeLine.visible = false
      mapRoot.add(edgeLine)
    }
    // 顶面细墨轮廓：只勾顶缘，不画竖边，既有边界感又不产生侧壁条纹
    if (topEdgePts.length) {
      const g = reg(new THREE.BufferGeometry())
      g.setAttribute('position', new THREE.Float32BufferAttribute(topEdgePts, 3))
      mapRoot.add(new THREE.LineSegments(
        g,
        reg(new THREE.LineBasicMaterial({
          color: new THREE.Color('#2f4438'), transparent: true, opacity: 0.22, fog: false,
        })),
      ))
    }
    if (import.meta.env.DEV) {
      console.info(`[GX 性能] 省图挤出几何顶点 mergeVertices：${vertStats.before} → ${vertStats.after}（省 ${Math.max(0, Math.round((1 - vertStats.after / Math.max(1, vertStats.before)) * 100))}%）；描边合并为 1 条 LineSegments；LOD 两档（>130 切抽稀几何）`)
    }
  }

  // ---------- 倒影：已删除 ----------
  // 倒影 = 克隆整个 mapRoot 再 scale.z=-1 镜像，会把"顶面大平面"一并翻到地下，
  // 在低角度镜头下呈现为一整块暗青色板块浮在网格上（用户红圈实锤"影响观看"）。
  // 发光侧壁地图本身已有足够的悬浮感，倒影弊大于利，彻底移除。

  // ---------- 地面装饰：大刻度弧环 + 细圆 + 旋转亮弧 + 底座光晕 ----------
  function buildGroundFx() {
    const group = new THREE.Group()

    // 刻度环：120 根切向短刻度线（雷达盘感）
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
      reg(new THREE.LineBasicMaterial({ color: new THREE.Color('#3a3a34'), transparent: true, opacity: 0.26 })),
    )
    ticks.position.z = -1.6
    spinLoops.push({ obj: ticks, speed: 0.0011 })
    group.add(ticks)

    // 外圈细圆环
    const circlePts = new THREE.EllipseCurve(0, 0, 68, 68).getPoints(180)
    const circle = new THREE.Line(
      reg(new THREE.BufferGeometry().setFromPoints(circlePts)),
      reg(new THREE.LineBasicMaterial({ color: new THREE.Color('#333330'), transparent: true, opacity: 0.2 })),
    )
    circle.position.z = -1.6
    group.add(circle)

    // 旋转亮弧：90° 高亮弧段，反向快转
    const arcPts = new THREE.EllipseCurve(0, 0, 62, 62, 0, Math.PI * 0.5).getPoints(60)
    const arc = new THREE.Line(
      reg(new THREE.BufferGeometry().setFromPoints(arcPts)),
      reg(new THREE.LineBasicMaterial({ color: new THREE.Color('#4a4a42'), transparent: true, opacity: 0.3 })),
    )
    arc.position.z = -1.4
    spinLoops.push({ obj: arc, speed: -0.004 })
    group.add(arc)

    // 底座光晕：地图正下方一团青蓝辉光（发光台面感）。
    // 三轮收敛：150→118、0.5→0.22→0.16——加色混合叠加 Bloom 会让光晕
    // 膨胀成铺满全屏的青色圆盘、把地形淹没成剪影（真机截图实锤）
    const glow = new THREE.Mesh(
      reg(new THREE.PlaneGeometry(118, 118)),
      reg(new THREE.MeshBasicMaterial({
        map: reg(makeGlowTexture()), transparent: true, opacity: 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })),
    )
    glow.position.z = -2.2
    glow.visible = false // 水墨版不再使用底座光晕
    group.add(glow)

    // 雷达刻度/亮弧/波纹属于赛博视觉，水墨版整体隐藏（保留对象供开关/动画引用）
    group.visible = false
    layers.ringFx = group
    mapRoot.add(group)

    // 波纹：三圈相位错开扩散（沿用）
    const rippleGroup = new THREE.Group()
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        reg(new THREE.RingGeometry(1, 1.16, 96)),
        reg(new THREE.MeshBasicMaterial({
          color: new THREE.Color('#27d8ff'), transparent: true, opacity: 0.4,
          side: THREE.DoubleSide, depthWrite: false,
        })),
      )
      // RingGeometry 在 mapRoot 局部系天然朝上（局部 +Z = 世界高度轴），
      // 此前误加 rotation.x=π/2 使波纹竖立成正对镜头的垂直圆环，
      // 放大后铺满整屏形成"巨大青色同心光环"、淹没地图（真机截图实锤），已移除
      ring.position.z = -0.9
      ring.userData.phase = i / 3
      rippleRings.push(ring)
      rippleGroup.add(ring)
    }
    rippleGroup.visible = false // 雷达扩散波纹隐藏
    layers.ripple = rippleGroup
    mapRoot.add(rippleGroup)

    // 水墨涟漪：山体落水，底缘只留 3 圈极淡石青水波。
    // 原白色雾状底板（150×150、7%）会形成巨大发光椭圆盘，已彻底删除。
    const ripples = makeInkRippleGroup()
    ripples.traverse((o) => {
      if (o.geometry) reg(o.geometry)
      if (o.material) reg(o.material)
    })
    mapRoot.add(ripples)

    // 水面接触阴影：底部一团极淡墨色，模拟地图落在画中水面上的倒影与接触感
    const shadow = new THREE.Mesh(
      reg(new THREE.PlaneGeometry(116, 56)),
      reg(new THREE.MeshBasicMaterial({
        map: reg(makeInkShadowTexture()),
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        fog: false,
      })),
    )
    shadow.position.set(0, -26, -4.05)
    mapRoot.add(shadow)
  }

  // ---------- 四城光柱：朱砂淡墨残影（低透明、无发光、非加色混合） ----------
  function buildBeams(cities, project, geojson) {
    const group = new THREE.Group()
    const glowTex = reg(makeGlowTexture())
    const centerOf = {}
    geojson.features.forEach((f) => {
      centerOf[(f.properties.name || '').replace('市', '')] = f.properties.centroid || f.properties.center
    })

    cities.forEach((city, idx) => {
      const c = centerOf[city.name.replace('市', '')]
      if (!c) return
      const [x, y] = project(c)
      const beam = new THREE.Group()
      beam.position.set(x, y, 0)
      const h = 9 + idx * 0.7 // 轻微错落

      const mat = reg(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
        uniforms: {
          cBottom: { value: new THREE.Color('#d98a76') },
          cTop: { value: new THREE.Color('#c34a36') },
        },
        vertexShader: /* glsl */`
          varying float vY;
          void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */`
          uniform vec3 cBottom; uniform vec3 cTop; varying float vY;
          void main() { gl_FragColor = vec4(mix(cBottom, cTop, pow(vY, 0.7)), 0.04 + (1.0 - vY) * 0.32); }`,
      }))
      const cylinder = new THREE.Mesh(reg(new THREE.CylinderGeometry(0.14, 0.3, h, 12, 1, true)), mat)
      cylinder.rotation.x = Math.PI / 2
      cylinder.position.z = h / 2
      beam.add(cylinder)

      const sprite = new THREE.Sprite(reg(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      })))
      sprite.scale.setScalar(2.8)
      sprite.position.z = h + 0.7
      sprite.material.opacity = 0
      sprite.visible = false // 水墨版取消顶端辉光
      beam.add(sprite)

      beam.userData = { sprite, cityKey: city.name.replace('市', '') } // 开卷生长动画引用
      group.add(beam)
    })
    layers.beams = group
    mapRoot.add(group)
  }

  // ---------- 飞线：南宁 → 另外三城 ----------
  function buildFlights(cities, project, geojson) {
    const group = new THREE.Group()
    const flowTex = reg(makeFlowTexture())
    flowTextures.push(flowTex)
    const centerOf = {}
    geojson.features.forEach((f) => {
      centerOf[(f.properties.name || '').replace('市', '')] = f.properties.centroid || f.properties.center
    })
    const hub = cities.find((c) => c.name.replace('市', '') === '南宁')
    if (!hub || !centerOf['南宁']) return
    const toV = (c) => { const [x, y] = project(centerOf[c.name.replace('市', '')]); return new THREE.Vector3(x, y, DEPTH_CITY) }
    const from = toV(hub)

    cities.forEach((city) => {
      if (city.name === hub.name || !centerOf[city.name.replace('市', '')]) return
      const to = toV(city)
      const mid = from.clone().add(to).multiplyScalar(0.5)
      mid.z += from.distanceTo(to) * 0.38
      const tube = new THREE.Mesh(
        reg(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 64, 0.11, 8, false)),
        reg(new THREE.MeshBasicMaterial({
          color: new THREE.Color('#7f8781'), map: flowTex,
          transparent: true, depthWrite: false, blending: THREE.NormalBlending, opacity: 0.6,
        })),
      )
      group.add(tube)
    })
    layers.flights = group
    mapRoot.add(group)
  }

  // ---------- 漂浮粒子（白色光点） ----------
  function buildParticles() {
    const N = 500
    const pos = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * MAP_SIZE * 1.4
      pos[i * 3 + 1] = (Math.random() - 0.5) * MAP_SIZE * 1.2
      pos[i * 3 + 2] = 2 + Math.random() * 14
    }
    const geo = reg(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const points = new THREE.Points(geo, reg(new THREE.PointsMaterial({
      size: 1.1, map: reg(makeGlowTexture()),
      transparent: true, opacity: 0.85, depthWrite: false,
      blending: THREE.NormalBlending, color: new THREE.Color('#d6d1c4'),
    })))
    points.visible = false // 关闭星空/漂浮粒子背景
    layers.particles = points
    mapRoot.add(points)
  }

  // ---------- 14 市白色裸字标签贴顶面（四城加大） ----------
  function buildLabels(geojson, project, cities, labelEl) {
    geojson.features.forEach((f) => {
      const name = (f.properties.name || '').replace('市', '')
      const c = f.properties.centroid || f.properties.center
      if (!c || !labelEl) return
      const city = cities.find((c2) => c2.name.replace('市', '') === name)
      const el = document.createElement('div')
      el.className = 'gx-map-label' + (city ? ' four' : '')
      el.textContent = name
      const [x, y] = project(c)
      const obj = new CSS2DObject(el)
      obj.position.set(x, y, (city ? DEPTH_CITY : DEPTH_PLAIN) + 0.25)
      labelObjects.push(obj)
      mapRoot.add(obj)
    })
    labelRenderer = new CSS2DRenderer()
    labelRenderer.setSize(labelEl.clientWidth || window.innerWidth, labelEl.clientHeight || window.innerHeight)
    labelRenderer.domElement.className = 'gx-label-layer'
    labelEl.appendChild(labelRenderer.domElement)
  }

  // ---------- 交互：射线拾取（Three 纯数学拾取，无头环境也可验证） ----------
  function bindPicking(dom, { onDrill, onPending, onHover }) {
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let downPos = null

    const pick = (ev) => {
      const r = dom.getBoundingClientRect()
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const targets = [...cityPicks.map((p) => p.mesh)]
      if (plainPickMesh) targets.push(plainPickMesh)
      const hit = raycaster.intersectObjects(targets, true)[0]
      if (!hit) return null
      // 普通 10 市合并网格：hit.faceIndex 落段查市名（onPending 提示）
      if (hit.object === plainPickMesh) {
        const fi = hit.faceIndex ?? -1
        const range = plainPickMesh.userData.plainRanges.find((rg) => fi >= rg.start && fi < rg.end)
        return range ? { name: range.name, city: null } : null
      }
      // LOD：命中对象是当前档位子 mesh，pick 数据挂在 LOD 根上 → 沿父链回溯
      let n = hit.object
      while (n) {
        if (n.userData?.pick) return n.userData.pick
        n = n.parent
      }
      return null
    }

    dom.addEventListener('pointerdown', (e) => { downPos = [e.clientX, e.clientY] })
    dom.addEventListener('pointerup', (e) => {
      // 拖拽旋转结束不触发下钻：位移小于阈值才算"点击"
      if (!downPos || Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 6) return
      const info = pick(e)
      if (!info) return
      info.city ? onDrill(info.city) : onPending(info.name)
    })
    dom.addEventListener('pointermove', (e) => {
      const info = pick(e)
      dom.style.cursor = info ? 'pointer' : 'grab'
      // hover 高亮：按城市名整组提亮/熄灭（多 polygon 城市一并生效、切出无残留）
      // LOD 化后 mesh 无直接 material——cityPicks 项携带共享 topMat 引用（p.mat）
      const name = info?.name ?? null
      if (name !== hoverName) {
        cityPicks.forEach((p) => {
          if (p.name === hoverName) p.mat?.emissive?.setScalar(0)
        })
        if (name) {
          cityPicks.forEach((p) => {
            if (p.name === name) p.mat?.emissive?.copy(p.mat.color).multiplyScalar(0.35)
          })
        }
        hoverName = name
      }
      hoverMesh = info ? cityPicks.find((p) => p.name === name)?.mesh ?? null : null
      onHover(info ? { name: info.name, city: info.city, x: e.clientX, y: e.clientY } : null)
    })
  }

  // ---------- 开卷动画（仅首次）：地形升起 → 四城依次拔起点亮 ----------
  function playIntro() {
    // 四城凸台先压到矮层，开卷时依次拔起；其余市保持终态
    Object.values(cityGroups).forEach((g) => { g.scale.z = DEPTH_PLAIN / DEPTH_CITY })
    const tl = gsap.timeline()
    tl.from(mapRoot.scale, { x: 0.55, y: 0.55, z: 0.55, duration: 2.2, ease: 'power2.out' }, 0)
    tl.from(camera.position, { y: 150, z: 185, duration: 2.6, ease: 'power3.out' }, 0)
    INTRO_ORDER.forEach((name, i) => {
      const grp = cityGroups[name]
      const at = 2.2 + i * INTRO_STEP
      if (grp) tl.to(grp.scale, { z: 1, duration: 0.9, ease: 'power2.inOut' }, at)
      const beam = layers.beams?.children.find((b) => b.userData.cityKey === name)
      if (beam) {
        tl.fromTo(beam.scale, { z: 0.01 }, { z: 1, duration: 0.9, ease: 'power2.out' }, at + 0.15)
        tl.to(beam.userData.sprite.material, { opacity: 1, duration: 0.5 }, at + 0.6)
      }
    })
    return tl
  }

  /** 二次进入：跳过动画直接终态（四城满高、光柱全亮） */
  function finishIntroNow() {
    Object.values(cityGroups).forEach((g) => { g.scale.z = 1 })
    layers.beams?.children.forEach((b) => {
      b.scale.z = 1
      b.userData.sprite.material.opacity = 1
    })
  }

  // ---------- 渲染循环 ----------
  function animate(clock) {
    const t = clock.getElapsedTime()
    spinLoops.forEach(({ obj, speed }) => { obj.rotation.z += speed })
    rippleRings.forEach((r) => {
      const p = (t * 0.45 + r.userData.phase) % 1
      r.scale.setScalar(14 + p * 34)
      r.material.opacity = 0.38 * (1 - p)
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
  async function init(container, labelEl, handlers) {
    const cities = handlers.cities
    let geojson
    try {
      const resp = await fetch(GEO_URL)
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      geojson = normalizeRingWinding(await resp.json())
      if (!geojson.features?.length) throw new Error('features 为空')
    } catch (err) {
      throw new Error(`广西地图数据加载失败（${GEO_URL}）：${err.message}`)
    }
    const project = makeProjector(geojson)
    const w = container.clientWidth || window.innerWidth
    const h = container.clientHeight || window.innerHeight
    statsPanel = createStatsPanel()

    scene = new THREE.Scene()
    scene.background = null // 透明画布：露出 CSS 远山画卷层
    scene.fog = new THREE.Fog('#dfe8e3', 120, 300)

    camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 1000)
    camera.position.set(0, 80, 100)

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setClearColor(0x000000, 0)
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
    controls.minDistance = 40
    controls.maxDistance = 220
    controls.maxPolarAngle = 1.35
    controls.target.set(0, 0, 0)

    // 白天青绿山水光照：半球光 + 环境光 + 暖白主光，亮堂不透黑
    scene.add(new THREE.HemisphereLight('#ffffff', '#cfd8cc', 0.9))
    scene.add(new THREE.AmbientLight('#ffffff', 0.65))
    const sun = new THREE.DirectionalLight('#fff8e8', 1.1)
    sun.position.set(60, 90, 40)
    scene.add(sun)
    const fill = new THREE.DirectionalLight('#dfe8e3', 0.35)
    fill.position.set(-70, 40, -50)
    scene.add(fill)

    buildMap(geojson, project, cities)
    if (import.meta.env.DEV) console.info('[GX 性能] buildMap：LOD + mergeVertices + 描边合并完成')
    buildGroundFx()
    buildBeams(cities, project, geojson)
    buildFlights(cities, project, geojson)
    buildParticles()
    buildLabels(geojson, project, cities, labelEl)

    composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    // 水墨版移除 Bloom：画面不发光，只保留 RenderPass + sRGB 输出
    composer.addPass(new OutputPass())

    bindPicking(renderer.domElement, handlers)

    // 无头调试探针（仅 dev 构建注入，生产自动剔除）：暴露相机/控制器/地图根节点
    // 与世界坐标投影函数，供测试脚本取现场证据
    if (import.meta.env.DEV) {
      window.__gxDebug = {
        camera,
        controls,
        mapRoot,
        projectWorld: (x, y, z) => {
          const v = new THREE.Vector3(x, y, z).project(camera)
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
    // 注意：GSAP timeline 是 thenable——若 init 返回它，async 语义会等开卷动画播完（约 8s）
    // 才 resolve，首屏 ready 被阻塞。动画引用存 introTlRef，卸载时经 cancelIntro 中断。
    if (!handlers.skipIntro) introTlRef = playIntro()
    else finishIntroNow()
    return null
  }

  /** 开卷动画中断（组件卸载时调用，替代旧 timeline 返回值方案） */
  function cancelIntro() {
    introTlRef?.kill()
    introTlRef = null
  }

  /** 完整销毁（几何/材质/贴图/渲染器/DOM/补间） */
  function dispose(container, labelEl) {
    cancelAnimationFrame(rafId)
    rafId = 0
    statsPanel?.dispose()
    statsPanel = null
    cancelIntro()
    gsap.killTweensOf(camera?.position ?? {})
    gsap.killTweensOf(mapRoot?.scale ?? {})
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
    if (typeof window !== 'undefined' && window.__gxDebug) delete window.__gxDebug
    Object.keys(layers).forEach((k) => delete layers[k])
    cityPicks.length = 0
    Object.keys(cityGroups).forEach((k) => delete cityGroups[k])
    labelObjects.length = 0
    flowTextures.length = 0
    rippleRings.length = 0
    spinLoops.length = 0
    hoverMesh = null
    hoverName = null
  }

  return { init, dispose, cancelIntro }
}
