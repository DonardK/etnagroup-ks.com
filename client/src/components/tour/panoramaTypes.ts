/** Minimal typing for the parts of Pannellum 2.5.6 the tour uses. */
export type PannellumView = number | 'same'

export interface PannellumViewer {
  loadScene(sceneId: string, pitch?: PannellumView, yaw?: PannellumView, hfov?: PannellumView): void
  getScene(): string
  /** true = loaded, false = loading, undefined = errored / not started. */
  isLoaded(): boolean | undefined
  getYaw(): number
  getHfov(): number
  setHfov(hfov: number, animated?: boolean | number): void
  resize(): void
  destroy(): void
  on(type: string, listener: (...args: unknown[]) => void): PannellumViewer
  isOrientationSupported(): boolean
  isOrientationActive(): boolean
  startOrientation(): void
  stopOrientation(): void
}

export interface PannellumScene {
  type: 'equirectangular'
  panorama: string
  yaw?: number
  pitch?: number
  hfov?: number
  /** Read from the scene being left when a scene change starts, and from the new one when it ends. */
  sceneFadeDuration?: number
}

export interface PannellumConfig {
  default: Record<string, unknown> & { firstScene: string }
  scenes: Record<string, PannellumScene>
}

declare global {
  interface Window {
    pannellum: {
      viewer(container: HTMLElement, config: PannellumConfig): PannellumViewer
    }
  }

  interface Navigator {
    connection?: { saveData?: boolean }
  }
}
