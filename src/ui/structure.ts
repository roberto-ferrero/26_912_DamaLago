import { Mesh, type Material, type Object3D } from 'three/webgpu'

/** Parts of the set that can be hidden to see how it is built: label and names of their objects. */
const PARTS: [string, string[]][] = [
  ['Rose bush', ['bush']], ['Willow leaves', ['leaves']], ['Trunk and branches', ['boughs']], ['Banks', ['ground', 'fringe']], ['Backdrop', ['backdrop']], ['Irises', ['irises']], ['Flowers', ['flowers']],
  ['Ophelia', ['ophelia']], ['Water surface', ['surface']], ['Floating weed', ['weed']], ['River bed', ['bed']], ['Petals', ['petals', 'fallen']], ['Pollen', ['pollen']], ['Dragonflies', ['dragonflies']]
]

/** Switches for the control panel, over the finished scene. */
export function createStructure(scene: Object3D) {
  const materials = () => {
    const all = new Set<Material & { wireframe?: boolean }>()
    scene.traverse(o => { if (o instanceof Mesh) all.add(o.material) })
    return all
  }
  return {
    parts: PARTS.map(([label, names]) => ({
      label,
      get shown() { return names.some(name => scene.getObjectByName(name)?.visible) },
      set shown(on: boolean) { for (const name of names) scene.getObjectByName(name)!.visible = on }
    })),
    wire: {
      on: false,
      apply(on: boolean) {
        for (const material of materials()) {
          material.wireframe = on
          material.needsUpdate = true
        }
      }
    }
  }
}
