// Loading and preparing GLBs for the explorer. Everything is cached at module level, so coming back from a
// 360 tour (browser back) does not download or parse the model again. three.js objects stay valid across
// renderers: each new WebGLRenderer simply re-uploads geometry and textures.
import { Color, DoubleSide, EquirectangularReflectionMapping, Group, Material, Mesh, MeshBasicMaterial, Object3D, SRGBColorSpace, Texture, TextureLoader, type MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { explorerAsset } from './assetPath'

type MatSet = Material | Material[]

const eachMaterial = (material: MatSet, fn: (m: Material) => void) => {
  if (Array.isArray(material)) material.forEach(fn)
  else fn(material)
}

const cloneMaterial = (material: MatSet): MatSet => (Array.isArray(material) ? material.map((m) => m.clone()) : material.clone())

/**
 * Baked unlit surfaces already hold display-ready colour, so they skip tone mapping; PBR materials (glass*, refl*)
 * keep it and pick up the scene environment (sky reflections).
 */
const finishMaterial = (m: Material) => {
  if ((m as { isMeshBasicMaterial?: boolean }).isMeshBasicMaterial) {
    m.toneMapped = false
    return
  }
  if (/^(glass|refl)/i.test(m.name) && (m as MeshStandardMaterial).isMeshStandardMaterial) {
    ;(m as MeshStandardMaterial).envMapIntensity = 1.15
    // lit windows: the bake's strength (6) lights the facades, but on screen AgX turns it white; keep the warm tone
    if (m.name === 'glass_lit') (m as MeshStandardMaterial).emissiveIntensity = Math.min((m as MeshStandardMaterial).emissiveIntensity, 2)
  }
}

/** Floors the bake leaves flat (corridors, cores, under the interiors) come as a lit PBR grey; the scene has no
 * real-time lights, so it rendered black. Show them as the plain grey they are. */
const flatFloors = new WeakMap<Material, Material>()
const flatToBasic = (m: Material): Material => {
  const s = m as MeshStandardMaterial
  if (m.name !== 'bk_flat' || !s.isMeshStandardMaterial) return m
  let b = flatFloors.get(m)
  if (!b) {
    b = new MeshBasicMaterial({ name: m.name, color: s.color })
    flatFloors.set(m, b)
  }
  return b
}

const finishMaterials = (root: Object3D) => root.traverse((o) => {
  const mesh = o as Mesh
  if (!mesh.isMesh) return
  mesh.material = Array.isArray(mesh.material) ? mesh.material.map(flatToBasic) : flatToBasic(mesh.material)
  eachMaterial(mesh.material, finishMaterial)
})

/** Materials that fade need their own copy (baked GLBs often share one material between many meshes). */
const makeFadable = (mesh: Mesh) => {
  mesh.material = cloneMaterial(mesh.material)
  eachMaterial(mesh.material, (m) => {
    // transparent stays true: toggling it at runtime would not recompile the shader (OPAQUE define).
    m.userData.baseDepthWrite = m.depthWrite
    m.transparent = true
  })
}

const meshesOf = (root: Object3D): Mesh[] => {
  const out: Mesh[] = []
  root.traverse((o) => {
    if ((o as Mesh).isMesh) out.push(o as Mesh)
  })
  return out
}

/** Opacity 0..1 for every material under root; the root is hidden when fully transparent. */
export const applyOpacity = (root: Object3D, opacity: number) => {
  const solid = opacity >= 0.999
  for (const mesh of meshesOf(root)) {
    eachMaterial(mesh.material, (m) => {
      m.opacity = opacity
      m.depthWrite = solid && m.userData.baseDepthWrite !== false
    })
  }
  root.visible = opacity > 0.003
}

const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)

const loadGlb = (url: string, onProgress?: (p: number | null) => void): Promise<Group> =>
  new Promise((resolve, reject) => {
    loader.load(
      explorerAsset(url),
      (gltf) => resolve(gltf.scene),
      (e) => onProgress?.(e.lengthComputable && e.total > 0 ? e.loaded / e.total : null),
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
    )
  })

// --------------------------------------------------------------------------------------------------
// Main model
// --------------------------------------------------------------------------------------------------

export interface Fadable {
  root: Object3D
  kind: 'ext' | 'roof'
  block: string
  lvl: number
  /** Current opacity (0..1) and where it is heading. */
  cur: number
  target: number
}

export interface ModelAsset {
  root: Group
  /** Hidden `unit_<id>` pick volumes by unit id. */
  picks: Map<string, Object3D>
  fadables: Fadable[]
  meshes: Mesh[]
}

const EXT_RE = /^ext_([A-Za-z0-9]+)_(-?\d+)$/
const ROOF_RE = /^roof_([A-Za-z0-9]+)$/
const UNIT_PREFIX = 'unit_'

const prepareModel = (root: Group): ModelAsset => {
  finishMaterials(root)
  const picks = new Map<string, Object3D>()
  const fadables: Fadable[] = []
  const seen = new Set<Object3D>()
  root.traverse((obj) => {
    if (seen.has(obj)) return
    const name = obj.name
    if (name.startsWith(UNIT_PREFIX)) {
      const id = name.slice(UNIT_PREFIX.length)
      picks.set(id, obj)
      obj.traverse((o) => {
        seen.add(o)
        o.userData.unitId = id
        const mesh = o as Mesh
        if (mesh.isMesh) eachMaterial(mesh.material, (m) => (m.side = DoubleSide)) // DoubleSide: picks work from inside too
      })
      obj.visible = false
      return
    }
    const ext = EXT_RE.exec(name)
    const roof = ROOF_RE.exec(name)
    if (!ext && !roof) return
    obj.traverse((o) => {
      seen.add(o)
      if ((o as Mesh).isMesh) makeFadable(o as Mesh)
    })
    fadables.push({
      root: obj,
      kind: ext ? 'ext' : 'roof',
      block: (ext ?? roof)![1],
      lvl: ext ? Number(ext[2]) : 0,
      cur: 1,
      target: 1,
    })
  })
  root.updateMatrixWorld(true)
  const meshes = meshesOf(root).filter((m) => m.userData.unitId === undefined)
  return { root, picks, fadables, meshes }
}

interface Pending {
  promise: Promise<ModelAsset>
  listeners: Set<(p: number | null) => void>
  last: number | null
}
const modelCache = new Map<string, Pending>()

export const loadModel = (url: string, onProgress: (p: number | null) => void): Promise<ModelAsset> => {
  let entry = modelCache.get(url)
  if (!entry) {
    const pending: Pending = { promise: undefined as unknown as Promise<ModelAsset>, listeners: new Set(), last: 0 }
    pending.promise = loadGlb(url, (p) => {
      pending.last = p
      pending.listeners.forEach((fn) => fn(p))
    }).then(prepareModel)
    pending.promise.catch(() => modelCache.delete(url)) // a failed load can be retried
    modelCache.set(url, pending)
    entry = pending
  }
  entry.listeners.add(onProgress)
  onProgress(entry.last)
  const pending = entry
  return pending.promise.finally(() => pending.listeners.delete(onProgress))
}

// --------------------------------------------------------------------------------------------------
// Day / night: swap materials between same-named meshes
// --------------------------------------------------------------------------------------------------

const pathKey = (mesh: Object3D, root: Object3D): string => {
  const names: string[] = []
  for (let o: Object3D | null = mesh; o && o !== root; o = o.parent) names.push(o.name)
  return names.reverse().join('/')
}

const nightCache = new Map<string, Promise<Map<string, MatSet>>>()

const loadNightMaterials = (url: string): Promise<Map<string, MatSet>> => {
  let p = nightCache.get(url)
  if (!p) {
    p = loadGlb(url).then((scene) => {
      finishMaterials(scene)
      const map = new Map<string, MatSet>()
      for (const mesh of meshesOf(scene)) map.set(pathKey(mesh, scene), mesh.material)
      return map
    })
    p.catch(() => nightCache.delete(url))
    nightCache.set(url, p)
  }
  return p
}

/** Prepares night materials on every mesh of the model (userData.dayMat / nightMat). */
export const prepareNight = async (asset: ModelAsset, url: string): Promise<void> => {
  const map = await loadNightMaterials(url)
  for (const mesh of asset.meshes) {
    if (mesh.userData.dayMat === undefined) mesh.userData.dayMat = mesh.material
    if (mesh.userData.nightMat !== undefined) continue
    const night = map.get(pathKey(mesh, asset.root)) ?? map.get(mesh.name)
    if (!night) continue
    const fadable = asset.fadables.some((f) => f.root.getObjectById(mesh.id) !== undefined)
    if (fadable) {
      const copy = cloneMaterial(night)
      eachMaterial(copy, (m) => {
        m.userData.baseDepthWrite = m.depthWrite
        m.transparent = true
      })
      mesh.userData.nightMat = copy
    } else {
      mesh.userData.nightMat = night
    }
  }
}

export const applyNight = (asset: ModelAsset, night: boolean) => {
  for (const mesh of asset.meshes) {
    const day = mesh.userData.dayMat as MatSet | undefined
    if (day === undefined) continue // never prepared: still day
    const next = night ? ((mesh.userData.nightMat as MatSet | undefined) ?? day) : day
    mesh.material = next
  }
}

/** Back to the initial state (day materials, everything visible) when a cached model is reused. */
export const resetModel = (asset: ModelAsset) => {
  applyNight(asset, false)
  for (const f of asset.fadables) {
    f.cur = f.target = 1
    applyOpacity(f.root, 1)
  }
}

export const hasNightMaterials = (asset: ModelAsset): boolean => asset.meshes.some((m) => m.userData.nightMat !== undefined)

// --------------------------------------------------------------------------------------------------
// Interiors
// --------------------------------------------------------------------------------------------------

const interiorCache = new Map<string, Promise<Group>>()

export const loadInterior = (url: string): Promise<Group> => {
  let p = interiorCache.get(url)
  if (!p) {
    p = loadGlb(url).then((scene) => {
      finishMaterials(scene)
      for (const mesh of meshesOf(scene)) {
        mesh.material = cloneMaterial(mesh.material)
        eachMaterial(mesh.material, (m) => {
          m.userData.baseDepthWrite = m.depthWrite
          m.transparent = true
        })
      }
      return scene
    })
    p.catch(() => interiorCache.delete(url))
    interiorCache.set(url, p)
  }
  return p
}

// --------------------------------------------------------------------------------------------------
// Sky / environment
// --------------------------------------------------------------------------------------------------

export interface Sky {
  texture: Texture
  /** Colour of the horizon band, used as fog colour so the ground melts into the sky. */
  horizon: Color
}

const skyCache = new Map<string, Promise<Sky>>()

const horizonColor = (image: CanvasImageSource & { width: number; height: number }): Color => {
  const w = 64
  const h = 32
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return new Color('#e6ede8')
  ctx.drawImage(image, 0, 0, w, h)
  const row = ctx.getImageData(0, h / 2 - 3, w, 2).data // just above the horizon line
  let r = 0
  let g = 0
  let b = 0
  const n = row.length / 4
  for (let i = 0; i < row.length; i += 4) {
    r += row[i]
    g += row[i + 1]
    b += row[i + 2]
  }
  return new Color().setRGB(r / n / 255, g / n / 255, b / n / 255, SRGBColorSpace)
}

/** Equirectangular WebP sky; resolves once decoded. Cached, since textures outlive a renderer. */
export const loadSky = (url: string): Promise<Sky> => {
  let p = skyCache.get(url)
  if (!p) {
    p = new TextureLoader().loadAsync(explorerAsset(url)).then((texture) => {
      texture.mapping = EquirectangularReflectionMapping
      texture.colorSpace = SRGBColorSpace
      return { texture, horizon: horizonColor(texture.image as HTMLImageElement) }
    })
    p.catch(() => skyCache.delete(url))
    skyCache.set(url, p)
  }
  return p
}
