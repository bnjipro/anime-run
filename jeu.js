// Anime Run — étape 4 : maillot de bain + sons et musique (voir son.js).
import * as THREE from 'three';
import { preparer as preparerSon, activer as activerSon, basculerMuet, estMuet, sons, musique } from './son.js';
import { preparerEnvoi } from './classement.js';
import { couleursEquipees, remplirTirelire, installerBoutique } from './boutique.js';
import { installerFusion, compacter, recolorer } from './fusion.js';
import { installerDecor, choisirPiste, pisteActuelle, animerDecorLointain, avancerPiste, montrerContours } from './decor.js';
import { reglages, surReglage, seuilGlisse, QUALITES } from './reglages.js';
import { lancerTutoriel, tutorielActif, tutorielAFaire, oublierTutoriel, fermerTutoriel, signaler } from './tutoriel.js';
import { installerMissions, progresser, atteindre, faireLePoint, debogageMissions } from './missions.js';
import * as course from './course.js';
import { lire, ecrire } from './stockage.js';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
const LARGEUR_COULOIR = 2.2;        // distance entre deux couloirs
const VITESSE_DEPART = 14;          // unités par seconde au début d'une partie
const VITESSE_MAX = 34;             // vitesse plafond
const ACCELERATION = 0.3;           // gain de vitesse par seconde
const VITESSE_LATERALE = 12;        // réactivité du changement de couloir
const FORCE_SAUT = 9.5;
const GRAVITE = 28;

// Obstacles et pièces
const Z_APPARITION = -110;          // où naissent les rangées (caché dans la brume)
const Z_PREMIERE_RANGEE = -45;      // laisse un moment de calme au départ
const ESPACEMENT_MIN = 12;          // distance minimale entre deux rangées (unités)
const ESPACEMENT_TEMPS = [0.75, 1.3]; // écart entre rangées, en secondes de course (s'adapte à la vitesse)
const PROBA_BARRIERE = 0.35;        // pour chaque couloir non garanti libre
const PROBA_BLOC = 0.35;
const PROBA_PIECES = 0.6;           // chance qu'une rangée soit accompagnée de pièces
const HAUTEUR_BARRIERE = 0.75;      // à sauter (le saut monte à ~1,6)
const HAUTEUR_BLOC = 2.8;           // trop haut pour être sauté

// Score
const POINTS_PAR_UNITE = 1;         // le score monte avec la distance parcourue
const POINTS_PAR_PIECE = 10;        // bonus par pièce ramassée
const CLE_MEILLEUR_SCORE = 'animeRun.meilleurScore';

// Bonus : de temps en temps, l'un d'eux remplace une pièce sur la piste
const PROBA_BONUS = 0.12;           // chance qu'un groupe de pièces en contienne un (0,12 ≈ un toutes les 15 s)
const TYPES_BONUS = ['aimant', 'bouclier', 'double']; // répéter un nom le rend plus fréquent
const DUREE_BONUS = { aimant: 8, double: 10 }; // secondes ; le bouclier dure jusqu'au premier choc
const ANTICIPATION_AIMANT = 0.45;   // l'aimant attire les pièces situées à moins de ce temps de course
const FORCE_AIMANT = 9;             // rapidité avec laquelle les pièces rejoignent le héros
const REPIT_APRES_CHOC = 0.4;       // secondes sans danger quand le bouclier vient de casser

// Dash (touche Maj)
const DASH_DUREE = 2;               // secondes d'accélération
const DASH_RECHARGE = 10;           // secondes avant de pouvoir recommencer
const DASH_MULTIPLICATEUR = 1.6;    // vitesse × 1,6 pendant le dash

// Contrôles tactiles
// (la distance à parcourir dépend du réglage de sensibilité : voir seuilGlisse dans reglages.js)
const PART_TOUCHER = 0.6;           // au-delà de cette part du seuil, un glissé trop court n'est plus pris pour un toucher (saut)
const DELAI_COULOIR = 150;          // ms minimum entre deux changements de couloir au doigt
const VITESSE_GESTE_VIF = 0.6;      // pixels par ms : au-dessus, c'est encore le même geste rapide

// Effets visuels
const SEUIL_LIGNES_VITESSE = 20;    // les lignes de vitesse apparaissent au-delà
const NB_PETALES = 160;             // pétales de cerisier qui tombent

// Boîte de collision du héros (volontairement un peu plus petite que le dessin)
const HEROS_DEMI_LARGEUR = 0.35;
const HEROS_HAUTEUR = 2.4;
const HEROS_DEMI_PROFONDEUR = 0.25;

const COULEURS = {
  contour: 0x1b1b2f,
  piece: 0xffc83d,
  barriere: 0xff3b3b,
  barriereRaye: 0xffffff,
  poteau: 0x3d3d5c,
  bloc: 0x8a5cff,
  blocBande: 0xffe14f,
  aimant: 0xff3b5c,
  bouclier: 0x3ea8ff,
  double: 0xffc83d,
};

const hasard = (a, b) => a + Math.random() * (b - a);
const auHasard = (liste) => liste[Math.floor(Math.random() * liste.length)];

// ---------------------------------------------------------------------------
// Rendu, scène, caméra
// ---------------------------------------------------------------------------
// L'anticrénelage ne peut se choisir qu'à la création : en qualité basse, il change au prochain chargement
const rendu = new THREE.WebGLRenderer({ antialias: reglages.qualite !== 'basse', powerPreference: 'high-performance' });
rendu.setSize(window.innerWidth, window.innerHeight);
rendu.shadowMap.enabled = true;
rendu.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(rendu.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff, 45, 120);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 4.2, 7.5);
camera.lookAt(0, 1.2, -6);

// Lumières chaudes de fin de journée : une directionnelle franche + une ambiante rosée
// (couleurs et intensités : voir PISTES dans decor.js)
const lumiereAmbiante = new THREE.HemisphereLight();
scene.add(lumiereAmbiante);
const soleil = new THREE.DirectionalLight();
soleil.position.set(6, 12, 6);
soleil.shadow.camera.left = -8;
soleil.shadow.camera.right = 8;
soleil.shadow.camera.top = 8;
soleil.shadow.camera.bottom = -8;
soleil.shadow.camera.near = 1;
soleil.shadow.camera.far = 40;
scene.add(soleil);
scene.add(soleil.target);

// ---------------------------------------------------------------------------
// Matériaux « toon » : dégradé à 3 paliers pour un ombrage en aplats
// ---------------------------------------------------------------------------
const degradeToon = (() => {
  const paliers = new Uint8Array([90, 170, 255]);
  const tex = new THREE.DataTexture(paliers, paliers.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
})();

const cacheMateriaux = new Map();
function toon(couleur) { // une couleur, ou directement un matériau (parties du héros)
  if (couleur.isMaterial) return couleur;
  if (!cacheMateriaux.has(couleur)) {
    cacheMateriaux.set(couleur, new THREE.MeshToonMaterial({ color: couleur, gradientMap: degradeToon }));
  }
  return cacheMateriaux.get(couleur);
}

// Contour noir façon anime (technique de la « coque inversée »)
const materiauContour = new THREE.MeshBasicMaterial({ color: COULEURS.contour, side: THREE.BackSide });
function avecContour(mesh, epaisseur = 0.06) {
  const contour = new THREE.Mesh(mesh.geometry, materiauContour);
  mesh.geometry.computeBoundingSphere();
  const r = mesh.geometry.boundingSphere.radius || 1;
  contour.scale.setScalar(1 + epaisseur / r);
  mesh.add(contour);
  return mesh;
}

function bloc(l, h, p, couleur, contour = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), toon(couleur));
  m.castShadow = true;
  m.receiveShadow = true;
  return contour ? avecContour(m) : m;
}

function boule(r, couleur, contour = true) {
  const detail = r < 0.15 ? 5 : r < 0.4 ? 8 : 11; // inutile de détailler ce qui est minuscule
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, detail * 2, detail + 2), toon(couleur));
  m.castShadow = true;
  return contour ? avecContour(m, 0.05) : m;
}

// ---------------------------------------------------------------------------
// Décor : ciel, horizon et piste (voir decor.js)
// ---------------------------------------------------------------------------
const largeurPiste = LARGEUR_COULOIR * 3 + 0.6;
installerFusion({ materiauContour, degradeToon });
installerDecor({ scene, camera, toon, bloc, boule, avecContour, degradeToon, largeurPiste, LARGEUR_COULOIR });

function changerPiste(nom) {
  const { ambiante, directe, flocons } = choisirPiste(nom);
  lumiereAmbiante.color.setHex(ambiante[0]);
  lumiereAmbiante.groundColor.setHex(ambiante[1]);
  lumiereAmbiante.intensity = ambiante[2];
  soleil.color.setHex(directe[0]);
  soleil.intensity = directe[1];
  petales.material.color.setHex(flocons.couleur);
}

// ---------------------------------------------------------------------------
// Héros : personnage original fait de cubes et de sphères
// ---------------------------------------------------------------------------
// Chaque héros (celui du jeu, celui de la boutique) a ses propres matériaux pour les parties
// qui changent avec le look ; les couleurs sont dans boutique.js (LOOKS).
function creerHeros(couleurs) {
  const heros = new THREE.Group();
  const corps = new THREE.Group(); // tout ce qui s'incline / rebondit
  heros.add(corps);

  const peau = 0xffd7b5;
  const materiaux = {};
  for (const [partie, couleur] of Object.entries(couleurs)) {
    materiaux[partie] = new THREE.MeshToonMaterial({ color: couleur, gradientMap: degradeToon });
  }
  // haut = lycra de surf, bande = sa rayure, short = short de bain, pois = ses pois,
  // elastique et verres = lunettes de natation
  const { cheveux, haut, bande: rayure, short, pois, echarpe, tongs, elastique: sangle, verres } = materiaux;

  // Buste : lycra de surf avec une bande
  const buste = bloc(0.8, 0.85, 0.5, haut);
  buste.position.y = 1.3;
  corps.add(buste);
  const bande = bloc(0.82, 0.14, 0.52, rayure, false);
  bande.position.y = 1.2;
  corps.add(bande);

  // Short de bain à pois (bassin)
  const bassin = bloc(0.84, 0.32, 0.54, short);
  bassin.position.y = 0.78;
  corps.add(bassin);
  for (const [x, y] of [[-0.25, 0.84], [0.05, 0.72], [0.3, 0.86]]) {
    for (const z of [-0.28, 0.28]) {
      const p = boule(0.06, pois, false);
      p.scale.z = 0.3;
      p.position.set(x, y, z);
      corps.add(p);
    }
  }

  // Écharpe qui flotte
  const col = bloc(0.9, 0.18, 0.6, echarpe);
  col.position.y = 1.75;
  corps.add(col);
  const pan = new THREE.Group();
  pan.add(bloc(0.22, 0.12, 0.7, echarpe));
  pan.position.set(0.25, 1.72, 0.55);
  corps.add(pan);

  // Tête : grosse sphère, grands yeux, cheveux en pointes (cubes tournés)
  const tete = new THREE.Group();
  tete.position.y = 2.25;
  corps.add(tete);
  tete.add(boule(0.48, peau));
  const cheveuxBase = boule(0.52, cheveux);
  cheveuxBase.scale.set(1, 0.75, 1);
  cheveuxBase.position.set(0, 0.16, 0.05);
  tete.add(cheveuxBase);
  // Lunettes de natation relevées sur le front (élastique tout autour de la tête)
  const elastique = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 32), toon(sangle));
  elastique.rotation.x = Math.PI / 2 + 0.35; // plus haut devant, au niveau des verres
  elastique.position.y = 0.14;
  tete.add(elastique);
  for (const cote of [-1, 1]) {
    const verre = boule(0.12, verres);
    verre.scale.set(1, 0.75, 0.5);
    verre.position.set(cote * 0.17, 0.3, -0.42);
    tete.add(verre);
  }
  for (let i = 0; i < 5; i++) {
    const meche = bloc(0.22, 0.22, 0.55, cheveux);
    const a = (i / 4 - 0.5) * 1.6;
    meche.position.set(Math.sin(a) * 0.35, 0.35 + Math.cos(a) * 0.08, 0.3);
    meche.rotation.set(0.6, a * 0.5, 0.785);
    tete.add(meche);
  }
  // Yeux (côté -z : le héros court vers l'horizon, on voit surtout son dos,
  // mais on les voit pendant les changements de couloir)
  for (const cote of [-1, 1]) {
    const oeil = boule(0.11, 0x1b1b2f, false);
    oeil.scale.set(0.8, 1.2, 0.5);
    oeil.position.set(cote * 0.18, -0.02, -0.43);
    tete.add(oeil);
    const reflet = boule(0.035, 0xffffff, false);
    reflet.position.set(cote * 0.18 + 0.03, 0.04, -0.48);
    tete.add(reflet);
  }

  // Petit sourire et joues roses
  const sourire = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 12, Math.PI), toon(0x8a2f3f));
  sourire.rotation.z = Math.PI;
  sourire.position.set(0, -0.17, -0.45);
  tete.add(sourire);
  for (const cote of [-1, 1]) {
    const joue = boule(0.07, 0xff9d94, false);
    joue.scale.set(1.2, 0.7, 0.3);
    joue.position.set(cote * 0.28, -0.15, -0.38);
    tete.add(joue);
  }

  // Membres avec pivot à l'épaule / à la hanche pour l'animation de course
  function membre(l, h, couleur, x, y) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const m = bloc(l, h, l, couleur);
    m.position.y = -h / 2;
    pivot.add(m);
    corps.add(pivot);
    return pivot;
  }
  const brasG = membre(0.24, 0.7, peau, -0.55, 1.65);
  const brasD = membre(0.24, 0.7, peau, 0.55, 1.65);
  const jambeG = membre(0.28, 0.85, peau, -0.2, 0.88);
  const jambeD = membre(0.28, 0.85, peau, 0.2, 0.88);
  // Manches courtes du lycra
  for (const bras of [brasG, brasD]) {
    const manche = bloc(0.3, 0.26, 0.3, haut);
    manche.position.y = -0.12;
    bras.add(manche);
  }
  // Jambes du short, puis tongs (semelle + lanière) sous des pieds nus
  for (const jambe of [jambeG, jambeD]) {
    const jambeShort = bloc(0.36, 0.34, 0.38, short);
    jambeShort.position.y = -0.14;
    jambe.add(jambeShort);
    const pied = bloc(0.28, 0.14, 0.42, peau);
    pied.position.set(0, -0.84, -0.06);
    jambe.add(pied);
    const semelle = bloc(0.34, 0.07, 0.5, tongs);
    semelle.position.set(0, -0.93, -0.06);
    jambe.add(semelle);
    const laniere = bloc(0.3, 0.05, 0.06, tongs, false);
    laniere.position.set(0, -0.76, -0.14);
    jambe.add(laniere);
  }

  // Chaque partie articulée devient 2 objets (couleurs et traits noirs) au lieu d'une dizaine
  const parties = new Set([corps, tete, brasG, brasD, jambeG, jambeD, pan]);
  for (const partie of parties) compacter(partie, parties);
  for (const m of tete.children) m.receiveShadow = false; // sinon les cheveux zèbrent le visage
  const colores = [];
  heros.traverse((m) => { if (m.userData.plages) colores.push(m); });

  heros.userData = { corps, tete, brasG, brasD, jambeG, jambeD, pan, materiaux, colores };
  return heros;
}

function colorerHeros(heros, couleurs) {
  for (const [partie, couleur] of Object.entries(couleurs)) {
    heros.userData.materiaux[partie].color.setHex(couleur);
  }
  heros.userData.colores.forEach(recolorer);
}

const heros = creerHeros(couleursEquipees());
scene.add(heros);
installerBoutique({
  creer: () => creerHeros(couleursEquipees()),
  colorer: colorerHeros,
  equiper: (couleurs) => colorerHeros(heros, couleurs),
});

// Ombre ronde sous le héros (reste au sol pendant le saut)
const ombreSol = new THREE.Mesh(
  new THREE.CircleGeometry(0.6, 24),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }),
);
ombreSol.rotation.x = -Math.PI / 2;
ombreSol.position.y = 0.02;
scene.add(ombreSol);

// ---------------------------------------------------------------------------
// Ce qui vole dans l'air : pétales, pluie ou poussière dorée selon la piste (un seul InstancedMesh : très léger à dessiner)
// ---------------------------------------------------------------------------
const geoPetale = new THREE.PlaneGeometry(0.2, 0.13);
const petales = new THREE.InstancedMesh(
  geoPetale,
  new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
  NB_PETALES,
);
petales.frustumCulled = false; // les instances bougent partout : pas de boîte englobante fiable
scene.add(petales);
const etatPetales = [];
const factice = new THREE.Object3D();

function replacerPetale(p, auDebut) {
  // Surtout sur les côtés (sous les cerisiers), quelques-uns au-dessus de la piste
  const cote = Math.random() < 0.5 ? -1 : 1;
  p.x = Math.random() < 0.3 ? hasard(-4, 4) : cote * hasard(largeurPiste / 2, largeurPiste / 2 + 9);
  p.y = auDebut ? hasard(0, 9) : hasard(7, 10);
  p.z = auDebut ? hasard(-70, 6) : hasard(-70, -10);
  p.chute = hasard(0.7, 1.4);
  p.phase = hasard(0, Math.PI * 2);
  p.tourne = hasard(1, 3);
}
for (let i = 0; i < NB_PETALES; i++) {
  const p = {};
  replacerPetale(p, true);
  etatPetales.push(p);
}

function animerPetales(dt, dz) {
  const { taille, chute, tourne } = pisteActuelle().flocons;
  factice.scale.set(taille[0], taille[1], 1);
  for (let i = 0; i < petales.count; i++) {
    const p = etatPetales[i];
    p.phase += dt * p.tourne;
    p.y -= p.chute * chute * dt;
    p.z += dz;
    if (p.y < 0.05 || p.z > camera.position.z + 2) replacerPetale(p, false);
    if (tourne) {
      factice.position.set(p.x + Math.sin(p.phase) * 0.6, p.y, p.z);
      factice.rotation.set(p.phase, p.phase * 0.7, Math.cos(p.phase));
    } else {
      factice.position.set(p.x, p.y, p.z);
      factice.rotation.set(0, 0, 0);
    }
    factice.updateMatrix();
    petales.setMatrixAt(i, factice.matrix);
  }
  petales.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Particules : poussière à l'atterrissage, éclats dorés des pièces
// ---------------------------------------------------------------------------
const geoPoussiere = new THREE.IcosahedronGeometry(0.22, 0);
const geoEtincelle = new THREE.OctahedronGeometry(0.13, 0);
const geoAnneau = new THREE.RingGeometry(0.35, 0.5, 24);
const particules = [];
const reserveParticules = [];

function emettre(geo, couleur, x, y, z, vx, vy, vz, vie, taille, grossit, gravite, suitMonde) {
  let m = reserveParticules.pop();
  if (!m) {
    m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  }
  m.geometry = geo;
  m.material.color.setHex(couleur);
  m.material.opacity = 1;
  m.position.set(x, y, z);
  m.rotation.set(hasard(0, 3), hasard(0, 3), 0);
  m.scale.setScalar(taille);
  m.userData = { vx, vy, vz, vie, vieMax: vie, taille, grossit, gravite, suitMonde };
  scene.add(m);
  particules.push(m);
}

function poussiereAtterrissage() {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    emettre(geoPoussiere, 0xfff1e0, joueur.x + Math.cos(a) * 0.3, 0.12, Math.sin(a) * 0.3,
      Math.cos(a) * hasard(1.5, 2.6), hasard(0.4, 1.2), Math.sin(a) * hasard(1.5, 2.6),
      hasard(0.35, 0.55), hasard(0.6, 1), 2.2, 0, true);
  }
}

function eclatPiece(x, y, z) {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    emettre(geoEtincelle, i % 2 ? 0xffe066 : 0xffffff, x, y, z,
      Math.cos(a) * hasard(3, 5), Math.sin(a) * hasard(3, 5) + 1.5, hasard(-1, 1),
      hasard(0.35, 0.5), 1, -0.8, 6, false);
  }
  // Anneau doré qui s'élargit (face à la caméra)
  emettre(geoAnneau, 0xffd23d, x, y, z, 0, 0, 0, 0.3, 1, 5, 0, false);
  particules[particules.length - 1].rotation.set(0, 0, 0);
}

function animerParticules(dt, dz) {
  for (let i = particules.length - 1; i >= 0; i--) {
    const m = particules[i];
    const d = m.userData;
    d.vie -= dt;
    if (d.vie <= 0) {
      scene.remove(m);
      particules.splice(i, 1);
      reserveParticules.push(m);
      continue;
    }
    const t = 1 - d.vie / d.vieMax; // 0 → 1 au fil de la vie
    d.vy -= d.gravite * dt;
    m.position.x += d.vx * dt;
    m.position.y += d.vy * dt;
    m.position.z += d.vz * dt + (d.suitMonde ? dz : 0);
    d.vx *= 1 - 3 * dt;
    d.vz *= 1 - 3 * dt;
    m.scale.setScalar(Math.max(0.01, d.taille * (1 + d.grossit * t)));
    if (m.geometry !== geoAnneau) m.rotation.x += dt * 6;
    m.material.opacity = 1 - t * t;
  }
}

// ---------------------------------------------------------------------------
// Traînée colorée du Dash : un ruban (cyan → rose → jaune) qui suit le héros
// ---------------------------------------------------------------------------
const NB_POINTS_TRAINEE = 26;
const INTERVALLE_TRAINEE = 0.014; // un point toutes les 14 ms, quel que soit le nombre d'images/s
let minuteurTrainee = 0;
const pointsTrainee = Array.from({ length: NB_POINTS_TRAINEE }, () => new THREE.Vector3());
const geoTrainee = new THREE.BufferGeometry();
const positionsTrainee = new Float32Array(NB_POINTS_TRAINEE * 3 * 3); // 3 sommets par point
const couleursTrainee = new Float32Array(NB_POINTS_TRAINEE * 3 * 4);
{
  const teintes = [new THREE.Color(0x3ee8ff), new THREE.Color(0xff4fb3), new THREE.Color(0xffe14f)];
  const indices = [];
  for (let i = 0; i < NB_POINTS_TRAINEE; i++) {
    for (let k = 0; k < 3; k++) {
      const c = teintes[k];
      couleursTrainee.set([c.r, c.g, c.b, 0], (i * 3 + k) * 4);
    }
    if (i < NB_POINTS_TRAINEE - 1) {
      for (let k = 0; k < 2; k++) {
        const a = i * 3 + k;
        const b = (i + 1) * 3 + k;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  geoTrainee.setIndex(indices);
}
geoTrainee.setAttribute('position', new THREE.BufferAttribute(positionsTrainee, 3));
geoTrainee.setAttribute('color', new THREE.BufferAttribute(couleursTrainee, 4));
const trainee = new THREE.Mesh(
  geoTrainee,
  new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
);
trainee.frustumCulled = false;
trainee.visible = false;
scene.add(trainee);

function animerTrainee(dt, dz, intensite) {
  // Tous les points reculent avec le monde ; à intervalle régulier on en « dépose » un nouveau
  for (const p of pointsTrainee) p.z += dz;
  minuteurTrainee -= dt;
  if (minuteurTrainee <= 0) {
    minuteurTrainee = INTERVALLE_TRAINEE;
    const dernier = pointsTrainee.pop();
    pointsTrainee.splice(1, 0, dernier.copy(pointsTrainee[0]));
  }
  pointsTrainee[0].set(joueur.x, joueur.y + 0.3, 0.3); // le premier point colle au héros
  trainee.visible = intensite > 0.01;
  if (!trainee.visible) return;
  for (let i = 0; i < NB_POINTS_TRAINEE; i++) {
    const p = pointsTrainee[i];
    const fin = 1 - i / (NB_POINTS_TRAINEE - 1);
    const demi = 0.75 * (0.35 + 0.65 * fin);
    positionsTrainee.set([p.x - demi, p.y, p.z, p.x, p.y + 0.05, p.z, p.x + demi, p.y, p.z], i * 9);
    for (let k = 0; k < 3; k++) couleursTrainee[(i * 3 + k) * 4 + 3] = Math.min(1, 1.4 * fin) * intensite;
  }
  geoTrainee.attributes.position.needsUpdate = true;
  geoTrainee.attributes.color.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Lignes de vitesse : traits blancs dessinés sur un canevas 2D par-dessus le jeu
// ---------------------------------------------------------------------------
const canevasLignes = document.getElementById('lignesVitesse');
const ctxLignes = canevasLignes.getContext('2d');
let minuteurLignes = 0;
let lignesAffichees = false;

function dessinerLignesVitesse(dt, intensite) {
  minuteurLignes -= dt;
  if (intensite <= 0.01) {
    if (lignesAffichees) {
      ctxLignes.clearRect(0, 0, canevasLignes.width, canevasLignes.height);
      lignesAffichees = false;
    }
    return;
  }
  if (minuteurLignes > 0) return; // on redessine ~16 fois par seconde : effet « manga » saccadé
  minuteurLignes = 0.06;
  lignesAffichees = true;
  const l = canevasLignes.width;
  const h = canevasLignes.height;
  const cx = l / 2;
  const cy = h * 0.42;
  const rayon = Math.hypot(l, h) / 2;
  ctxLignes.clearRect(0, 0, l, h);
  ctxLignes.fillStyle = `rgba(255, 255, 255, ${0.35 + 0.45 * intensite})`;
  const nb = Math.round(14 + 36 * intensite);
  ctxLignes.beginPath();
  for (let i = 0; i < nb; i++) {
    const a = Math.random() * Math.PI * 2;
    const debut = rayon * hasard(0.78 - 0.18 * intensite, 0.95);
    const epaisseur = hasard(1.5, 5) * (0.5 + intensite);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    // Triangle fin : pointe vers le centre, large au bord de l'écran
    ctxLignes.moveTo(cx + cos * debut, cy + sin * debut);
    ctxLignes.lineTo(cx + cos * rayon * 1.2 - sin * epaisseur, cy + sin * rayon * 1.2 + cos * epaisseur);
    ctxLignes.lineTo(cx + cos * rayon * 1.2 + sin * epaisseur, cy + sin * rayon * 1.2 - cos * epaisseur);
    ctxLignes.closePath();
  }
  ctxLignes.fill();
}

// ---------------------------------------------------------------------------
// Obstacles et pièces (réserve d'objets réutilisés pour éviter de recréer des meshes)
// ---------------------------------------------------------------------------
const geoPiece = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 24);
geoPiece.rotateX(Math.PI / 2); // la face de la pièce regarde la caméra
const materiauPiece = new THREE.MeshToonMaterial({
  color: COULEURS.piece,
  emissive: 0x5a3c00,
  gradientMap: degradeToon,
});

// Bonus : une icône en relief dans une bulle de couleur, pour ne pas la confondre avec une pièce
const geoBulleBonus = new THREE.SphereGeometry(0.78, 24, 16);
const geoBouclier = (() => {
  const forme = new THREE.Shape();
  forme.moveTo(0, 0.42);
  forme.quadraticCurveTo(0.2, 0.3, 0.36, 0.3);
  forme.quadraticCurveTo(0.4, -0.2, 0, -0.45);
  forme.quadraticCurveTo(-0.4, -0.2, -0.36, 0.3);
  forme.quadraticCurveTo(-0.2, 0.3, 0, 0.42);
  return new THREE.ExtrudeGeometry(forme, { depth: 0.16, bevelEnabled: false, curveSegments: 8 }).center();
})();
const textureDouble = (() => {
  const canevas = document.createElement('canvas');
  canevas.width = canevas.height = 128;
  const c = canevas.getContext('2d');
  c.font = '900 76px "Trebuchet MS", "Arial Black", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#1b1b2f';
  c.fillText('×2', 64, 68);
  const texture = new THREE.CanvasTexture(canevas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
})();

function fabriquerBonus(type) {
  const g = new THREE.Group();
  if (type === 'aimant') {
    // Fer à cheval rouge, bouts blancs
    const arche = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.1, 12, 20, Math.PI), toon(COULEURS.aimant));
    arche.position.y = 0.08;
    g.add(arche);
    for (const cote of [-1, 1]) {
      const branche = bloc(0.2, 0.24, 0.2, COULEURS.aimant);
      branche.position.set(cote * 0.25, -0.04, 0);
      const bout = bloc(0.2, 0.16, 0.2, 0xffffff);
      bout.position.set(cote * 0.25, -0.24, 0);
      g.add(branche, bout);
    }
  } else if (type === 'bouclier') {
    g.add(avecContour(new THREE.Mesh(geoBouclier, toon(COULEURS.bouclier)), 0.05));
    const croix = [bloc(0.1, 0.46, 0.2, 0xffffff, false), bloc(0.4, 0.1, 0.2, 0xffffff, false)];
    g.add(...croix);
    for (const m of croix) m.position.y = 0.02;
  } else {
    // Grosse pièce marquée « ×2 » sur ses deux faces
    const piece = avecContour(new THREE.Mesh(geoPiece, materiauPiece), 0.04);
    piece.scale.set(1.2, 1.2, 1.4);
    g.add(piece);
    for (const cote of [-1, 1]) {
      const marque = new THREE.Mesh(
        new THREE.PlaneGeometry(0.8, 0.8),
        new THREE.MeshBasicMaterial({ map: textureDouble, transparent: true, depthWrite: false }),
      );
      marque.position.z = cote * 0.1;
      if (cote < 0) marque.rotation.y = Math.PI;
      g.add(marque);
    }
  }
  g.add(new THREE.Mesh(
    geoBulleBonus,
    new THREE.MeshBasicMaterial({ color: COULEURS[type], transparent: true, opacity: 0.28, depthWrite: false }),
  ));
  g.userData = { type, bonus: true, aRamasser: true, demiX: 0.6, demiZ: 0.6 };
  return g;
}

function fabriquer(type) {
  if (TYPES_BONUS.includes(type)) return fabriquerBonus(type);
  if (type === 'piece') {
    const m = new THREE.Object3D(); // un simple repère : le dessin est fait par dessinerPieces
    m.userData = { type, aRamasser: true, demiX: 0.45, demiZ: 0.45 };
    return m;
  }

  const g = new THREE.Group();
  const larg = LARGEUR_COULOIR * 0.82;
  if (type === 'barriere') {
    // Haie basse : deux poteaux + une barre rayée rouge et blanc
    for (const cote of [-1, 1]) {
      const poteau = bloc(0.16, HAUTEUR_BARRIERE, 0.16, COULEURS.poteau);
      poteau.position.set(cote * (larg / 2 - 0.08), HAUTEUR_BARRIERE / 2, 0);
      g.add(poteau);
    }
    const barre = bloc(larg, 0.32, 0.22, COULEURS.barriere);
    barre.position.y = HAUTEUR_BARRIERE - 0.16;
    g.add(barre);
    for (const x of [-0.45, 0.45]) {
      const raye = bloc(0.32, 0.33, 0.23, COULEURS.barriereRaye, false);
      raye.position.set(x * larg * 0.6, HAUTEUR_BARRIERE - 0.16, 0);
      g.add(raye);
    }
    g.userData = { type, demiX: larg / 2, hauteur: HAUTEUR_BARRIERE, demiZ: 0.15 };
  } else {
    // Bloc haut : grosse caisse violette avec une bande jaune
    const caisse = bloc(larg, HAUTEUR_BLOC, 1.0, COULEURS.bloc);
    caisse.position.y = HAUTEUR_BLOC / 2;
    g.add(caisse);
    const bande = bloc(larg + 0.02, 0.3, 1.02, COULEURS.blocBande, false);
    bande.position.y = HAUTEUR_BLOC - 0.6;
    g.add(bande);
    g.userData = { type, demiX: larg / 2, hauteur: HAUTEUR_BLOC, demiZ: 0.5 };
  }
  const { userData } = g;
  compacter(g);
  g.userData = userData;
  return g;
}

// Toutes les pièces de la piste sont dessinées en une fois (et leurs contours aussi)
const NB_PIECES_MAX = 120;
const piecesDessinees = [materiauPiece, materiauContour].map((materiau) => {
  const lot = new THREE.InstancedMesh(geoPiece, materiau, NB_PIECES_MAX);
  lot.frustumCulled = false;
  lot.count = 0;
  scene.add(lot);
  return lot;
});
piecesDessinees[0].castShadow = true;
const EPAISSEUR_CONTOUR_PIECE = 1.09;

function dessinerPieces() {
  let n = 0;
  for (const obj of objets) {
    if (obj.userData.type !== 'piece' || n === NB_PIECES_MAX) continue;
    factice.position.copy(obj.position);
    factice.rotation.copy(obj.rotation);
    factice.scale.setScalar(1);
    factice.updateMatrix();
    piecesDessinees[0].setMatrixAt(n, factice.matrix);
    factice.scale.setScalar(EPAISSEUR_CONTOUR_PIECE);
    factice.updateMatrix();
    piecesDessinees[1].setMatrixAt(n, factice.matrix);
    n++;
  }
  for (const lot of piecesDessinees) {
    lot.count = n;
    lot.instanceMatrix.needsUpdate = true;
  }
}

const reserve = { piece: [], barriere: [], bloc: [], aimant: [], bouclier: [], double: [] };
const objets = []; // obstacles et pièces actuellement sur la piste

function placer(type, couloir, z, y = 0) {
  const obj = reserve[type].pop() || fabriquer(type);
  obj.position.set(couloir * LARGEUR_COULOIR, y, z);
  obj.visible = true;
  if (type !== 'piece') scene.add(obj);
  objets.push(obj);
  return obj;
}

function retirer(index) {
  const obj = objets[index];
  scene.remove(obj);
  reserve[obj.userData.type].push(obj);
  objets.splice(index, 1);
}

function viderPiste() {
  for (let i = objets.length - 1; i >= 0; i--) retirer(i);
}


// Une rangée = ce qu'on trouve dans les 3 couloirs à une même profondeur.
// Un couloir est toujours laissé entièrement libre : jamais 3 couloirs bloqués.
function genererRangee(z) {
  const libre = auHasard([-1, 0, 1]);
  const contenu = {};
  for (const c of [-1, 0, 1]) {
    if (c === libre) { contenu[c] = null; continue; }
    const r = Math.random();
    contenu[c] = r < PROBA_BARRIERE ? 'barriere' : r < PROBA_BARRIERE + PROBA_BLOC ? 'bloc' : null;
  }
  // Au moins un obstacle par rangée
  if (!contenu[-1] && !contenu[0] && !contenu[1]) {
    contenu[auHasard([-1, 0, 1].filter((c) => c !== libre))] = 'barriere';
  }
  for (const c of [-1, 0, 1]) if (contenu[c]) placer(contenu[c], c, z);

  if (Math.random() < PROBA_PIECES) {
    // Parfois, un bonus prend la place d'une des pièces du groupe
    const rangBonus = Math.random() < PROBA_BONUS ? Math.floor(Math.random() * 4) : -1;
    const type = (rang) => (rang === rangBonus ? auHasard(TYPES_BONUS) : 'piece');
    const couloir = auHasard([-1, 0, 1].filter((c) => contenu[c] !== 'bloc'));
    if (contenu[couloir] === 'barriere') {
      // Arc de pièces au-dessus de la barrière : on les attrape en sautant
      for (let k = -2; k <= 2; k++) {
        placer(type(k + 2), couloir, z + k * 1.8, 0.9 + 1.1 * Math.cos((k / 2) * (Math.PI / 2)));
      }
    } else {
      // Ligne de pièces juste avant la rangée
      for (let k = 1; k <= 4; k++) placer(type(k - 1), couloir, z + k * 2, 0.9);
    }
  }
}

let zDerniereRangee = 0;
let prochainEspacement = 0;

function genererSiBesoin() {
  while (zDerniereRangee - prochainEspacement >= Z_APPARITION) {
    zDerniereRangee -= prochainEspacement;
    genererRangee(zDerniereRangee);
    prochainEspacement = Math.max(ESPACEMENT_MIN, partie.vitesse * hasard(...ESPACEMENT_TEMPS));
  }
}

function avancerObjets(dz, dt) {
  zDerniereRangee += dz;
  for (let i = objets.length - 1; i >= 0; i--) {
    const obj = objets[i];
    obj.position.z += dz;
    if (obj.userData.aRamasser) obj.rotation.y += dt * (obj.userData.bonus ? 3 : 5);
    if (bonus.aimant > 0 && obj.userData.type === 'piece') attirer(obj, dt);
    if (obj.position.z - obj.userData.demiZ > camera.position.z + 1) retirer(i);
  }
}

// Collision « balayée » : on teste toute la distance parcourue pendant l'image,
// pour ne jamais traverser une barrière fine quand on va vite.
function verifierCollisions(dz) {
  for (let i = objets.length - 1; i >= 0; i--) {
    const obj = objets[i];
    const d = obj.userData;
    const z = obj.position.z;
    if (z + d.demiZ < -HEROS_DEMI_PROFONDEUR || z - dz - d.demiZ > HEROS_DEMI_PROFONDEUR) continue;
    if (Math.abs(obj.position.x - joueur.x) > d.demiX + HEROS_DEMI_LARGEUR) continue;

    if (d.aRamasser) {
      const y = obj.position.y;
      if (y > joueur.y - 0.4 && y < joueur.y + HEROS_HAUTEUR + 0.2) {
        eclatPiece(obj.position.x, obj.position.y, obj.position.z);
        retirer(i);
        if (d.bonus) {
          prendreBonus(d.type);
        } else {
          sons.piece();
          const gain = bonus.double > 0 ? 2 : 1;
          partie.pieces += gain;
          progresser('pieces', gain);
          atteindre('piecesPartie', partie.pieces);
        }
      }
    } else if (joueur.y < d.hauteur) {
      if (bonus.bouclier || bonus.repit > 0) {
        // Le bouclier casse et l'obstacle avec ; le court répit couvre l'obstacle d'à côté
        // quand le héros est entre deux couloirs
        if (bonus.bouclier) casserBouclier();
        briserObstacle(obj);
        retirer(i);
        continue;
      }
      perdre();
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Bonus : aimant, bouclier et pièces ×2
// ---------------------------------------------------------------------------
// aimant, double, repit : secondes restantes
const bonus = { aimant: 0, double: 0, bouclier: false, repit: 0 };

function annulerBonus() {
  Object.assign(bonus, { aimant: 0, double: 0, bouclier: false, repit: 0 });
}

function prendreBonus(type) {
  if (type === 'bouclier') bonus.bouclier = true;
  else bonus[type] = DUREE_BONUS[type]; // en reprendre un relance sa durée
  sons.bonus();
  progresser('bonus');
}

function mettreAJourBonus(dt) {
  bonus.repit = Math.max(0, bonus.repit - dt);
  for (const type of Object.keys(DUREE_BONUS)) {
    if (bonus[type] === 0) continue;
    bonus[type] = Math.max(0, bonus[type] - dt);
    if (bonus[type] === 0) sons.bonusFini();
  }
}

// La pièce glisse vers le héros sur les côtés et en hauteur ; la piste fait le reste
function attirer(piece, dt) {
  const p = piece.position;
  if (p.z > 0 || p.z < -vitesseEffective() * ANTICIPATION_AIMANT) return;
  const k = 1 - Math.exp(-FORCE_AIMANT * dt);
  p.x += (joueur.x - p.x) * k;
  p.y += (joueur.y + 1.1 - p.y) * k;
}

function casserBouclier() {
  bonus.bouclier = false;
  bonus.repit = REPIT_APRES_CHOC;
  partie.secousse = 0.35;
  sons.bouclierCasse();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    emettre(geoPoussiere, i % 2 ? COULEURS.bouclier : 0xffffff, joueur.x + Math.cos(a) * 1.2, joueur.y + 1.35 + Math.sin(a) * 1.2, 0.3,
      Math.cos(a) * hasard(3, 6), Math.sin(a) * hasard(3, 6), hasard(0, 2), hasard(0.4, 0.6), 0.7, -0.6, 4, false);
  }
}

function briserObstacle(obj) {
  const couleur = obj.userData.type === 'bloc' ? COULEURS.bloc : COULEURS.barriere;
  for (let i = 0; i < 12; i++) {
    emettre(geoPoussiere, i % 3 ? couleur : 0xffffff,
      obj.position.x + hasard(-0.8, 0.8), hasard(0.2, obj.userData.hauteur), obj.position.z,
      hasard(-5, 5), hasard(2, 6), hasard(-8, -2), hasard(0.5, 0.8), hasard(0.8, 1.6), -0.5, 12, false);
  }
}

// Bulle du bouclier : presque transparente au centre, lumineuse sur le bord
const bulle = new THREE.Mesh(
  new THREE.SphereGeometry(1.5, 32, 20),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { couleur: { value: new THREE.Color(COULEURS.bouclier) } },
    vertexShader: /* glsl */ `
      varying vec3 vNormale, vVue;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vNormale = normalMatrix * normal;
        vVue = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 couleur;
      varying vec3 vNormale, vVue;
      void main() {
        float bord = 1.0 - max(0.0, dot(normalize(vNormale), normalize(vVue)));
        gl_FragColor = vec4(mix(couleur, vec3(1.0), bord * bord * 0.6), 0.12 + 0.75 * bord * bord);
        #include <colorspace_fragment>
      }`,
  }),
);
bulle.visible = false;
scene.add(bulle);

// Aimant : des anneaux au sol qui se resserrent sur le héros
const geoOnde = new THREE.RingGeometry(0.9, 1, 48);
const ondes = [0, 1, 2].map(() => {
  const onde = new THREE.Mesh(
    geoOnde,
    new THREE.MeshBasicMaterial({ color: COULEURS.aimant, transparent: true, depthWrite: false }),
  );
  onde.rotation.x = -Math.PI / 2;
  onde.visible = false;
  scene.add(onde);
  return onde;
});

let tempsBonus = 0;
let minuteurEtincelles = 0;
function animerBonus(dt) {
  tempsBonus += dt;
  bulle.visible = bonus.bouclier;
  bulle.position.set(joueur.x, joueur.y + 1.35, 0);
  bulle.scale.setScalar(1 + 0.03 * Math.sin(tempsBonus * 5));

  ondes.forEach((onde, i) => {
    onde.visible = bonus.aimant > 0;
    const t = (tempsBonus * 1.2 + i / ondes.length) % 1;
    onde.position.set(joueur.x, 0.06, 0);
    onde.scale.setScalar(3.2 - 2.6 * t);
    onde.material.opacity = 0.8 * t;
  });

  // Pièces ×2 : pluie d'étincelles dorées autour du héros
  minuteurEtincelles -= dt;
  if (bonus.double > 0 && minuteurEtincelles <= 0) {
    minuteurEtincelles = 0.03;
    const a = hasard(0, Math.PI * 2);
    emettre(geoEtincelle, Math.random() < 0.7 ? COULEURS.double : 0xffffff,
      joueur.x + Math.cos(a) * 0.95, joueur.y + hasard(0.2, 2.4), Math.sin(a) * 0.95,
      0, hasard(1, 2.2), 0, hasard(0.5, 0.8), hasard(1.3, 2.1), -0.7, 0, false);
  }
}

// ---------------------------------------------------------------------------
// Partie : états (accueil → course → fin), score et meilleur score
// ---------------------------------------------------------------------------
const ui = {
  hud: document.getElementById('hud'),
  score: document.getElementById('score'),
  pieces: document.getElementById('pieces'),
  depart: document.getElementById('ecranDepart'),
  fin: document.getElementById('ecranFin'),
  scoreFin: document.getElementById('scoreFin'),
  meilleurFin: document.getElementById('meilleurFin'),
  record: document.getElementById('nouveauRecord'),
  rejouer: document.getElementById('rejouer'),
  menu: document.getElementById('menu'),
  recordMenu: document.getElementById('recordMenu'),
  dash: document.getElementById('dash'),
  jaugeDash: document.getElementById('jaugeDash'),
  flash: document.getElementById('flash'),
  bonus: Object.fromEntries(['aimant', 'bouclier', 'double'].map((type) => {
    const bulleHud = document.getElementById(`bonus-${type}`);
    return [type, { bulle: bulleHud, jauge: bulleHud.querySelector('.jauge span') }];
  })),
};

const partie = {
  etat: 'accueil', // 'accueil' | 'course' | 'fin' (mode infini) | 'rivaux' (mode Course, voir course.js)
  vitesse: VITESSE_DEPART,
  distance: 0,
  pieces: 0,
  secousse: 0,
  dashRestant: 0,   // secondes de dash restantes
  dashRecharge: 0,  // secondes avant que le dash soit de nouveau prêt
  boost: 0,         // 0 → 1 : intensité du dash, lissée
};

// Vitesse réellement appliquée (vitesse de base × bonus du dash)
function vitesseEffective() {
  return partie.vitesse * (1 + (DASH_MULTIPLICATEUR - 1) * partie.boost);
}

function lancerDash() {
  if (enPause || partie.etat !== 'course' || partie.dashRestant > 0 || partie.dashRecharge > 0) return;
  partie.dashRestant = DASH_DUREE;
  sons.dash();
  progresser('dash');
  signaler('dash');
}

function mettreAJourDash(dt) {
  if (partie.dashRestant > 0) {
    partie.dashRestant = Math.max(0, partie.dashRestant - dt);
    if (partie.dashRestant === 0) partie.dashRecharge = DASH_RECHARGE; // la recharge commence à la fin du dash
  } else if (partie.dashRecharge > 0) {
    partie.dashRecharge = Math.max(0, partie.dashRecharge - dt);
    if (partie.dashRecharge === 0) sons.dashPret();
  }
  const cible = partie.dashRestant > 0 ? 1 : 0;
  partie.boost += (cible - partie.boost) * (1 - Math.exp(-8 * dt));
  if (partie.boost < 0.001) partie.boost = 0;
}

let dernierEtatJauge = '';
function afficherJaugeDash() {
  let remplissage;
  let etat;
  if (partie.dashRestant > 0) {
    remplissage = partie.dashRestant / DASH_DUREE;
    etat = 'actif';
  } else if (partie.dashRecharge > 0) {
    remplissage = 1 - partie.dashRecharge / DASH_RECHARGE;
    etat = 'recharge';
  } else {
    remplissage = 1;
    etat = 'pret';
  }
  const cle = etat + Math.round(remplissage * 200);
  if (cle === dernierEtatJauge) return; // on évite de toucher au DOM pour rien
  dernierEtatJauge = cle;
  ui.dash.className = 'bulle dash ' + etat;
  ui.jaugeDash.style.transform = `scaleX(${remplissage})`;
}

function afficherJaugesBonus() {
  for (const [type, { bulle: bulleHud, jauge }] of Object.entries(ui.bonus)) {
    // Le bouclier n'a pas de durée : sa jauge reste pleine jusqu'au choc
    const reste = type === 'bouclier' ? Number(bonus.bouclier) : bonus[type] / DUREE_BONUS[type];
    if (reste === 0 && bulleHud.hidden) continue;
    bulleHud.hidden = reste === 0;
    bulleHud.classList.toggle('bientot-fini', type !== 'bouclier' && bonus[type] < 2);
    jauge.style.transform = `scaleX(${reste})`;
  }
}

function scoreActuel() {
  return Math.floor(partie.distance * POINTS_PAR_UNITE) + partie.pieces * POINTS_PAR_PIECE;
}

const lireMeilleurScore = () => Number(lire(CLE_MEILLEUR_SCORE)) || 0;

// Écrire dans la page coûte cher : seulement quand la valeur change
function ecrireTexte(element, valeur) {
  if (element.textContent !== String(valeur)) element.textContent = valeur;
}

function afficherHud() {
  ecrireTexte(ui.score, scoreActuel());
  ecrireTexte(ui.pieces, partie.pieces);
  afficherJaugeDash();
  afficherJaugesBonus();
}

function reinitialiser() {
  faireLePoint();
  viderPiste();
  Object.assign(joueur, { couloir: 0, x: 0, y: 0, vy: 0, auSol: true });
  partie.vitesse = VITESSE_DEPART;
  partie.distance = 0;
  partie.pieces = 0;
  partie.secousse = 0;
  partie.dashRestant = 0;
  partie.dashRecharge = 0;
  partie.boost = 0;
  annulerBonus();
  heros.userData.corps.rotation.x = 0;
  if (!tutorielAFaire()) preparerRangees();
  afficherHud();
}

// L'état est aussi écrit sur <body> : le CSS s'en sert pour placer le bouton son
function changerEtat(etat) {
  partie.etat = etat;
  document.body.dataset.etat = etat;
}

function demarrer() {
  if (partie.etat === 'course') return;
  reinitialiser();
  changerEtat('course');
  if (tutorielAFaire()) lancerTutoriel(commencerApresTutoriel);
  sons.depart();
  musique.demarrer();
  ui.depart.hidden = true;
  ui.fin.hidden = true;
  ui.hud.hidden = false;
  horloge.getDelta(); // ne pas compter le temps passé sur l'écran
}

// La vraie partie s'enchaîne sans coupure : on remet juste les compteurs à zéro
function commencerApresTutoriel() {
  Object.assign(partie, { vitesse: VITESSE_DEPART, distance: 0, dashRecharge: 0 });
  preparerRangees();
  sons.depart();
}

function preparerRangees() {
  zDerniereRangee = Z_PREMIERE_RANGEE + ESPACEMENT_MIN;
  prochainEspacement = ESPACEMENT_MIN;
  genererSiBesoin();
}

// Mode Course contre 3 rivaux : même piste et même héros, mais tout le reste est dans course.js
function demarrerRivaux() {
  if (partie.etat === 'course') return;
  if (tutorielAFaire()) {
    // Le tutoriel se joue sur la piste vide du mode infini, puis la course démarre
    demarrer();
    fermerTutoriel();
    lancerTutoriel(() => {
      musique.arreter();
      changerEtat('accueil');
      demarrerRivaux();
    });
    return;
  }
  changerPiste(course.pisteChoisie());
  reinitialiser();
  viderPiste(); // course.js pose ses propres obstacles
  changerEtat('rivaux');
  ui.depart.hidden = true;
  ui.fin.hidden = true;
  ui.hud.hidden = true;
  course.lancer();
  horloge.getDelta();
}

// ---------------------------------------------------------------------------
// Pause : bouton, Échap ou P, et automatique quand la page passe en arrière-plan
// ---------------------------------------------------------------------------
const ecranPause = document.getElementById('ecranPause');
const chiffreReprise = document.getElementById('reprise');
const PAS_REPRISE = 450; // ms par chiffre du petit décompte avant de repartir
let enPause = false;
let minuterieReprise = null;

function mettreEnPause() {
  if (!partieLancee() || (partie.etat === 'rivaux' && !course.enPiste())) return;
  clearTimeout(minuterieReprise);
  chiffreReprise.hidden = true;
  enPause = true;
  gestes.clear();
  musique.arreter();
  if (!ecranPause.open) ecranPause.showModal();
}

function reprendre(chiffre = 3) {
  chiffreReprise.hidden = chiffre === 0;
  chiffreReprise.textContent = chiffre;
  if (chiffre > 0) {
    minuterieReprise = setTimeout(reprendre, PAS_REPRISE, chiffre - 1);
    return;
  }
  enPause = false;
  horloge.getDelta(); // ne pas compter le temps de la pause
  if (partie.etat === 'course' || course.debogage.phase === 'course') musique.demarrer();
}

// Échap ferme le panneau tout seul : même effet que « Reprendre »
ecranPause.addEventListener('close', () => {
  document.activeElement?.blur();
  if (enPause) reprendre();
});
document.getElementById('reprendre').addEventListener('click', () => ecranPause.close());
document.getElementById('abandonner').addEventListener('click', () => {
  enPause = false;
  ecranPause.close();
  fermerTutoriel();
  if (partie.etat === 'rivaux') course.quitter();
  else {
    encaisser(); // les pièces ramassées restent acquises
    retourAccueil();
  }
});
document.getElementById('boutonPause').addEventListener('click', mettreEnPause);
document.addEventListener('visibilitychange', () => { if (document.hidden) mettreEnPause(); });

function retourAccueil() {
  reinitialiser();
  viderPiste();
  changerPiste('cerisiers');
  changerEtat('accueil');
  ui.fin.hidden = true;
  ui.hud.hidden = true;
  afficherMenu();
}

function afficherMenu() {
  const record = lireMeilleurScore();
  if (record) ui.recordMenu.textContent = `Ton record : ${record}`;
  ui.depart.hidden = false;
}

// Fin d'une partie infinie, perdue ou abandonnée : record, tirelire et missions
function encaisser() {
  const score = scoreActuel();
  const ancien = lireMeilleurScore();
  const record = score > ancien;
  if (record) ecrire(CLE_MEILLEUR_SCORE, score);
  remplirTirelire(partie.pieces);
  progresser('metres', partie.distance);
  atteindre('score', score);
  faireLePoint();
  return { score, ancien, record };
}

function perdre() {
  changerEtat('fin');
  partie.secousse = 0.6;
  partie.dashRestant = 0;
  annulerBonus();
  // Flash blanc : on relance l'animation CSS
  ui.flash.classList.remove('actif');
  void ui.flash.offsetWidth;
  ui.flash.classList.add('actif');
  sons.gameOver();
  musique.arreter();
  const { score, ancien, record } = encaisser();
  ui.scoreFin.textContent = score;
  ui.meilleurFin.textContent = Math.max(score, ancien);
  ui.record.hidden = !record;
  preparerEnvoi({ score, pieces: partie.pieces });
  ui.fin.hidden = false;
  afficherHud();
}

// ---------------------------------------------------------------------------
// État du joueur et contrôles
// ---------------------------------------------------------------------------
const joueur = {
  couloir: 0,       // -1 gauche, 0 centre, 1 droite
  x: 0,
  y: 0,
  vy: 0,
  auSol: true,
  ecart: 0,         // distance latérale jusqu'au couloir visé
  tempsCourse: 0,
};

const partieLancee = () => partie.etat === 'course' || partie.etat === 'rivaux';

function changerCouloir(direction) {
  if (enPause || !partieLancee() || (partie.etat === 'rivaux' && !course.peutBouger())) return;
  const avant = joueur.couloir;
  joueur.couloir = THREE.MathUtils.clamp(joueur.couloir + direction, -1, 1);
  if (joueur.couloir === avant) return;
  sons.couloir();
  signaler('couloir');
}

function sauter() {
  if (enPause || !partieLancee() || (partie.etat === 'rivaux' && !course.peutSauter())) return;
  if (joueur.auSol) {
    joueur.vy = FORCE_SAUT;
    joueur.auSol = false;
    sons.saut();
    progresser('saut');
    signaler('saut');
  }
}

window.addEventListener('keydown', (e) => {
  activerSon(); // le navigateur n'autorise le son qu'après un geste du joueur
  // Saisie du pseudo, panneau ouvert (classement, boutique…) ou bouton choisi au clavier : ce n'est pas pour le jeu
  if (document.querySelector('dialog[open]') || e.target.closest?.('input')) return;
  if (e.target.closest?.('button') && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return; // raccourcis du navigateur
  if (e.code === 'Escape' || e.key.toLowerCase() === 'p') {
    if (!e.repeat) mettreEnPause();
    e.preventDefault();
    return;
  }
  // Le M se repère par sa lettre : il n'est pas au même endroit sur un clavier AZERTY
  if (e.key.toLowerCase() === 'm') {
    if (!e.repeat) afficherBoutonSon(basculerMuet());
    return;
  }
  if (partie.etat === 'rivaux' && course.touche(e)) {
    e.preventDefault();
    return;
  }
  if (partie.etat === 'accueil' && ['ArrowUp', 'ArrowDown'].includes(e.code)) {
    // Dans le menu, ↑ et ↓ passent d'un bouton à l'autre (puis Entrée)
    const boutons = [...ui.menu.querySelectorAll('button')];
    const sens = e.code === 'ArrowDown' ? 1 : -1;
    const ou = boutons.indexOf(document.activeElement);
    boutons[ou < 0 ? 0 : (ou + sens + boutons.length) % boutons.length].focus();
    e.preventDefault();
    return;
  }
  switch (e.code) {
    case 'ArrowLeft':
    case 'KeyA':
      if (!e.repeat) changerCouloir(-1);
      e.preventDefault();
      break;
    case 'ArrowRight':
    case 'KeyD':
      if (!e.repeat) changerCouloir(1);
      e.preventDefault();
      break;
    case 'Space':
    case 'ArrowUp':
    case 'KeyW':
      if (partie.etat === 'accueil' && e.code === 'Space') demarrer();
      else sauter();
      e.preventDefault();
      break;
    case 'ShiftLeft':
    case 'ShiftRight':
      if (!e.repeat) lancerDash();
      break;
    case 'Enter':
    case 'NumpadEnter':
      if (partie.etat === 'fin' && !e.repeat) demarrer();
      e.preventDefault();
      break;
  }
});

window.addEventListener('pointerdown', () => activerSon());
window.addEventListener('pointerup', () => activerSon()); // au doigt, c'est le relâchement qui autorise le son

// Tactile : glisser ← / → = couloir, glisser ↑ ou toucher = sauter, glisser ↓ = Dash.
// Dès qu'un doigt s'éloigne de seuilGlisse() pixels de son point de départ, on agit et sa
// position devient le nouveau départ : on peut enchaîner les glissés sans lever le doigt.
// Un geste vif ne change que d'un couloir : après un changement, la suite du mouvement dans
// le même sens est ignorée (geste.sens) pendant DELAI_COULOIR, puis tant que le doigt n'a
// pas ralenti. Repartir dans l'autre sens est possible dès la fin du délai.
//
// On utilise les événements « touch » et non « pointer » : sur iPhone, Safari peut annuler
// ces derniers en plein glissé. preventDefault() (d'où passive: false) l'empêche de prendre
// le geste pour un défilement, un zoom ou une sélection de texte.
const gestes = new Map(); // un geste par doigt posé
const ecouteTactile = { passive: false };
let dernierCouloirTactile = -Infinity; // moment du dernier changement de couloir au doigt
// Boutons, champ du pseudo, panneaux du classement et de la boutique : on laisse faire le navigateur
const surInterface = (e) => e.target instanceof Element && e.target.closest('button, input, dialog') !== null;

window.addEventListener('touchstart', (e) => {
  if (surInterface(e)) return; // laisse le navigateur produire le clic
  if (e.cancelable) e.preventDefault();
  if (!partieLancee()) return;
  for (const doigt of e.changedTouches) {
    gestes.set(doigt.identifier, {
      x: doigt.clientX,
      y: doigt.clientY,
      aGlisse: false,
      sens: 0, // sens du dernier changement de couloir tant que le geste vif continue
      xAvant: doigt.clientX,
      tAvant: e.timeStamp,
    });
  }
}, ecouteTactile);

window.addEventListener('touchmove', (e) => {
  if (surInterface(e)) return;
  if (e.cancelable) e.preventDefault();
  for (const doigt of e.changedTouches) {
    const geste = gestes.get(doigt.identifier);
    if (!geste) continue;
    const dx = doigt.clientX - geste.x;
    const dy = doigt.clientY - geste.y;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const vitesse = Math.abs(doigt.clientX - geste.xAvant) / Math.max(1, e.timeStamp - geste.tAvant);
    Object.assign(geste, { xAvant: doigt.clientX, tAvant: e.timeStamp });

    const delaiPasse = e.timeStamp - dernierCouloirTactile >= DELAI_COULOIR;
    if (delaiPasse && vitesse < VITESSE_GESTE_VIF) geste.sens = 0; // le doigt a ralenti : geste fini
    if (horizontal && geste.sens !== 0 && Math.sign(dx) === geste.sens) {
      Object.assign(geste, { x: doigt.clientX, y: doigt.clientY }); // suite du même geste : ignorée
      continue;
    }

    if (Math.max(Math.abs(dx), Math.abs(dy)) < seuilGlisse()) continue;
    geste.aGlisse = true;
    if (horizontal) {
      if (!delaiPasse) continue; // le mouvement reste en attente jusqu'à la fin du délai
      changerCouloir(Math.sign(dx));
      dernierCouloirTactile = e.timeStamp;
      geste.sens = Math.sign(dx);
    } else if (dy < 0) sauter();
    else lancerDash();
    Object.assign(geste, { x: doigt.clientX, y: doigt.clientY });
  }
}, ecouteTactile);

window.addEventListener('touchend', (e) => {
  activerSon();
  for (const doigt of e.changedTouches) {
    const geste = gestes.get(doigt.identifier);
    gestes.delete(doigt.identifier);
    if (!geste || geste.aGlisse) continue;
    // Simple toucher (ou petit glissé vers le haut) = saut ; un glissé trop court ne fait rien
    const dx = Math.abs(doigt.clientX - geste.x);
    const dy = doigt.clientY - geste.y;
    if (Math.max(dx, Math.abs(dy)) < Math.max(14, seuilGlisse() * PART_TOUCHER) || -dy > dx) sauter();
  }
});
window.addEventListener('touchcancel', (e) => {
  for (const doigt of e.changedTouches) gestes.delete(doigt.identifier);
});

document.getElementById('boutonInfini').addEventListener('click', () => {
  document.activeElement?.blur(); // pour qu'Espace ne « reclique » pas dessus
  if (partie.etat === 'accueil') demarrer();
});
document.getElementById('revoirTutoriel').addEventListener('click', () => {
  document.getElementById('ecranReglages').close();
  if (partie.etat !== 'accueil') retourAccueil();
  oublierTutoriel();
  demarrer();
});
document.getElementById('menuFin').addEventListener('click', () => {
  document.activeElement?.blur();
  if (partie.etat === 'fin') retourAccueil();
});

// Bouton son (coin de l'écran) ; la touche M fait la même chose
const boutonSon = document.getElementById('boutonSon');
function afficherBoutonSon(muet) {
  boutonSon.textContent = muet ? '🔇' : '🔊';
  boutonSon.setAttribute('aria-label', muet ? 'Activer le son' : 'Couper le son');
}
afficherBoutonSon(estMuet());
boutonSon.addEventListener('click', () => {
  activerSon();
  afficherBoutonSon(basculerMuet());
  boutonSon.blur(); // pour qu'Espace ne « reclique » pas dessus
});
ui.rejouer.addEventListener('click', () => {
  ui.rejouer.blur();
  if (partie.etat === 'fin') demarrer();
});

// ---------------------------------------------------------------------------
// Boucle de jeu
// ---------------------------------------------------------------------------
// Déplacement d'un coureur (le héros ou un rival). Renvoie true au moment où il atterrit.
function deplacerCoureur(p, dt) {
  // Déplacement latéral fluide : on rapproche x de la cible de façon exponentielle
  p.ecart = p.couloir * LARGEUR_COULOIR - p.x;
  p.x += p.ecart * (1 - Math.exp(-VITESSE_LATERALE * dt));

  // Saut avec gravité
  if (p.auSol) return false;
  p.vy -= GRAVITE * dt;
  p.y += p.vy * dt;
  if (p.y > 0) return false;
  p.y = 0;
  p.vy = 0;
  p.auSol = true;
  return true;
}

function animerCoureur(modele, p, dt, vitesse, attente) {
  const { corps, brasG, brasD, jambeG, jambeD, pan } = modele.userData;
  // Les foulées accélèrent avec la vitesse
  p.tempsCourse += dt * 13 * (attente ? 1 : Math.sqrt(vitesse / VITESSE_DEPART));
  const t = p.tempsCourse;

  if (attente) {
    // Pose d'attente : respiration tranquille
    const souffle = Math.sin(t * 0.19);
    jambeG.rotation.x = jambeD.rotation.x = 0;
    brasG.rotation.x = brasD.rotation.x = 0.1 + souffle * 0.05;
    corps.position.y = souffle * 0.03;
  } else if (p.auSol) {
    const balance = Math.sin(t) * 0.9;
    jambeG.rotation.x = balance;
    jambeD.rotation.x = -balance;
    brasG.rotation.x = -balance;
    brasD.rotation.x = balance;
    corps.position.y = Math.abs(Math.cos(t)) * 0.12;
  } else {
    // Pose de saut : jambes repliées, bras en l'air
    const k = 1 - Math.exp(-13.4 * dt); // même allure quel que soit le nombre d'images/s
    jambeG.rotation.x = THREE.MathUtils.lerp(jambeG.rotation.x, -0.9, k);
    jambeD.rotation.x = THREE.MathUtils.lerp(jambeD.rotation.x, 0.4, k);
    brasG.rotation.x = THREE.MathUtils.lerp(brasG.rotation.x, -2.6, k);
    brasD.rotation.x = THREE.MathUtils.lerp(brasD.rotation.x, -2.6, k);
    corps.position.y = 0;
  }
  // Inclinaison dans les virages + légère penche en avant
  corps.rotation.z = THREE.MathUtils.clamp(-p.ecart * 0.25, -0.4, 0.4);
  corps.rotation.y = THREE.MathUtils.clamp(-p.ecart * 0.3, -0.5, 0.5);
  corps.rotation.x = attente ? 0 : -0.12;
  pan.rotation.y = Math.sin(t * 0.7) * 0.3;
}

// Ombre au sol : rétrécit quand on monte
function ajusterOmbre(ombre, hauteur) {
  const s = 1 / (1 + hauteur * 0.35);
  ombre.scale.setScalar(s);
  ombre.material.opacity = 0.25 * s;
}

function mettreAJourJoueur(dt, vitesse = vitesseEffective(), attente = partie.etat === 'accueil') {
  if (deplacerCoureur(joueur, dt)) {
    poussiereAtterrissage();
    sons.atterrissage();
  }
  animerCoureur(heros, joueur, dt, vitesse, attente);
  heros.position.set(joueur.x, joueur.y, 0);
  // Dans le menu, il regarde le joueur et lui fait signe de temps en temps
  heros.rotation.y = vue.menu * (Math.PI - 0.25 * vue.cote);
  const signe = vue.menu * THREE.MathUtils.smoothstep(Math.sin(joueur.tempsCourse * 0.1), 0.2, 0.5);
  const { brasD } = heros.userData;
  brasD.rotation.z = signe * (2.5 + 0.3 * Math.sin(joueur.tempsCourse * 0.8));
  ombreSol.position.x = joueur.x;
  ajusterOmbre(ombreSol, joueur.y);
}

// x, y : position en jeu ; menu : 0 en jeu → 1 dans le menu (lissé) ; cote : 1 si le héros est
// à droite du menu (écran large), 0 s'il est au-dessus (téléphone tenu droit)
const vue = { x: 0, y: 4.2, menu: 1, cote: 1 };
const cibleVue = new THREE.Vector3();
const cibleMenu = new THREE.Vector3();
const positionMenu = new THREE.Vector3();

function mettreAJourCamera(dt) {
  // La caméra suit doucement le héros sur le côté et un peu en hauteur
  const k = 1 - Math.exp(-4 * dt);
  vue.x += (joueur.x * 0.6 - vue.x) * k;
  vue.y += (4.2 + joueur.y * 0.3 - vue.y) * k;

  // Petite secousse au moment du choc
  if (partie.secousse > 0) {
    partie.secousse = Math.max(0, partie.secousse - dt);
    const a = partie.secousse * 0.7;
    vue.x += hasard(-a, a);
    vue.y += hasard(-a, a);
  }
  camera.position.set(vue.x, vue.y, 7.5);
  cibleVue.set(joueur.x * 0.4, 1.2 + joueur.y * 0.2, -6);

  // Menu : plus près du héros, décalé pour laisser la place aux boutons
  vue.menu += (Number(partie.etat === 'accueil') - vue.menu) * (1 - Math.exp(-5 * dt));
  if (vue.menu < 0.001) vue.menu = 0;
  if (vue.menu > 0) {
    const distance = vue.cote ? 5 : 7;
    const demiHauteur = Math.tan(THREE.MathUtils.degToRad(fovBase / 2)) * distance;
    const x = vue.cote ? -0.42 * demiHauteur * camera.aspect : 0;
    const y = vue.cote ? 1.5 : 1.45 - 0.16 * demiHauteur;
    camera.position.lerp(positionMenu.set(x, y + 0.5, distance), vue.menu);
    cibleVue.lerp(cibleMenu.set(x, y, 0), vue.menu);
  }
  camera.lookAt(cibleVue);

  const fov = fovBase + partie.boost * 10;
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  soleil.position.set(joueur.x + 6, 12, 6);
  soleil.target.position.set(joueur.x, 0, 0);
}

const horloge = new THREE.Clock();

// Compteur d'images par seconde (lisible dans la console : __jeu.ips)
const ips = { valeur: 0, images: 0, temps: 0 };
function mesurerImages(dt) {
  ips.images++;
  ips.temps += dt;
  if (ips.temps >= 0.5) {
    ips.valeur = Math.round(ips.images / ips.temps);
    ips.images = 0;
    ips.temps = 0;
  }
}
function boucle() {
  const dt = Math.min(horloge.getDelta(), 1 / 20); // évite les grands sauts si l'onglet était en pause
  if (enPause) {
    rendu.render(scene, camera);
    return;
  }

  let dz = 0;
  let vitesseVue = 0;
  if (partie.etat === 'course') {
    if (!tutorielActif()) partie.vitesse = Math.min(VITESSE_MAX, partie.vitesse + ACCELERATION * dt);
    mettreAJourDash(dt);
    mettreAJourBonus(dt);
    dz = vitesseEffective() * dt;
    if (!tutorielActif()) partie.distance += dz;
    avancerPiste(dz);
    avancerObjets(dz, dt);
    if (!tutorielActif()) genererSiBesoin();
    mettreAJourJoueur(dt);
    verifierCollisions(dz);
    if (partie.etat === 'course') afficherHud();
  } else if (partie.etat === 'accueil') {
    mettreAJourJoueur(dt);
  } else if (partie.etat === 'rivaux') {
    vitesseVue = course.mettreAJour(dt);
    dz = vitesseVue * dt;
    avancerPiste(dz);
  } else {
    // Game over : le monde est figé, le héros bascule en arrière, les pièces tournent encore
    const { corps } = heros.userData;
    corps.rotation.x += (0.5 - corps.rotation.x) * (1 - Math.exp(-10 * dt));
    for (const obj of objets) if (obj.userData.aRamasser) obj.rotation.y += dt * 5;
  }

  // Effets (tournent aussi sur les écrans d'accueil et de fin)
  if (partie.etat === 'fin') partie.boost = 0;
  if (partie.etat === 'course') vitesseVue = vitesseEffective();
  animerDecorLointain(dt, vitesseVue);
  animerPetales(dt, dz);
  animerBonus(dt);
  animerParticules(dt, dz);
  animerTrainee(dt, dz, partie.boost);
  const intensiteLignes = Math.max(
    (vitesseVue - SEUIL_LIGNES_VITESSE) / (VITESSE_MAX - SEUIL_LIGNES_VITESSE),
    partie.boost,
  );
  dessinerLignesVitesse(dt, THREE.MathUtils.clamp(intensiteLignes, 0, 1));

  dessinerPieces();
  mettreAJourCamera(dt);
  rendu.render(scene, camera);
  mesurerImages(dt);
  adapterQualite(dt);
}

// ---------------------------------------------------------------------------
// Adaptation à la taille de la fenêtre
// ---------------------------------------------------------------------------
// Applique une entrée de QUALITES (réglage du joueur ; « auto » commence par la plus belle)
function appliquerQualite(nom) {
  const { densite, ombres, flocons, contours } = QUALITES[nom];
  rendu.setPixelRatio(Math.min(window.devicePixelRatio, densite));
  soleil.castShadow = ombres > 0;
  if (ombres > 0 && soleil.shadow.mapSize.x !== ombres) {
    soleil.shadow.mapSize.set(ombres, ombres);
    soleil.shadow.map?.dispose(); // recréée à la bonne taille à l'image suivante
    soleil.shadow.map = null;
  }
  petales.count = Math.round(NB_PETALES * flocons);
  montrerContours(contours);
}

// Qualité « auto » : si le jeu rame plusieurs secondes d'affilée, on descend d'un cran. Si cela n'a
// presque rien changé (téléphone bridé à 30 images/s pour la batterie), on remonte et on n'y
// touche plus. Le cran trouvé est gardé pour la prochaine fois.
const CRANS = ['haute', 'moyenne', 'basse'];
const IPS_MIN = 48;
const CLE_CRAN = 'animeRun.qualiteAuto';
const auto = { cran: Math.max(0, CRANS.indexOf(lire(CLE_CRAN))), temps: 0, images: 0, avant: 0, fige: false };

function poserCran(cran) {
  auto.cran = cran;
  ecrire(CLE_CRAN, CRANS[cran]);
  appliquerQualite(CRANS[cran]);
}

function adapterQualite(dt) {
  if (reglages.qualite !== 'auto' || auto.fige || !partieLancee()) return;
  if (dt >= 1 / 20) return; // onglet en pause, chargement… : pas représentatif
  auto.temps += dt;
  auto.images++;
  if (auto.temps < 3) return;
  const ipsMoyen = auto.images / auto.temps;
  auto.temps = auto.images = 0;
  if (auto.avant && ipsMoyen < auto.avant * 1.12) {
    auto.fige = true;
    poserCran(auto.cran - 1);
  } else if (ipsMoyen < IPS_MIN && auto.cran < CRANS.length - 1) {
    auto.avant = ipsMoyen;
    poserCran(auto.cran + 1);
  } else auto.avant = 0;
}

function choisirQualite() {
  appliquerQualite(reglages.qualite === 'auto' ? CRANS[auto.cran] : reglages.qualite);
}
choisirQualite();
surReglage('qualite', () => {
  Object.assign(auto, { cran: 0, temps: 0, images: 0, avant: 0, fige: false });
  ecrire(CLE_CRAN, '');
  choisirQualite();
});

let fovBase = 60;
function redimensionner() {
  const l = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = l / h;
  // En mode portrait, on élargit le champ de vision pour garder les 3 couloirs visibles
  vue.cote = camera.aspect > 1.15 ? 1 : 0;
  fovBase = camera.aspect < 1 ? 60 + (1 - camera.aspect) * 30 : 60;
  camera.fov = fovBase + partie.boost * 10;
  camera.updateProjectionMatrix();
  rendu.setSize(l, h);
  canevasLignes.width = l;
  canevasLignes.height = h;
  lignesAffichees = false;
}
window.addEventListener('resize', redimensionner);
redimensionner();

// Tout ce qui est lent est fait pendant le chargement, pour éviter les à-coups en jeu :
// shaders (y compris ceux de la traînée, encore invisible) et ouverture de la sortie audio.
// Les bonus aussi sont préparés ici (posés un instant sur la piste, puis mis en réserve).
changerPiste('cerisiers'); // le mode infini se joue toujours dans la forêt
for (const type of new Set(TYPES_BONUS)) placer(type, 0, 0);
rendu.compile(scene, camera);
rendu.initTexture(textureDouble);
viderPiste();
preparerSon();
rendu.setAnimationLoop(boucle);

course.installer({
  scene, camera, joueur, partie, heros, sons, musique,
  toon, avecContour, bloc, boule, fabriquer, creerHeros,
  deplacerCoureur, animerCoureur, mettreAJourJoueur, ombreSol, ajusterOmbre,
  emettre, geoPoussiere, geoEtincelle, briserObstacle, progresser, faireLePoint,
  demarrer: demarrerRivaux, retourAccueil, enPause: () => enPause,
  LARGEUR_COULOIR, FORCE_SAUT, HEROS_DEMI_LARGEUR, HEROS_DEMI_PROFONDEUR, largeurPiste,
});

installerMissions(sons);

changerEtat('accueil');
afficherMenu();

window.__jeuDemarre = true;
document.getElementById('erreur').hidden = true;
// Accès pratique pour le débogage / les tests dans la console
window.__jeu = { auto, mettreEnPause, get enPause() { return enPause; }, rendu, reglages, soleil, joueur, partie, sons, musique, objets, particules, pointsTrainee, ips, bonus, placer, changerCouloir, sauter, lancerDash, demarrer, scoreActuel, course: course.debogage, missions: debogageMissions };
