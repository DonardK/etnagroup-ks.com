/* Post-process a Blender-exported GLB for the Elsa explorer:
 *  - materials named bk_* become KHR_materials_unlit (baked, display-ready colour)
 *  - textures become WebP (EXT_texture_webp), quality given by --q (default 82)
 *  - geometry is quantised and meshopt-compressed (EXT_meshopt_compression)
 *
 * usage: NODE_PATH=<dir with node_modules> node glb_post.cjs in.glb out.glb [--q 82] [--max-tex 4096]
 * Needs: @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
 */
const { NodeIO } = require('@gltf-transform/core')
const { ALL_EXTENSIONS, KHRMaterialsUnlit, EXTTextureWebP } = require('@gltf-transform/extensions')
const { textureCompress, quantize, meshopt, prune, dedup, weld, mergeDocuments, unpartition } = require('@gltf-transform/functions')
const { MeshoptEncoder, MeshoptDecoder } = require('meshoptimizer')
const sharp = require('sharp')

const args = process.argv.slice(2)
const [inp, out] = args
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
const Q = Number(opt('--q', 82))
const MAXTEX = Number(opt('--max-tex', 4096))
const MERGE = opt('--merge', null)
const GRADE = opt('--grade-site', null) // "saturation,brightness,hue" for the baked ground texture

;(async () => {
  await MeshoptEncoder.ready
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  })
  const doc = await io.read(inp)
  const root = doc.getRoot()
  if (MERGE) {
    const other = await io.read(MERGE)
    mergeDocuments(doc, other)
    const scenes = root.listScenes()
    for (let i = 1; i < scenes.length; i++) {
      for (const n of scenes[i].listChildren()) scenes[0].addChild(n)
      scenes[i].dispose()
    }
  }
  if (GRADE) {
    const [sat, bri, hue] = GRADE.split(',').map(Number)
    for (const m of root.listMaterials()) {
      if (m.getName() === 'bk_elsa_site' && m.getBaseColorTexture()) {
        const tex = m.getBaseColorTexture()
        const out = await sharp(Buffer.from(tex.getImage())).modulate({ saturation: sat, brightness: bri, hue }).png().toBuffer()
        tex.setImage(new Uint8Array(out)).setMimeType('image/png')
      }
    }
  }
  const unlit = doc.createExtension(KHRMaterialsUnlit)
  for (const m of root.listMaterials()) {
    if (m.getName().startsWith('bk_')) {
      m.setExtension('KHR_materials_unlit', unlit.createUnlit())
      m.setMetallicFactor(0).setRoughnessFactor(1)
    }
    if (m.getName() === 'bk_leaf') m.setAlphaMode('MASK').setAlphaCutoff(0.5).setDoubleSided(true)
    if (m.getName().startsWith('glass')) {
      m.setMetallicFactor(0.0).setRoughnessFactor(0.05)
    }
  }
  await doc.transform(
    unpartition(),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: Q, resize: [MAXTEX, MAXTEX] }),
    quantize({ quantizePosition: 16, quantizeTexcoord: 16, quantizeNormal: 10, quantizeColor: 8 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  )
  await io.write(out, doc)
  const fs = require('fs')
  console.log('POST', inp, '->', out, (fs.statSync(inp).size / 1e6).toFixed(2), 'MB ->', (fs.statSync(out).size / 1e6).toFixed(2), 'MB')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
