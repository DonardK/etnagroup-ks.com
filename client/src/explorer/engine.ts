// Imperative three.js engine of the Elsa 3D explorer. React owns the UI; this class owns the canvas, the
// camera, picking and every animation. It renders on demand: frames are scheduled only while something moves.
import {
  CanvasTexture,
  Color,
  DoubleSide,
  EdgesGeometry,
  Fog,
  FrontSide,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type BufferGeometry,
  type Object3D,
  AgXToneMapping,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  Raycaster,
  Scene,
  type Texture,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  applyNight,
  applyOpacity,
  hasNightMaterials,
  loadInterior,
  loadSky,
  loadModel,
  prepareNight,
  resetModel,
  type Fadable,
  type Sky,
  type ModelAsset,
} from './assets'
import type { ExplorerData, ExplorerUnit, Vec3 } from './types'

export type Mode = 'overview' | 'unit' | 'balcony'
export type BusyKind = 'interior' | 'night'

export interface EngineEvents {
  onHover(unitId: string | null): void
  onPick(unitId: string): void
  onInteract(): void
  onBusy(kind: BusyKind, busy: boolean): void
  onError(message: string): void
}

export interface Insets {
  left: number
  right: number
  top: number
  bottom: number
}

interface Pose {
  position: Vector3
  target: Vector3
  fov: number
}

interface Flight {
  from: Pose
  to: Pose
  start: number
  duration: number
  done: () => void
}

export interface FrameInfo {
  /** Rotation of the north arrow in degrees (clockwise), for the compass. */
  northDeg: number
  mode: Mode
}

const BASE_FOV = 40
const BALCONY_FOV = 68
const FADE_SECONDS = 0.45
const HOLD_BELOW_GROUND = 1.0
const AUTO_ROTATE_DELAY = 1500
const AUTO_ROTATE_MAX = 60_000

const SKY = {
  day: { top: '#b9d2e6', bottom: '#eef2ea', fog: '#e6ede8' },
  night: { top: '#0b1226', bottom: '#2b3552', fog: '#222b45' },
}

const ACCENT = '#657432'
const ACCENT_LIGHT = '#9bb53f'

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const v3 = (v: Vec3) => new Vector3(v[0], v[1], v[2])

const skyTexture = (top: string, bottom: string) => {
  const canvas = document.createElement('canvas')
  canvas.width = 2
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 2, 256)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  return tex
}

export const webglAvailable = (): boolean => {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

export class ExplorerEngine {
  readonly canvas: HTMLCanvasElement
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera: PerspectiveCamera
  private controls: OrbitControls
  private raycaster = new Raycaster()
  private disposed = false
  private raf = 0
  private lastTime = 0
  private resizeObserver: ResizeObserver
  private listeners = new Set<(info: FrameInfo) => void>()

  private asset: ModelAsset | null = null
  private overlayGroup = new Group()
  private overlays = new Map<string, Mesh>()
  private edgeCache = new Map<string, BufferGeometry>()
  private selEdges: LineSegments
  private hoverEdges: LineSegments
  private mats: Record<'match' | 'hover' | 'hoverDeep' | 'sel' | 'dim', MeshBasicMaterial>
  private interior: { url: string; group: Group; fade: Fadable } | null = null
  private interiorToken = 0
  private nightToken = 0
  private night = false
  private skyDay: CanvasTexture
  private skyNight: CanvasTexture
  private fog: Fog
  private pmrem: PMREMGenerator
  private skies: { day: Sky | null; night: Sky | null } = { day: null, night: null }
  private envMaps = new Map<Sky, Texture>()
  private hemi = new HemisphereLight('#ffffff', '#8a9080', 1.1)

  private mode: Mode = 'overview'
  private unit: ExplorerUnit | null = null
  private flight: Flight | null = null
  private reduced: boolean
  private phone: boolean
  private overviewPose: Pose

  private hoverId: string | null = null
  private previewId: string | null = null
  private matches: ReadonlySet<string> | null = null

  private interacted = false
  private idleSince = performance.now()
  private autoRotateStart = performance.now()
  private insetsTarget = { x: 0, y: 0 }
  private insetsCur = { x: 0, y: 0 }

  // balcony look-around
  private yaw = 0
  private pitch = 0
  private yawTarget = 0
  private pitchTarget = 0
  private baseHeading = 0
  private dragging: { x: number; y: number } | null = null
  private down: { x: number; y: number; t: number; id: number } | null = null
  private lastMove = 0

  constructor(
    private host: HTMLElement,
    private data: ExplorerData,
    private events: EngineEvents,
    opts: { reducedMotion: boolean; phone: boolean },
  ) {
    this.reduced = opts.reducedMotion
    this.phone = opts.phone

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'etna-explorer-canvas'
    this.canvas.setAttribute('aria-hidden', 'true')
    host.appendChild(this.canvas)

    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = SRGBColorSpace
    // PBR materials (glass, refl*) go through AgX; baked unlit materials opt out with toneMapped = false
    this.renderer.toneMapping = AgXToneMapping
    this.renderer.toneMappingExposure = 1
    this.pmrem = new PMREMGenerator(this.renderer)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.phone ? 1.5 : 2))

    this.camera = new PerspectiveCamera(BASE_FOV, 1, 0.3, data.camera.maxDistance * 6)
    this.resize() // the aspect ratio decides the starting distance
    const maxD = data.camera.maxDistance
    this.skyDay = skyTexture(SKY.day.top, SKY.day.bottom)
    this.skyNight = skyTexture(SKY.night.top, SKY.night.bottom)
    this.scene.background = this.skyDay
    this.fog = new Fog(new Color(SKY.day.fog), maxD * 1.05, maxD * 2.3)
    this.scene.fog = this.fog
    this.scene.add(this.hemi) // only visible while no environment map is loaded (see applySky)

    this.controls = new OrbitControls(this.camera, this.canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.rotateSpeed = 0.7
    this.controls.zoomSpeed = 0.9
    this.controls.panSpeed = 0.8
    this.controls.screenSpacePanning = false
    this.controls.autoRotateSpeed = 0.45
    this.controls.zoomToCursor = false
    this.controls.addEventListener('start', this.onControlStart)
    this.controls.addEventListener('change', this.invalidate)

    this.mats = {
      match: this.overlayMaterial(ACCENT, 0.5, false),
      hover: this.overlayMaterial(ACCENT_LIGHT, 0.6, false),
      hoverDeep: this.overlayMaterial(ACCENT_LIGHT, 0.4, true),
      sel: this.overlayMaterial(ACCENT, 0.16, true),
      dim: this.overlayMaterial('#1b2012', 0.52, true),
    }
    this.selEdges = this.edgeLines(ACCENT, true)
    this.hoverEdges = this.edgeLines('#f8f2dd', false)
    this.overlayGroup.renderOrder = 20
    this.scene.add(this.overlayGroup, this.selEdges, this.hoverEdges)

    this.overviewPose = this.computeOverviewPose()
    this.camera.fov = this.overviewPose.fov
    this.camera.updateProjectionMatrix()
    this.camera.position.copy(this.overviewPose.position)
    this.controls.target.copy(this.overviewPose.target)
    this.applyLimits('overview')
    this.camera.lookAt(this.controls.target)

    this.canvas.addEventListener('pointermove', this.onPointerMove)
    this.canvas.addEventListener('pointerleave', this.onPointerLeave)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('keydown', this.onKeyDown)
    this.canvas.addEventListener('webglcontextlost', this.onContextLost)
    this.canvas.addEventListener('webglcontextrestored', this.invalidate)
    document.addEventListener('visibilitychange', this.onVisibility)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(host)
  }

  // ----------------------------------------------------------------------------------------------
  // Public API
  // ----------------------------------------------------------------------------------------------

  async load(onProgress: (p: number | null) => void): Promise<void> {
    const [asset] = await Promise.all([loadModel(this.data.assets.model, onProgress), this.loadSkies('day')])
    if (this.disposed) return
    this.asset = asset
    resetModel(asset)
    this.scene.add(asset.root)
    this.buildOverlays(asset)
    this.applySky(false)
    this.idleSince = this.autoRotateStart = performance.now()
    this.invalidate()
    this.render()
  }

  get isNight() {
    return this.night
  }

  get currentMode(): Mode {
    return this.mode
  }

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced
    if (reduced) this.controls.autoRotate = false
  }

  /** Units that match the active filter glow in the overview; null = no filter. */
  setMatches(ids: ReadonlySet<string> | null) {
    this.matches = ids
    this.refreshOverlays()
  }

  /** Hover from the results list. */
  setPreview(id: string | null) {
    if (this.previewId === id) return
    this.previewId = id
    this.refreshOverlays()
  }

  setInsets(insets: Insets) {
    // content centre shift in px: the visible area is the canvas minus the panels
    this.insetsTarget = { x: (insets.right - insets.left) / 2, y: (insets.bottom - insets.top) / 2 }
    if (this.reduced) this.insetsCur = { ...this.insetsTarget }
    this.invalidate()
  }

  addFrameListener(fn: (info: FrameInfo) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Projects a model-space point to canvas pixels; false when it is behind the camera. */
  project(p: Vec3, out: { x: number; y: number }): boolean {
    const v = v3(p).project(this.camera)
    const w = this.host.clientWidth
    const h = this.host.clientHeight
    out.x = (v.x * 0.5 + 0.5) * w
    out.y = (-v.y * 0.5 + 0.5) * h
    return v.z < 1 && v.z > -1
  }

  showOverview(instant = false) {
    const wasMode = this.mode
    this.mode = 'overview'
    this.unit = null
    this.setHover(null)
    this.applyFloorFades(null)
    this.hideInterior()
    this.refreshOverlays()
    // "reset view" (already in the overview) goes to the default pose; coming back from a unit restores the last view
    const pose = wasMode === 'overview' ? this.computeOverviewPose() : this.overviewPose
    this.overviewPose = pose
    this.flyTo(pose, instant, () => {
      this.applyLimits('overview')
      this.autoRotateStart = performance.now()
      this.idleSince = performance.now()
    })
  }

  showUnit(unit: ExplorerUnit, instant = false) {
    const from = this.mode
    if (from === 'overview') this.overviewPose = this.currentPose()
    this.mode = 'unit'
    this.unit = unit
    this.setHover(null)
    this.applyFloorFades(unit)
    void this.showInterior(unit)
    this.refreshOverlays()
    this.flyTo(this.unitPose(unit), instant, () => this.applyLimits('unit'))
  }

  showBalcony(unit: ExplorerUnit) {
    if (!unit.balcony) return
    if (this.mode === 'overview') this.overviewPose = this.currentPose()
    this.mode = 'balcony'
    this.unit = unit
    this.setHover(null)
    this.refreshOverlays()
    const dir = v3(unit.balcony.dir).setY(0).normalize()
    const pos = v3(unit.balcony.pos)
    this.baseHeading = Math.atan2(dir.x, -dir.z)
    this.yaw = this.pitch = this.yawTarget = this.pitchTarget = 0
    this.flyTo({ position: pos, target: pos.clone().addScaledVector(dir, 10), fov: BALCONY_FOV }, false, () => {
      this.controls.enabled = false
    })
  }

  /** Rotates the camera so that it looks north, keeping elevation and distance. */
  resetNorth() {
    if (this.mode === 'balcony') return
    const target = this.controls.target.clone()
    const rel = this.camera.position.clone().sub(target)
    const horiz = Math.hypot(rel.x, rel.z)
    const [nx, nz] = this.data.north
    const len = Math.hypot(nx, nz) || 1
    const pos = new Vector3(target.x - (nx / len) * horiz, this.camera.position.y, target.z - (nz / len) * horiz)
    this.flyTo({ position: pos, target, fov: this.baseFov() }, false, () => this.applyLimits(this.mode))
  }

  async setNight(on: boolean): Promise<void> {
    const url = this.data.assets.night
    const asset = this.asset
    if (!url || !asset) return
    const token = ++this.nightToken
    if (on && !hasNightMaterials(asset)) {
      this.events.onBusy('night', true)
      try {
        await Promise.all([prepareNight(asset, url), this.loadSkies('night')])
      } catch {
        this.events.onError('night')
        return
      } finally {
        this.events.onBusy('night', false)
      }
      if (this.disposed || token !== this.nightToken) return
    }
    this.night = on
    applyNight(asset, on)
    this.applySky(on)
    this.invalidate()
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.resizeObserver.disconnect()
    this.controls.removeEventListener('start', this.onControlStart)
    this.controls.removeEventListener('change', this.invalidate)
    this.controls.dispose()
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('keydown', this.onKeyDown)
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.invalidate)
    document.removeEventListener('visibilitychange', this.onVisibility)
    if (this.asset) {
      resetModel(this.asset)
      this.scene.remove(this.asset.root)
    }
    if (this.interior) this.scene.remove(this.interior.group)
    Object.values(this.mats).forEach((m) => m.dispose())
    this.edgeCache.forEach((g) => g.dispose())
    this.pmrem.dispose()
    this.skyDay.dispose()
    this.skyNight.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.canvas.remove()
    this.listeners.clear()
  }

  // ----------------------------------------------------------------------------------------------
  // Frame loop
  // ----------------------------------------------------------------------------------------------

  /** Schedules a frame (used by overlays that need a fresh projection). */
  requestFrame() {
    this.invalidate()
  }

  private invalidate = () => {
    if (this.raf || this.disposed || document.hidden) return
    this.raf = requestAnimationFrame(this.tick)
  }

  private tick = (time: number) => {
    this.raf = 0
    if (this.disposed) return
    const dt = this.lastTime ? Math.min((time - this.lastTime) / 1000, 0.1) : 0.016
    this.lastTime = time
    let active = false

    if (this.flight) {
      active = true
      this.stepFlight(performance.now())
    } else if (this.mode === 'balcony') {
      active = this.stepLook(dt) || active
    } else {
      this.controls.autoRotate = this.autoRotateWanted()
      if (this.controls.autoRotate) active = true
      this.limitPolar()
      if (this.controls.update(dt)) active = true
      this.clampTarget()
    }

    if (this.stepFades(dt)) active = true
    if (this.stepInsets(dt)) active = true

    this.render()
    this.emitFrame()
    this.lastTime = active ? time : 0
    if (active) this.invalidate()
  }

  private render() {
    this.renderer.render(this.scene, this.camera)
  }

  private emitFrame() {
    if (!this.listeners.size) return
    const fwd = this.camera.getWorldDirection(new Vector3())
    const heading = Math.atan2(fwd.x, -fwd.z)
    const [nx, nz] = this.data.north
    const north = Math.atan2(nx, -nz)
    const info: FrameInfo = { northDeg: MathUtils.radToDeg(north - heading), mode: this.mode }
    this.listeners.forEach((fn) => fn(info))
  }

  private autoRotateWanted(): boolean {
    if (this.mode !== 'overview' || this.interacted || this.reduced || this.flight) return false
    const now = performance.now()
    return now - this.idleSince > AUTO_ROTATE_DELAY && now - this.autoRotateStart < AUTO_ROTATE_MAX
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth)
    const h = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.applyViewOffset()
    this.invalidate()
  }

  private onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
      this.lastTime = 0
    } else {
      this.invalidate()
    }
  }

  private onContextLost = (e: Event) => e.preventDefault()

  // ----------------------------------------------------------------------------------------------
  // Camera
  // ----------------------------------------------------------------------------------------------

  private currentPose(): Pose {
    return { position: this.camera.position.clone(), target: this.controls.target.clone(), fov: this.camera.fov }
  }

  /** On narrow portrait screens the whole building must still fit: move the camera back. */
  /** Portrait screens also get a wider field of view, so the building keeps its size without flying out to the horizon. */
  private baseFov(): number {
    const a = this.camera.aspect
    return a >= 1.15 ? BASE_FOV : Math.min(66, BASE_FOV * Math.sqrt(1.15 / a))
  }

  private aspectScale(): number {
    const a = this.camera.aspect
    return a >= 1.15 ? 1 : Math.min(1.5, Math.sqrt(1.15 / a))
  }

  private computeOverviewPose(): Pose {
    const c = this.data.camera
    const target = v3(c.target)
    const rel = v3(c.position).sub(target)
    const maxLen = c.maxDistance * 0.95
    const len = Math.min(rel.length() * this.aspectScale(), maxLen)
    rel.setLength(len)
    return { position: target.clone().add(rel), target, fov: this.baseFov() }
  }

  /** 3/4 view from outside the block, looking down on the unit. */
  private unitPose(unit: ExplorerUnit): Pose {
    const [a, b] = unit.bbox
    const size = Math.max(b[0] - a[0], b[2] - a[2], 6)
    const target = v3(unit.center)
    target.y = a[1] + 0.9
    // direction away from the middle of the block, so the camera sits outside the building
    const mates = this.data.units.filter((u) => u.block === unit.block)
    const cx = mates.reduce((s, u) => s + u.center[0], 0) / mates.length
    const cz = mates.reduce((s, u) => s + u.center[2], 0) / mates.length
    const dir = new Vector3(unit.center[0] - cx, 0, unit.center[2] - cz)
    if (dir.length() < 1) dir.set(this.camera.position.x - target.x, 0, this.camera.position.z - target.z)
    dir.normalize()
    const dist = Math.max(30, size * 3.1) * Math.min(1.9, this.aspectScale())
    const el = MathUtils.degToRad(52)
    const position = new Vector3(
      target.x + dir.x * Math.cos(el) * dist,
      target.y + Math.sin(el) * dist,
      target.z + dir.z * Math.cos(el) * dist,
    )
    return { position, target, fov: this.baseFov() }
  }

  private applyLimits(mode: Mode) {
    const c = this.data.camera
    const c1 = this.controls
    if (mode === 'unit') {
      c1.minDistance = 7
      c1.maxDistance = 70
      c1.minPolarAngle = MathUtils.degToRad(12)
      c1.maxPolarAngle = MathUtils.degToRad(80)
      c1.enablePan = false
    } else {
      c1.minDistance = c.minDistance
      c1.maxDistance = c.maxDistance
      c1.minPolarAngle = MathUtils.degToRad(c.minPolarDeg ?? 8)
      c1.maxPolarAngle = MathUtils.degToRad(c.maxPolarDeg ?? 86)
      c1.enablePan = true
    }
    c1.enabled = mode !== 'balcony'
  }

  /** Keeps the camera above the ground even when the visitor pans the target down. */
  private limitPolar() {
    if (this.mode === 'unit') return
    const c = this.data.camera
    const dist = this.camera.position.distanceTo(this.controls.target)
    const jsonMax = MathUtils.degToRad(c.maxPolarDeg ?? 86)
    const groundMax = Math.acos(MathUtils.clamp((HOLD_BELOW_GROUND - this.controls.target.y) / Math.max(dist, 0.01), -1, 1))
    this.controls.maxPolarAngle = Math.max(this.controls.minPolarAngle + 0.05, Math.min(jsonMax, groundMax))
  }

  /** Panning cannot leave the site. */
  private clampTarget() {
    if (this.mode !== 'overview') return
    const t = this.controls.target
    const c = this.data.camera.target
    const limit = this.data.camera.maxDistance * 0.35
    const dx = MathUtils.clamp(t.x, c[0] - limit, c[0] + limit) - t.x
    const dz = MathUtils.clamp(t.z, c[2] - limit, c[2] + limit) - t.z
    const dy = MathUtils.clamp(t.y, 0, c[1] + limit * 0.5) - t.y
    if (dx || dy || dz) {
      t.x += dx
      t.y += dy
      t.z += dz
      this.camera.position.x += dx
      this.camera.position.y += dy
      this.camera.position.z += dz
    }
  }

  private flyTo(to: Pose, instant: boolean, done: () => void) {
    const from = this.currentPose()
    this.controls.enabled = false
    this.controls.autoRotate = false
    const dist = from.position.distanceTo(to.position)
    const duration = instant || this.reduced ? 0 : MathUtils.clamp(0.9 + dist / 110, 1.0, 1.9) * 1000
    this.flight = { from, to, start: performance.now(), duration, done }
    if (duration === 0) this.stepFlight(performance.now())
    this.invalidate()
  }

  private stepFlight(now: number) {
    const f = this.flight
    if (!f) return
    const u = f.duration === 0 ? 1 : MathUtils.clamp((now - f.start) / f.duration, 0, 1)
    const e = easeInOutCubic(u)
    // orbit-like path: the offset from the target rotates and scales, so the camera never cuts through buildings
    const target = f.from.target.clone().lerp(f.to.target, e)
    const rel0 = f.from.position.clone().sub(f.from.target)
    const rel1 = f.to.position.clone().sub(f.to.target)
    const len = MathUtils.lerp(rel0.length(), rel1.length(), e)
    const q = new Quaternion().setFromUnitVectors(rel0.clone().normalize(), rel1.clone().normalize())
    const step = new Quaternion().slerp(q, e)
    const dir = rel0.normalize().applyQuaternion(step)
    this.camera.position.copy(target).addScaledVector(dir, len)
    this.camera.fov = MathUtils.lerp(f.from.fov, f.to.fov, e)
    this.camera.updateProjectionMatrix()
    this.applyViewOffset()
    this.camera.lookAt(target)
    if (u >= 1) {
      this.flight = null
      this.controls.target.copy(f.to.target)
      this.camera.position.copy(f.to.position)
      this.camera.lookAt(f.to.target)
      this.lastTime = 0
      f.done()
      if (this.controls.enabled) this.controls.update()
    } else {
      this.controls.target.copy(target)
    }
  }

  // Balcony: free look from a fixed point, yaw +-100 deg, pitch +-35 deg.
  private stepLook(dt: number): boolean {
    const k = this.reduced ? 1 : Math.min(1, dt * 12)
    this.yaw += (this.yawTarget - this.yaw) * k
    this.pitch += (this.pitchTarget - this.pitch) * k
    const moving = Math.abs(this.yawTarget - this.yaw) > 1e-4 || Math.abs(this.pitchTarget - this.pitch) > 1e-4
    this.lookAtHeading()
    return moving
  }

  private lookAtHeading() {
    const h = this.baseHeading + this.yaw
    const p = this.pitch
    const look = new Vector3(Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p))
    this.camera.lookAt(this.camera.position.clone().add(look))
    this.controls.target.copy(this.camera.position).addScaledVector(look, 10)
  }

  private look(dYawDeg: number, dPitchDeg: number) {
    this.yawTarget = MathUtils.clamp(this.yawTarget + MathUtils.degToRad(dYawDeg), -MathUtils.degToRad(100), MathUtils.degToRad(100))
    this.pitchTarget = MathUtils.clamp(this.pitchTarget + MathUtils.degToRad(dPitchDeg), -MathUtils.degToRad(35), MathUtils.degToRad(35))
    this.invalidate()
  }

  private applyViewOffset() {
    const w = this.host.clientWidth
    const h = this.host.clientHeight
    const { x, y } = this.insetsCur
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) {
      if (this.camera.view?.enabled) this.camera.clearViewOffset()
    } else {
      // shifting the sub-window left/up moves the scene right/down by the inset
      this.camera.setViewOffset(w, h, x, y, w, h)
    }
  }

  private stepInsets(dt: number): boolean {
    const t = this.insetsTarget
    const c = this.insetsCur
    if (Math.abs(t.x - c.x) < 0.5 && Math.abs(t.y - c.y) < 0.5) {
      if (c.x !== t.x || c.y !== t.y) {
        c.x = t.x
        c.y = t.y
        this.applyViewOffset()
      }
      return false
    }
    const k = this.reduced ? 1 : 1 - Math.exp(-dt * 9)
    c.x += (t.x - c.x) * k
    c.y += (t.y - c.y) * k
    this.applyViewOffset()
    return true
  }

  // ----------------------------------------------------------------------------------------------
  // Fades, interiors, night
  // ----------------------------------------------------------------------------------------------

  private applyFloorFades(unit: ExplorerUnit | null) {
    if (!this.asset) return
    for (const f of this.asset.fadables) {
      const hidden = !!unit && f.block === unit.block && (f.kind === 'roof' || f.lvl > unit.lvl)
      f.target = hidden ? 0 : 1
      if (this.reduced) {
        f.cur = f.target
        applyOpacity(f.root, f.cur)
      }
    }
    this.invalidate()
  }

  private stepFades(dt: number): boolean {
    let moving = false
    const rate = dt / FADE_SECONDS
    const entries = this.asset ? [...this.asset.fadables] : []
    if (this.interior) entries.push(this.interior.fade)
    for (const f of entries) {
      if (f.cur === f.target) continue
      f.cur = f.cur < f.target ? Math.min(f.target, f.cur + rate) : Math.max(f.target, f.cur - rate)
      applyOpacity(f.root, f.cur)
      if (f.cur !== f.target) moving = true
    }
    return moving
  }

  private async showInterior(unit: ExplorerUnit) {
    const info = this.data.assets.interiors[`${unit.block}_${unit.lvl}`]
    const token = ++this.interiorToken
    if (!info) {
      this.hideInterior()
      return
    }
    const cur = this.interior
    if (cur && cur.url === info.url && cur.group.position.y === info.offset[1] && cur.fade.target === 1) {
      this.events.onBusy('interior', false)
      return
    }
    this.events.onBusy('interior', true)
    try {
      const loaded = await loadInterior(info.url)
      if (this.disposed || token !== this.interiorToken) return
      if (this.interior && this.interior.group !== loaded) {
        this.interior.fade.cur = this.interior.fade.target = 0 // the other typical floor goes away at once
        applyOpacity(this.interior.group, 0)
      }
      if (!this.scene.children.includes(loaded)) this.scene.add(loaded)
      loaded.position.set(...info.offset)
      loaded.updateMatrixWorld(true)
      const fade: Fadable = { root: loaded, kind: 'ext', block: unit.block, lvl: unit.lvl, cur: this.reduced ? 1 : 0, target: 1 }
      this.interior = { url: info.url, group: loaded, fade }
      applyOpacity(loaded, fade.cur)
      this.invalidate()
    } catch {
      if (token === this.interiorToken) this.events.onError('interior')
    } finally {
      if (token === this.interiorToken) this.events.onBusy('interior', false)
    }
  }

  private hideInterior() {
    this.interiorToken++
    this.events.onBusy('interior', false)
    if (!this.interior) return
    this.interior.fade.target = 0
    if (this.reduced) {
      this.interior.fade.cur = 0
      applyOpacity(this.interior.group, 0)
    }
    this.invalidate()
  }

  /** Loads the equirect sky for day or night when the model provides one; failures fall back to the gradient. */
  private async loadSkies(kind: 'day' | 'night') {
    const url = kind === 'day' ? this.data.assets.environment : this.data.assets.environmentNight
    if (!url || this.skies[kind]) return
    try {
      const sky = await loadSky(url)
      if (this.disposed) return
      this.skies[kind] = sky
      this.envMaps.set(sky, this.pmrem.fromEquirectangular(sky.texture).texture)
    } catch {
      /* gradient fallback */
    }
  }

  /** Background, reflection map, fog and the fallback light for day or night. */
  private applySky(night: boolean) {
    const sky = night ? this.skies.night : this.skies.day
    if (sky) {
      this.scene.background = sky.texture
      this.scene.environment = this.envMaps.get(sky) ?? null
      this.scene.environmentIntensity = 1
      this.fog.color.copy(sky.horizon)
      this.hemi.visible = false
      return
    }
    // no sky for this mode: gradient background; at night reuse the day reflections, dimmed
    this.scene.background = night ? this.skyNight : this.skyDay
    this.fog.color.set(night ? SKY.night.fog : SKY.day.fog)
    const dayEnv = this.skies.day ? this.envMaps.get(this.skies.day) ?? null : null
    this.scene.environment = dayEnv
    this.scene.environmentIntensity = night ? 0.15 : 1
    this.hemi.visible = !dayEnv
    this.hemi.intensity = night ? 0.25 : 1.1
  }

  // ----------------------------------------------------------------------------------------------
  // Overlays (hover / filter glow / selection / dimming)
  // ----------------------------------------------------------------------------------------------

  private overlayMaterial(color: string, opacity: number, depthTest: boolean) {
    return new MeshBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthTest,
      depthWrite: false,
      side: depthTest ? FrontSide : DoubleSide,
      fog: false,
      toneMapped: false,
    })
  }

  private edgeLines(color: string, depthTest: boolean) {
    const lines = new LineSegments(undefined, new LineBasicMaterial({ color, depthTest, transparent: true, opacity: 0.95, fog: false, toneMapped: false }))
    lines.visible = false
    lines.matrixAutoUpdate = false
    lines.renderOrder = 21
    return lines
  }

  private buildOverlays(asset: ModelAsset) {
    this.overlayGroup.clear()
    this.overlays.clear()
    for (const [id, root] of asset.picks) {
      let geometry: BufferGeometry | null = null
      let matrix = root.matrixWorld
      root.traverse((o) => {
        if (!geometry && (o as Mesh).isMesh) {
          geometry = (o as Mesh).geometry
          matrix = o.matrixWorld
        }
      })
      if (!geometry) continue
      const mesh = new Mesh(geometry, this.mats.match)
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(matrix)
      mesh.matrixWorld.copy(matrix)
      mesh.visible = false
      mesh.renderOrder = 20
      mesh.userData.unitId = id
      this.overlayGroup.add(mesh)
      this.overlays.set(id, mesh)
    }
  }

  private edgesOf(id: string): BufferGeometry | null {
    const overlay = this.overlays.get(id)
    if (!overlay) return null
    let g = this.edgeCache.get(id)
    if (!g) {
      g = new EdgesGeometry(overlay.geometry, 20)
      this.edgeCache.set(id, g)
    }
    return g
  }

  private setEdges(lines: LineSegments, id: string | null) {
    const g = id ? this.edgesOf(id) : null
    if (!g || !id) {
      lines.visible = false
      return
    }
    lines.geometry = g
    lines.matrix.copy(this.overlays.get(id)!.matrix)
    lines.matrixWorld.copy(lines.matrix)
    lines.visible = true
  }

  private refreshOverlays() {
    const unit = this.unit
    const hover = this.hoverId ?? this.previewId
    let selectedEdges: string | null = null
    let hoverEdges: string | null = null
    for (const [id, mesh] of this.overlays) {
      let mat: MeshBasicMaterial | null = null
      if (this.mode !== 'overview' && unit) {
        const info = id === unit.id ? 'sel' : this.sameFloor(id, unit) ? 'dim' : null
        if (info) mat = this.mats[info]
        if (id === unit.id) selectedEdges = id
        if (id === hover && id !== unit.id && info) {
          mat = this.mats.hoverDeep
          hoverEdges = id
        }
      } else if (id === hover) {
        mat = this.mats.hover
        hoverEdges = id
      } else if (this.matches?.has(id)) {
        mat = this.mats.match
      }
      mesh.visible = !!mat
      if (mat) mesh.material = mat
    }
    this.setEdges(this.selEdges, selectedEdges)
    this.setEdges(this.hoverEdges, hoverEdges)
    this.invalidate()
  }

  private sameFloor(id: string, unit: ExplorerUnit): boolean {
    const u = this.data.units.find((x) => x.id === id)
    return !!u && u.block === unit.block && u.lvl === unit.lvl
  }

  // ----------------------------------------------------------------------------------------------
  // Picking and input
  // ----------------------------------------------------------------------------------------------

  private pickCandidates(): Object3D[] {
    if (!this.asset || this.mode === 'balcony') return []
    const unit = this.unit
    const out: Object3D[] = []
    for (const [id, root] of this.asset.picks) {
      if (this.mode === 'unit' && unit && !this.sameFloor(id, unit)) continue
      out.push(root)
    }
    return out
  }

  /**
   * Exterior shells (facade, roof) of every block except `exceptBlock` that are currently shown.
   * They hide unit volumes behind them; the unit's own block is skipped, because its pick volume sits
   * just inside its own facade and balconies, so that shell must stay "transparent" to picking.
   */
  private occluders(exceptBlock: string): Object3D[] {
    if (!this.asset) return []
    const out: Object3D[] = []
    for (const f of this.asset.fadables) {
      if (f.block !== exceptBlock && f.root.visible && f.cur >= 0.5) out.push(f.root)
    }
    return out
  }

  /** Only the nearest thing under the pointer counts: a unit hidden behind another building is not picked. */
  private pickAt(clientX: number, clientY: number): string | null {
    const rect = this.canvas.getBoundingClientRect()
    const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1))
    this.raycaster.setFromCamera(ndc, this.camera)
    // Pick volumes are cheap (low poly). The facades are not, so they are tested only when a unit was hit,
    // and only up to that hit's distance.
    const hit = this.raycaster.intersectObjects(this.pickCandidates(), true).find((h) => h.object.userData.unitId !== undefined)
    if (!hit) return null
    const id = hit.object.userData.unitId as string
    const block = this.data.units.find((u) => u.id === id)?.block
    if (block === undefined) return id
    const far = this.raycaster.far
    this.raycaster.far = hit.distance - 0.05
    const blocked = this.raycaster.intersectObjects(this.occluders(block), true).length > 0
    this.raycaster.far = far
    return blocked ? null : id
  }

  private setHover(id: string | null) {
    if (this.hoverId === id) return
    this.hoverId = id
    this.canvas.style.cursor = id ? 'pointer' : ''
    this.events.onHover(id)
    this.refreshOverlays()
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.mode === 'balcony') {
      if (this.dragging) {
        this.look(-(e.clientX - this.dragging.x) * 0.22, (e.clientY - this.dragging.y) * 0.22)
        this.dragging = { x: e.clientX, y: e.clientY }
      }
      return
    }
    if (e.pointerType !== 'mouse' || this.flight || e.buttons) return
    const now = performance.now()
    if (now - this.lastMove < 30) return
    this.lastMove = now
    this.setHover(this.pickAt(e.clientX, e.clientY))
  }

  private onPointerLeave = () => this.setHover(null)

  private onPointerDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }
    if (this.mode === 'balcony' && e.button === 0) {
      this.dragging = { x: e.clientX, y: e.clientY }
      this.canvas.setPointerCapture(e.pointerId)
      this.interactionStarted()
    }
  }

  private onPointerUp = (e: PointerEvent) => {
    this.dragging = null
    const d = this.down
    this.down = null
    if (!d || d.id !== e.pointerId || this.mode === 'balcony' || this.flight) return
    if (e.target !== this.canvas || e.button !== 0) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 600) return
    const id = this.pickAt(e.clientX, e.clientY)
    if (id) this.events.onPick(id)
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.mode !== 'balcony' || e.defaultPrevented) return
    const tag = (e.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
    const step = 6
    if (e.key === 'ArrowLeft') this.look(-step, 0)
    else if (e.key === 'ArrowRight') this.look(step, 0)
    else if (e.key === 'ArrowUp') this.look(0, step)
    else if (e.key === 'ArrowDown') this.look(0, -step)
    else return
    e.preventDefault()
  }

  private onControlStart = () => {
    this.interactionStarted()
  }

  private interactionStarted() {
    this.idleSince = performance.now()
    if (!this.interacted) {
      this.interacted = true
      this.events.onInteract()
    }
    this.controls.autoRotate = false
    this.invalidate()
  }
}
