import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { cpSync, existsSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

/**
 * Media that never ships in dist/ — served from R2 (https://media.etnagroup-ks.com) or local-only.
 * Paths are relative to client/public/. Cloudflare Pages has a 25 MiB/file limit.
 */
const R2_MEDIA_DIRS = [
  'visuals',
  'SVG Residences',
  'brand',
  'buildings',
  'home page',
  'tours', // 360° tour panoramas (scripts/build_tours.py -> R2 `tours/`)
  'explorer', // Elsa 3D explorer GLBs/posters (scripts/explorer -> R2 `explorer/`)
  '3D_Apartments', // local 3D-render working folder (~1.2 GB) — must never ship
  // Elsa Blloku D PDFs exceed the 25 MiB/file Pages limit; served from R2 via pdfUrl().
  join('Residences Apartments', 'Elsa Residence PDF', 'Elsa Blloku D'),
]
const R2_MEDIA_FILES = [
  'hero-video.mp4',
  'hero-video-1080.mp4',
  'hero-video-720.mp4',
  'hero-poster.webp',
  'hero-poster-720.webp',
]

const isExcluded = (rel: string) =>
  R2_MEDIA_FILES.includes(rel) ||
  R2_MEDIA_DIRS.some((dir) => rel === dir || rel.startsWith(dir + sep))

/**
 * Production builds copy public/ into dist/ ourselves (Vite's own publicDir copy is disabled in
 * build mode) so the R2-hosted folders above are never copied — copying 1+ GB on every build is slow.
 */
function copyPublicWithoutR2Media(): Plugin {
  let root = process.cwd()
  let outDir = 'dist'
  return {
    name: 'copy-public-without-r2-media',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = config.build.outDir
    },
    writeBundle() {
      const publicDir = join(root, 'public')
      if (!existsSync(publicDir)) return
      cpSync(publicDir, resolve(root, outDir), {
        recursive: true,
        filter: (src) => !isExcluded(relative(publicDir, src)),
      })
    },
  }
}

// https://vite.dev/config/
// base '/' so assets load from /assets/ on custom domain and donardk.github.io root
export default defineConfig(({ command }) => ({
  base: '/',
  // dev: serve public/ as usual; build: copyPublicWithoutR2Media() handles it
  publicDir: command === 'build' ? false : 'public',
  plugins: [react(), copyPublicWithoutR2Media()],
  server: {
    port: 5173,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // vendor-three (~675 kB, 170 kB gzip) is loaded only by the lazy /elsa-3d route, never by the home page.
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // Long-term caching: framework code changes rarely, so keep it out of the app chunk —
        // a content deploy then only invalidates the small app chunk. Pannellum (lazy tour chunk)
        // and everything else is intentionally left to Rollup's default splitting.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) {
            return 'vendor-react'
          }
          if (/[\\/]node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) {
            return 'vendor-motion'
          }
          // three.js is only used by the lazy /elsa-3d chunk; its own file keeps it cached across app deploys.
          // Add-ons (GLTFLoader, OrbitControls, meshopt decoder) live in three/examples and stay in this chunk too.
          if (/[\\/]node_modules[\\/]three[\\/]/.test(id)) return 'vendor-three'
          return undefined
        },
      },
    },
  },
}))
