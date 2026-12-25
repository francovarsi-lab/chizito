import * as THREE from 'three';

/**
 * Lo del fondo (lejos, desenfocado) no necesita barniz ni terciopelo: MeshPhysicalMaterial → MeshStandardMaterial, que cuesta
 * bastante menos por píxel. El barniz se aproxima bajando la rugosidad. No toca vidrios ni materiales con shader propio.
 */
export function cheapen(root: THREE.Object3D): void {
  const done = new Map<THREE.Material, THREE.Material>();
  const swap = (m: THREE.Material): THREE.Material => {
    const p = m as THREE.MeshPhysicalMaterial;
    if (!p.isMeshPhysicalMaterial || p.transmission > 0 || Object.hasOwn(p, 'onBeforeCompile')) return m;
    let s = done.get(m) as THREE.MeshStandardMaterial | undefined;
    if (!s) {
      s = new THREE.MeshStandardMaterial().copy(p);
      s.roughness = THREE.MathUtils.lerp(p.roughness, p.clearcoatRoughness, p.clearcoat * 0.5);
      done.set(m, s);
    }
    return s;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
}
