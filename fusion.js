// Anime Run — fusion de maillages : plusieurs petites pièces deviennent un ou deux objets, avec la
// couleur inscrite dans chaque sommet. Le nombre d'objets à dessiner est ce qui coûte le plus
// cher sur un téléphone. Ne marche que pour des pièces opaques et sans texture, fixes entre elles.
import * as THREE from 'three';

let contour = null;                 // matériau des traits noirs
let toon = null;                    // matériaux communs à tout ce qui est fusionné
let uni = null;

export function installerFusion({ materiauContour, degradeToon }) {
  contour = materiauContour;
  toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: degradeToon });
  uni = new THREE.MeshBasicMaterial({ vertexColors: true });
}

// Parcourt les maillages d'un groupe sans entrer dans les sous-groupes articulés (« pivots »)
function parcourir(objet, pivots, action) {
  for (const enfant of objet.children) {
    if (pivots.has(enfant)) continue;
    if (enfant.isMesh) action(enfant);
    parcourir(enfant, pivots, action);
  }
}

// Renvoie les maillages fusionnés, placés comme dans « groupe ». userData.plages garde la trace de
// qui a donné quels sommets, pour pouvoir recolorer (voir recolorer)
export function fusionner(groupe, pivots = new Set()) {
  groupe.updateWorldMatrix(true, true);
  const inverse = groupe.matrixWorld.clone().invert();
  const lots = new Map();
  parcourir(groupe, pivots, (m) => {
    const genre = m.material === contour ? 'contour' : m.material.isMeshBasicMaterial ? 'uni' : 'toon';
    const cle = genre + (genre === 'contour' ? '' : m.castShadow);
    if (!lots.has(cle)) lots.set(cle, { genre, ombre: genre !== 'contour' && m.castShadow, pieces: [], sommets: 0 });
    const lot = lots.get(cle);
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    lot.pieces.push({ m, geo });
    lot.sommets += geo.attributes.position.count;
  });

  const v = new THREE.Vector3();
  const matrice = new THREE.Matrix4();
  const normale = new THREE.Matrix3();
  return [...lots.values()].map(({ genre, ombre, pieces, sommets }) => {
    const positions = new Float32Array(sommets * 3);
    const normales = genre === 'toon' ? new Float32Array(sommets * 3) : null;
    const plages = [];
    let i = 0;
    for (const { m, geo } of pieces) {
      matrice.multiplyMatrices(inverse, m.matrixWorld);
      normale.getNormalMatrix(matrice);
      const { position, normal } = geo.attributes;
      plages.push({ materiau: m.material, debut: i / 3, nombre: position.count });
      for (let k = 0; k < position.count; k++, i += 3) {
        v.fromBufferAttribute(position, k).applyMatrix4(matrice).toArray(positions, i);
        if (normales) v.fromBufferAttribute(normal, k).applyMatrix3(normale).normalize().toArray(normales, i);
      }
      if (geo !== m.geometry) geo.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if (normales) geo.setAttribute('normal', new THREE.BufferAttribute(normales, 3));
    const mesh = new THREE.Mesh(geo, { contour, uni, toon }[genre]);
    if (genre !== 'contour') {
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sommets * 3), 3));
      mesh.userData.plages = plages;
      recolorer(mesh);
    }
    mesh.userData.contour = genre === 'contour';
    mesh.castShadow = ombre;
    mesh.receiveShadow = genre === 'toon';
    return mesh;
  });
}

// Recopie la couleur actuelle des matériaux d'origine dans les sommets
export function recolorer(mesh) {
  const { color } = mesh.geometry.attributes;
  for (const { materiau: { color: { r, g, b } }, debut, nombre } of mesh.userData.plages) {
    for (let k = debut; k < debut + nombre; k++) color.setXYZ(k, r, g, b);
  }
  color.needsUpdate = true;
}

// Remplace le contenu d'un groupe par sa version fusionnée (les pivots restent articulés)
export function compacter(groupe, pivots = new Set()) {
  const fusion = fusionner(groupe, pivots);
  const aRetirer = groupe.children.filter((enfant) => !pivots.has(enfant));
  const geometries = new Set();
  parcourir(groupe, pivots, (m) => geometries.add(m.geometry));
  groupe.remove(...aRetirer);
  for (const geo of geometries) geo.dispose();
  if (fusion.length) groupe.add(...fusion);
  return groupe;
}
