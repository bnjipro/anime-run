// Anime Run — décors : ciel, horizon et bords de piste des 3 pistes.
//
// Une piste = une entrée de PISTES (couleurs, lumières, ambiance) + une fonction « border » qui
// garnit un morceau de piste + une fonction « horizon » pour le décor lointain. Chaque décor est
// construit à sa première utilisation, puis gardé.
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
const LONGUEUR_SEGMENT = 10;        // longueur d'un morceau de piste
const NB_SEGMENTS = 14;             // morceaux recyclés en boucle
const NB_NUAGES = 9;
const LARGEUR_CHAINE = 500;         // longueur des décors lointains avant de boucler

// « flocons » : ce qui vole dans l'air. taille et chute sont par rapport à un pétale ;
// « tourne » : tournoie en tombant (sinon reste droit, comme la pluie)
export const PISTES = {
  cerisiers: {
    nom: 'Forêt de cerisiers', icone: '🌸',
    ciel: [0x3d2f7f, 0xff7fae, 0xffb86b], brume: 0xffc0a8,
    astre: { couleur: 0xfff0b8, x: 30, y: 34, r: 16 },
    ambiante: [0xffe0ec, 0x8a6ac0, 1.15], directe: [0xffe2c4, 2.1],
    nuage: [0xffe8f0, 0x6a3550],
    piste: [0xffe9b8, 0xffd98a], ligne: 0xffffff, bord: 0xff4f8b, sol: 0x7fd67a,
    flocons: { couleur: 0xffc6de, taille: [1, 1], chute: 1, tourne: true },
    border: borderCerisiers, horizon: horizonMontagnes,
  },
  ville: {
    nom: 'Ville néon', icone: '🌃',
    ciel: [0x0d0b33, 0x46208f, 0xe0489f], brume: 0x4a2490,
    astre: { couleur: 0xffe6fb, x: -34, y: 52, r: 11 },
    ambiante: [0xc4c8ff, 0x7a3fc0, 1.5], directe: [0xdcd8ff, 1.7],
    nuage: [0x8a5fd0, 0x2b1460],
    piste: [0x3a3270, 0x332b64], ligne: 0x3ee8ff, bord: 0xff3fae, sol: 0x241d4d, neon: true,
    flocons: { couleur: 0x9fdcff, taille: [0.16, 4.5], chute: 11, tourne: false },
    border: borderVille, horizon: horizonVille,
  },
  plage: {
    nom: 'Plage au couchant', icone: '🏖️',
    ciel: [0x35358f, 0xff6f86, 0xffcf6b], brume: 0xffb884,
    astre: { couleur: 0xfff3b0, x: -16, y: 13, r: 21 },
    ambiante: [0xffe6d0, 0xb07a9a, 1.2], directe: [0xffdcae, 2.2],
    nuage: [0xffd9c9, 0x7a3a50],
    piste: [0xe0a468, 0xd4955a], ligne: 0xfff6dc, bord: 0x22b8c0, sol: 0xffe2a6,
    flocons: { couleur: 0xfff0b0, taille: [0.45, 0.7], chute: 0.35, tourne: true },
    border: borderPlage, horizon: horizonPlage,
  },
};

const hasard = (a, b) => a + Math.random() * (b - a);
const auHasard = (liste) => liste[Math.floor(Math.random() * liste.length)];

let o = null;                       // outils prêtés par jeu.js
let largeurPiste = 0;
let actuelle = null;                // décor affiché : { nom, piste, segments, fond, mobiles }
const decors = {};

// ---------------------------------------------------------------------------
// Fusion : tout ce qui est fixe dans un morceau de piste devient 3 ou 4 objets seulement, avec la
// couleur inscrite dans chaque sommet. C'est ce qui coûte le plus cher sur un téléphone.
// ---------------------------------------------------------------------------
const materiauxFusion = {};

function materiauFusion(genre) {
  materiauxFusion[genre] ??= genre === 'uni'
    ? new THREE.MeshBasicMaterial({ vertexColors: true })
    : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: o.degradeToon });
  return materiauxFusion[genre];
}

function fusionner(groupe) {
  groupe.updateMatrixWorld(true);
  const inverse = groupe.matrixWorld.clone().invert();
  const lots = new Map();
  groupe.traverse((m) => {
    if (!m.isMesh) return;
    const contour = m.material === o.materiauContour;
    const genre = contour ? 'contour' : m.material.isMeshBasicMaterial ? 'uni' : 'toon';
    const cle = genre + (contour ? '' : m.castShadow);
    if (!lots.has(cle)) lots.set(cle, { genre, ombre: !contour && m.castShadow, meshes: [], sommets: 0 });
    const lot = lots.get(cle);
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    lot.meshes.push({ m, geo });
    lot.sommets += geo.attributes.position.count;
  });

  const resultat = new THREE.Group();
  const v = new THREE.Vector3();
  const matrice = new THREE.Matrix4();
  const normale = new THREE.Matrix3();
  for (const { genre, ombre, meshes, sommets } of lots.values()) {
    const positions = new Float32Array(sommets * 3);
    const normales = genre === 'toon' ? new Float32Array(sommets * 3) : null;
    const couleurs = genre === 'contour' ? null : new Float32Array(sommets * 3);
    let i = 0;
    for (const { m, geo } of meshes) {
      matrice.multiplyMatrices(inverse, m.matrixWorld);
      normale.getNormalMatrix(matrice);
      const { r, g, b } = m.material.color;
      const { position, normal } = geo.attributes;
      for (let k = 0; k < position.count; k++, i += 3) {
        v.fromBufferAttribute(position, k).applyMatrix4(matrice).toArray(positions, i);
        if (normales) v.fromBufferAttribute(normal, k).applyMatrix3(normale).normalize().toArray(normales, i);
        if (couleurs) couleurs.set([r, g, b], i);
      }
      if (geo !== m.geometry) geo.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if (normales) geo.setAttribute('normal', new THREE.BufferAttribute(normales, 3));
    if (couleurs) geo.setAttribute('color', new THREE.BufferAttribute(couleurs, 3));
    const mesh = new THREE.Mesh(geo, genre === 'contour' ? o.materiauContour : materiauFusion(genre));
    mesh.castShadow = ombre;
    if (genre === 'contour') mesh.visible = contoursVisibles;
    mesh.userData.contour = genre === 'contour';
    mesh.receiveShadow = genre === 'toon';
    resultat.add(mesh);
  }
  return resultat;
}

// ---------------------------------------------------------------------------
// Petites pièces de décor
// ---------------------------------------------------------------------------
const materiauxUnis = new Map();
function uni(couleur) { // couleur pure, sans ombre : néons, fenêtres allumées
  if (!materiauxUnis.has(couleur)) materiauxUnis.set(couleur, new THREE.MeshBasicMaterial({ color: couleur }));
  return materiauxUnis.get(couleur);
}

const poser = (mesh, x, y, z) => {
  mesh.position.set(x, y, z);
  return mesh;
};

function neon(l, h, p, couleur) {
  return new THREE.Mesh(new THREE.BoxGeometry(l, h, p), uni(couleur));
}

function petiteBoule(r, couleur) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), o.toon(couleur));
}

// ---------------------------------------------------------------------------
// Bords de piste. x est la distance depuis le bord, « cote » vaut -1 (gauche) ou 1 (droite)
// ---------------------------------------------------------------------------
const bordX = (cote, x) => cote * (largeurPiste / 2 + x);
const auLong = () => (Math.random() - 0.5) * LONGUEUR_SEGMENT;

function borderCerisiers(seg, cote) {
  // Cerisiers en fleurs : tronc + grappe de boules roses, placés un peu au hasard
  if (Math.random() < 0.85) {
    const arbre = new THREE.Group();
    const branche = poser(o.bloc(0.22, 1.0, 0.22, 0x6b3b3b, false), cote * -0.35, 1.9, 0);
    branche.rotation.z = cote * 0.7;
    arbre.add(poser(o.bloc(0.4, 1.8, 0.4, 0x6b3b3b), 0, 0.9, 0), branche);
    const grappes = [[0, 2.5, 0, 1.15], [-0.85, 2.15, 0.2, 0.8], [0.8, 2.25, -0.25, 0.85], [0.1, 3.15, 0.1, 0.75]];
    for (const [x, y, z, r] of grappes) {
      arbre.add(poser(o.boule(r * hasard(0.9, 1.15), Math.random() < 0.6 ? 0xffb3d1 : 0xff8fbf), x, y, z));
    }
    arbre.rotation.y = hasard(0, Math.PI * 2);
    arbre.position.set(bordX(cote, hasard(2.5, 7.5)), 0, auLong());
    seg.add(arbre);
  }
  for (let f = 0; f < 3; f++) {
    seg.add(poser(petiteBoule(0.18, f % 2 ? 0xffe14f : 0xffb3d1), bordX(cote, hasard(1, 9)), 0.05, auLong()));
  }
}

const NEONS = [0xff3fae, 0x3ee8ff, 0xffe14f, 0x9dff6b, 0xff8a3f];

// Un immeuble en caisse sombre, avec des fenêtres allumées côté piste et côté caméra
function creerImmeuble(cote, l, h, p) {
  const immeuble = new THREE.Group();
  const mur = auHasard([0x4a3f9a, 0x3d3585, 0x5a3f9f]);
  immeuble.add(poser(o.bloc(l, h, p, mur), 0, h / 2, 0));
  const teinte = auHasard([0xffd98a, 0xff9fd6, 0x8fe9ff]);
  for (let y = 1.6; y < h - 1; y += 1.5) {
    for (let k = 0; k < 3; k++) {
      if (Math.random() < 0.62) {
        immeuble.add(poser(neon(0.06, 0.75, p * 0.18, teinte), -cote * (l / 2 + 0.02), y, (k - 1) * p * 0.3));
      }
      if (Math.random() < 0.5) {
        immeuble.add(poser(neon(l * 0.18, 0.75, 0.06, teinte), (k - 1) * l * 0.3, y, p / 2 + 0.02));
      }
    }
  }
  // Enseigne verticale accrochée au mur, perpendiculaire à la piste
  if (Math.random() < 0.75) {
    const couleur = auHasard(NEONS);
    const enseigne = new THREE.Group();
    enseigne.add(o.bloc(1, 3.2, 0.25, 0x1b1b3a), poser(neon(0.8, 3, 0.1, couleur), 0, 0, 0.12));
    for (let k = -1; k <= 1; k++) enseigne.add(poser(o.bloc(0.46, 0.46, 0.1, 0x1b1b3a, false), 0, k * 0.9, 0.16));
    enseigne.position.set(-cote * (l / 2 + 0.6), Math.min(h - 2, hasard(3.6, 5.5)), p * 0.3);
    immeuble.add(enseigne);
  }
  // Liseré lumineux sur le toit
  immeuble.add(poser(neon(l + 0.1, 0.16, p + 0.1, auHasard(NEONS)), 0, h + 0.05, 0));
  return immeuble;
}

function borderVille(seg, cote, index) {
  const l = hasard(4.5, 6.5);
  const immeuble = creerImmeuble(cote, l, hasard(7, 17), hasard(6.5, 8.5));
  immeuble.position.set(bordX(cote, 5 + l / 2 + hasard(0, 2)), 0, hasard(-0.6, 0.6));
  seg.add(immeuble);
  // Seconde ligne d'immeubles, plus hauts
  seg.add(poser(o.bloc(7, hasard(16, 26), 8, 0x2f2868, false), bordX(cote, 19), 8, 0));

  // Lampadaire un morceau sur deux, distributeur de boissons de temps en temps
  if ((index + (cote > 0 ? 1 : 0)) % 2 === 0) {
    const lampe = new THREE.Group();
    lampe.add(
      poser(o.bloc(0.16, 4.6, 0.16, 0x6a5fc0), 0, 2.3, 0),
      poser(o.bloc(1.5, 0.14, 0.16, 0x6a5fc0, false), -cote * 0.7, 4.6, 0),
      poser(neon(0.7, 0.16, 0.3, 0xfff3c4), -cote * 1.1, 4.48, 0),
    );
    lampe.position.set(bordX(cote, 1), 0, hasard(-4, 4));
    seg.add(lampe);
  } else if (Math.random() < 0.6) {
    const couleur = auHasard([0xff3b5c, 0x2f8bff, 0x35c46a]);
    const distributeur = new THREE.Group();
    distributeur.add(
      poser(o.bloc(1, 2, 0.9, couleur), 0, 1, 0),
      poser(neon(0.06, 1, 0.7, 0xeafcff), -cote * 0.51, 1.3, 0),
      poser(neon(0.8, 1, 0.06, 0xeafcff), 0, 1.3, 0.46),
    );
    distributeur.position.set(bordX(cote, 3), 0, auLong() * 0.8);
    seg.add(distributeur);
  }
}

function creerPalmier() {
  const palmier = new THREE.Group();
  const penche = hasard(-0.25, 0.25);
  for (let i = 0; i < 5; i++) {
    const morceau = poser(o.bloc(0.36 - i * 0.03, 1, 0.36 - i * 0.03, i % 2 ? 0x9a6238 : 0xae7444), penche * i * i * 0.22, 0.45 + i * 0.9, 0);
    morceau.rotation.z = -penche * i * 0.3;
    palmier.add(morceau);
  }
  const sommetX = penche * 16 * 0.22;
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + hasard(-0.2, 0.2);
    const palme = new THREE.Group();
    const haut = poser(o.bloc(1.3, 0.1, 0.5, 0x2fa866), 0.6, 0.12, 0);
    haut.rotation.z = 0.15;
    const bout = poser(o.bloc(1.2, 0.09, 0.36, 0x46c47c), 1.65, -0.14, 0);
    bout.rotation.z = -0.65;
    palme.add(haut, bout);
    palme.rotation.y = a;
    palme.position.set(sommetX, 4.75, 0);
    palmier.add(palme);
  }
  palmier.add(poser(o.boule(0.2, 0x7a4a2a, false), sommetX + 0.2, 4.45, 0.15), poser(o.boule(0.2, 0x7a4a2a, false), sommetX - 0.2, 4.4, 0.1));
  return palmier;
}

function creerParasol() {
  const parasol = new THREE.Group();
  const couleurs = auHasard([[0xff4f6d, 0xffffff], [0x22b8c0, 0xfff3c4], [0xffb02e, 0xffffff]]);
  parasol.add(poser(o.bloc(0.1, 2.4, 0.1, 0xfff6dc, false), 0, 1.2, 0));
  for (let k = 0; k < 8; k++) {
    const part = new THREE.Mesh(
      new THREE.ConeGeometry(1.5, 0.75, 2, 1, false, (k / 8) * Math.PI * 2, Math.PI / 4),
      o.toon(couleurs[k % 2]),
    );
    part.castShadow = true;
    parasol.add(poser(part, 0, 2.5, 0));
  }
  const serviette = poser(o.bloc(0.9, 0.06, 2, couleurs[0], false), 1.5, 0.02, 0.2);
  parasol.add(serviette, poser(o.bloc(0.92, 0.07, 0.3, 0xffffff, false), 1.5, 0.02, -0.4));
  parasol.rotation.set(0, hasard(-0.4, 0.4), 0);
  return parasol;
}

function borderPlage(seg, cote) {
  if (cote < 0) {
    // À gauche, la mer : eau, écume et reflets du soleil
    seg.add(poser(o.bloc(30, 0.3, LONGUEUR_SEGMENT, 0x2fb4c6, false), bordX(cote, 25), -0.2, 0));
    seg.add(poser(o.bloc(1.2, 0.3, LONGUEUR_SEGMENT, 0x8fe6e4, false), bordX(cote, 9.6), -0.17, 0));
    for (let k = 0; k < 4; k++) {
      seg.add(poser(o.bloc(hasard(0.5, 0.9), 0.34, 2.5, 0xffffff, false), bordX(cote, 8.9 + 0.3 * Math.sin(k * 1.9)), -0.16, -3.75 + k * 2.5));
    }
    for (let k = 0; k < 7; k++) {
      seg.add(poser(neon(hasard(0.8, 2.4), 0.04, 0.16, Math.random() < 0.5 ? 0xffe9a8 : 0x9ff0ea), bordX(cote, hasard(12, 30)), -0.03, auLong()));
    }
    if (Math.random() < 0.35) seg.add(poser(creerParasol(), bordX(cote, hasard(3, 6)), 0, auLong() * 0.6));
    if (Math.random() < 0.12) { // petit voilier
      const voilier = new THREE.Group();
      const voile = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3, 3), o.toon(0xffffff));
      voilier.add(poser(o.bloc(1, 0.5, 2.4, 0xff5a5f), 0, 0.2, 0), poser(o.avecContour(voile), 0, 2.1, 0));
      voilier.position.set(bordX(cote, hasard(17, 26)), -0.1, auLong() * 0.5);
      seg.add(voilier);
    }
  } else {
    if (Math.random() < 0.9) {
      const palmier = creerPalmier();
      palmier.position.set(bordX(cote, hasard(2.4, 7)), 0, auLong());
      palmier.rotation.y = hasard(0, 6);
      seg.add(palmier);
    }
    if (Math.random() < 0.3) { // cabane de plage rayée
      const cabane = new THREE.Group();
      const couleur = auHasard([0x22b8c0, 0xff7a8a, 0xffc24a]);
      cabane.add(poser(o.bloc(2.6, 2.4, 2.6, 0xfff6dc), 0, 1.2, 0));
      for (const x of [-0.9, 0, 0.9]) cabane.add(poser(o.bloc(0.42, 2.42, 2.64, couleur, false), x, 1.2, 0));
      const toit = poser(new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.2, 4), o.toon(0xd9534f)), 0, 3, 0);
      toit.rotation.y = Math.PI / 4;
      toit.castShadow = true;
      cabane.add(o.avecContour(toit));
      cabane.position.set(bordX(cote, hasard(9, 13)), 0, auLong() * 0.4);
      seg.add(cabane);
    } else if (Math.random() < 0.5) seg.add(poser(creerParasol(), bordX(cote, hasard(6, 10)), 0, auLong() * 0.6));
  }
  // Étoiles de mer et coquillages
  for (let f = 0; f < 2; f++) {
    seg.add(poser(petiteBoule(0.14, f ? 0xff8a7a : 0xfff6ee), bordX(cote, hasard(0.8, 6)), 0.02, auLong()));
  }
}

// ---------------------------------------------------------------------------
// Morceaux de piste
// ---------------------------------------------------------------------------
function creerSegment(piste, index) {
  const seg = new THREE.Group();

  // Sol de la piste (couleurs alternées pour bien voir le défilement)
  const sol = new THREE.Mesh(
    new THREE.BoxGeometry(largeurPiste, 0.4, LONGUEUR_SEGMENT),
    o.toon(piste.piste[index % 2]),
  );
  seg.add(poser(sol, 0, -0.2, 0));

  // Lignes pointillées entre les couloirs
  const trait = (l, h, p, couleur) => (piste.neon ? neon(l, h, p, couleur) : o.bloc(l, h, p, couleur, false));
  for (const x of [-o.LARGEUR_COULOIR / 2, o.LARGEUR_COULOIR / 2]) {
    for (let k = 0; k < 2; k++) {
      const ligne = trait(0.12, 0.02, 2.5, piste.ligne);
      ligne.castShadow = false;
      seg.add(poser(ligne, x, 0.01, -LONGUEUR_SEGMENT / 4 + k * (LONGUEUR_SEGMENT / 2)));
    }
  }

  for (const cote of [-1, 1]) {
    const bordure = trait(0.35, 0.5, LONGUEUR_SEGMENT, piste.bord);
    seg.add(poser(bordure, cote * (largeurPiste / 2 + 0.17), 0.05, 0));
    const largeurSol = piste === PISTES.plage && cote < 0 ? 10 : 30;
    const bas = new THREE.Mesh(new THREE.BoxGeometry(largeurSol, 0.3, LONGUEUR_SEGMENT), o.toon(piste.sol));
    seg.add(poser(bas, cote * (largeurPiste / 2 + 0.35 + largeurSol / 2), -0.3 + (largeurSol === 10 ? 0.12 : 0), 0));
    piste.border(seg, cote, index);
  }
  return fusionner(seg);
}

// ---------------------------------------------------------------------------
// Horizons. Renvoient ce qui défile lentement : [{ groupe, vitesse }]
// ---------------------------------------------------------------------------
const matFond = (couleur) => new THREE.MeshBasicMaterial({ color: couleur, fog: false });

// Deux copies côte à côte pour que le défilement boucle sans couture
function enDouble(fond, z, ...meshes) {
  const groupe = new THREE.Group();
  for (const decalage of [0, LARGEUR_CHAINE]) {
    for (const [geo, mat] of meshes) groupe.add(poser(new THREE.Mesh(geo, mat), decalage, 0, 0));
  }
  groupe.position.z = z;
  fond.add(groupe);
  return groupe;
}

// Montagnes : silhouettes plates en aplats
function creerChaine(fond, couleur, hauteurMax, nbPics, z, neige) {
  const forme = new THREE.Shape();
  const pics = [];
  forme.moveTo(-LARGEUR_CHAINE / 2, -20);
  for (let i = 0; i <= nbPics; i++) {
    const x = -LARGEUR_CHAINE / 2 + (i / nbPics) * LARGEUR_CHAINE;
    // Premier et dernier pic à la même hauteur pour que la boucle soit invisible
    const bout = i === 0 || i === nbPics;
    const y = bout ? hauteurMax * 0.4 : hauteurMax * hasard(0.35, 1);
    const xPic = bout ? x : x + hasard(-8, 8);
    forme.lineTo(xPic, y);
    pics.push([xPic, y]);
    if (i < nbPics) forme.lineTo(x + LARGEUR_CHAINE / nbPics / 2, y * hasard(0.25, 0.5));
  }
  forme.lineTo(LARGEUR_CHAINE / 2, -20);
  const meshes = [[new THREE.ShapeGeometry(forme), matFond(couleur)]];
  if (neige) {
    // Calottes de neige (petits triangles) sur les pics les plus hauts
    const sommets = [];
    for (const [x, y] of pics) {
      if (y < hauteurMax * 0.7) continue;
      const t = 0.18 * y;
      sommets.push(x, y, 0.1, x - t * 0.9, y - t, 0.1, x + t * 0.9, y - t, 0.1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sommets, 3));
    meshes.push([geo, matFond(0xffe3f0)]);
  }
  return enDouble(fond, z, ...meshes);
}

function horizonMontagnes(fond) {
  return [
    { groupe: creerChaine(fond, 0xc68ac9, 46, 9, -165, true), vitesse: 0.6 },
    { groupe: creerChaine(fond, 0x8a5aa8, 26, 13, -150, false), vitesse: 1.4 },
  ];
}

// Gratte-ciel : des rectangles plats et leurs fenêtres allumées
function creerGratteCiel(fond, couleur, hauteurs, largeurs, z, proba) {
  const murs = [];
  const fenetres = [];
  const rectangle = (liste, x0, y0, x1, y1, zz) => liste.push(x0, y0, zz, x1, y0, zz, x1, y1, zz, x0, y0, zz, x1, y1, zz, x0, y1, zz);
  let x = -LARGEUR_CHAINE / 2;
  while (x < LARGEUR_CHAINE / 2) {
    const l = Math.min(hasard(...largeurs), LARGEUR_CHAINE / 2 - x);
    const h = hasard(...hauteurs);
    rectangle(murs, x, -20, x + l, h, 0);
    if (Math.random() < 0.3) rectangle(murs, x + l * 0.45, h, x + l * 0.55, h + hasard(3, 8), 0); // antenne
    for (let fx = x + 1.5; fx < x + l - 2; fx += 2.6) {
      for (let fy = 4; fy < h - 2; fy += 3) if (Math.random() < proba) rectangle(fenetres, fx, fy, fx + 1.2, fy + 1.5, 0.2);
    }
    x += l;
  }
  const geo = (liste) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    return g;
  };
  return enDouble(fond, z, [geo(murs), matFond(couleur)], [geo(fenetres), matFond(proba > 0.3 ? 0xffd27a : 0xff8fd0)]);
}

function horizonVille(fond) {
  // Étoiles : points fixes dans le haut du ciel
  const etoiles = [];
  for (let i = 0; i < 170; i++) etoiles.push(hasard(-190, 190), hasard(34, 120), -hasard(120, 130));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(etoiles, 3));
  fond.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.8, fog: false, transparent: true, opacity: 0.85 })));
  return [
    { groupe: creerGratteCiel(fond, 0x5a2a9c, [24, 48], [11, 20], -165, 0.22), vitesse: 0.6 },
    { groupe: creerGratteCiel(fond, 0x2c1a66, [12, 30], [9, 17], -150, 0.38), vitesse: 1.4 },
  ];
}

function horizonPlage(fond) {
  // La mer jusqu'à l'horizon, et le chemin de lumière du soleil
  const mer = poser(new THREE.Mesh(new THREE.PlaneGeometry(520, 24), matFond(0x3f9fc0)), 0, -9, -140);
  fond.add(mer);
  for (let k = 0; k < 9; k++) {
    const l = 34 - Math.abs(k - 3) * 3 + hasard(-4, 4);
    fond.add(poser(new THREE.Mesh(new THREE.PlaneGeometry(l, 0.45), matFond(0xfff0b0)), PISTES.plage.astre.x + hasard(-3, 3), 2.4 - k * 1.1, -139));
  }
  // Îles au loin
  return [{ groupe: creerChaine(fond, 0xb06a9c, 15, 11, -160, false), vitesse: 0.5 }];
}

// ---------------------------------------------------------------------------
// Ciel, astre et nuages : communs à toutes les pistes, recolorés à chaque changement
// ---------------------------------------------------------------------------
let decorLointain = null;
let ciel = null;
let disque = null;
let halo = null;
const nuages = [];

function creerCiel() {
  decorLointain = new THREE.Group();
  o.scene.add(decorLointain);

  // Dôme de ciel : dégradé vertical calculé dans un petit shader
  ciel = new THREE.Mesh(
    new THREE.SphereGeometry(185, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { haut: { value: new THREE.Color() }, milieu: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 haut, milieu, horizon;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 c = mix(horizon, milieu, smoothstep(0.0, 0.2, h));
          c = mix(c, haut, smoothstep(0.2, 0.6, h));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  ciel.renderOrder = -1;

  // Soleil (ou lune) et son halo
  disque = new THREE.Mesh(new THREE.CircleGeometry(1, 48), matFond(0xffffff));
  halo = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, fog: false, depthWrite: false }),
  );
  decorLointain.add(ciel, halo, disque);

  // Nuages : boules aplaties en toon, éclairées par le couchant
  const materiau = new THREE.MeshToonMaterial({ gradientMap: o.degradeToon, fog: false });
  const geo = new THREE.SphereGeometry(1, 16, 10);
  for (let k = 0; k < NB_NUAGES; k++) {
    const nuage = new THREE.Group();
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, materiau);
      const r = hasard(3, 6);
      m.scale.set(r * 1.4, r * 0.75, r);
      m.position.set((i - (n - 1) / 2) * 5 + hasard(-1, 1), hasard(-1, 1.5), hasard(-2, 2));
      nuage.add(m);
    }
    nuage.position.set(hasard(-220, 220), hasard(24, 52), hasard(-160, -120));
    nuage.userData = { vitesse: hasard(1.5, 4), materiau };
    decorLointain.add(nuage);
    nuages.push(nuage);
  }
}

// ---------------------------------------------------------------------------
// Utilisé par jeu.js
// ---------------------------------------------------------------------------
export function installerDecor(outils) {
  o = outils;
  largeurPiste = o.largeurPiste;
  creerCiel();
}

function construire(nom) {
  const piste = PISTES[nom];
  const fond = new THREE.Group();
  const mobiles = piste.horizon(fond).map((m, i) => ({ ...m, decal: i * 120 }));
  const segments = [];
  for (let i = 0; i < NB_SEGMENTS; i++) {
    const seg = creerSegment(piste, i);
    // Le premier segment couvre la zone sous la caméra, les autres partent vers l'horizon
    seg.position.z = LONGUEUR_SEGMENT - i * LONGUEUR_SEGMENT;
    segments.push(seg);
  }
  return { nom, piste, segments, fond, mobiles };
}

// Change de décor ; renvoie la description de la piste (pour les flocons et les lumières)
export function choisirPiste(nom) {
  if (actuelle?.nom === nom) return actuelle.piste;
  if (actuelle) {
    o.scene.remove(...actuelle.segments);
    decorLointain.remove(actuelle.fond);
  }
  actuelle = decors[nom] ??= construire(nom);
  o.scene.add(...actuelle.segments);
  decorLointain.add(actuelle.fond);

  const { piste } = actuelle;
  const [haut, milieu, horizon] = piste.ciel;
  ciel.material.uniforms.haut.value.setHex(haut);
  ciel.material.uniforms.milieu.value.setHex(milieu);
  ciel.material.uniforms.horizon.value.setHex(horizon);
  o.scene.fog.color.setHex(piste.brume);
  const { couleur, x, y, r } = piste.astre;
  disque.material.color.setHex(couleur);
  halo.material.color.setHex(couleur);
  disque.position.set(x, y, -172);
  halo.position.set(x, y, -173);
  disque.scale.setScalar(r);
  halo.scale.setScalar(r * 1.6);
  const { materiau } = nuages[0].userData;
  materiau.color.setHex(piste.nuage[0]);
  materiau.emissive.setHex(piste.nuage[1]);
  return piste;
}

// Traits noirs du décor, retirés en qualité basse
let contoursVisibles = true;
export function montrerContours(visibles) {
  contoursVisibles = visibles;
  for (const { segments } of Object.values(decors)) {
    for (const seg of segments) for (const m of seg.children) if (m.userData.contour) m.visible = visibles;
  }
}

export const pisteActuelle = () => actuelle.piste;

export function animerDecorLointain(dt, vitesse) {
  const { camera } = o;
  decorLointain.position.set(camera.position.x, 0, camera.position.z);
  // L'horizon défile lentement de droite à gauche (un peu plus vite quand on court)
  for (const m of actuelle.mobiles) {
    m.decal += dt * m.vitesse * (0.4 + vitesse * 0.05);
    m.groupe.position.x = -(m.decal % LARGEUR_CHAINE);
  }
  for (const nuage of nuages) {
    nuage.position.x -= dt * nuage.userData.vitesse * (0.5 + vitesse * 0.06);
    if (nuage.position.x < -240) nuage.position.x += 480;
  }
}

export function avancerPiste(dz) {
  const limite = o.camera.position.z + LONGUEUR_SEGMENT; // segment entièrement derrière la caméra
  for (const seg of actuelle.segments) {
    seg.position.z += dz;
    // On le renvoie tout au bout de la piste
    if (seg.position.z - LONGUEUR_SEGMENT / 2 > limite) seg.position.z -= NB_SEGMENTS * LONGUEUR_SEGMENT;
  }
}
