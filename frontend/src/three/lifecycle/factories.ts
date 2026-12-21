import * as THREE from 'three'

/** 计时器工厂：composable 禁止直接导入 three（GL-01），统一经此处创建。 */
export function createTimer(): THREE.Timer {
  return new THREE.Timer()
}

/** 三维向量工厂：供 flyTo 的 controls 代理使用。 */
export function createVector3(): THREE.Vector3 {
  return new THREE.Vector3()
}

/** 省图水墨阴影贴片：几何与材质参数与原实现逐字一致。 */
export function createInkShadowMesh(texture: THREE.Texture): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(116, 56),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.5, depthWrite: false, fog: false }),
  )
}
