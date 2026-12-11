// Anime Run — étape 2 : obstacles, pièces, score, accélération, écrans de départ et de game over.
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
const LARGEUR_COULOIR = 2.2;        // distance entre deux couloirs
const VITESSE_DEPART = 14;          // unités par seconde au début d'une partie
const VITESSE_MAX = 34;             // vitesse plafond
const ACCELERATION = 0.3;           // gain de vitesse par seconde
const LONGUEUR_SEGMENT = 10;        // longueur d'un morceau de piste
const NB_SEGMENTS = 14;             // morceaux recyclés en boucle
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

// Boîte de collision du héros (volontairement un peu plus petite que le dessin)
const HEROS_DEMI_LARGEUR = 0.35;
const HEROS_HAUTEUR = 2.4;
const HEROS_DEMI_PROFONDEUR = 0.25;

const COULEURS = {
  ciel: 0x7fd8ff,
  brume: 0xbfeaff,
  piste: 0xffe9b8,
  pisteAlt: 0xffd98a,
  ligne: 0xffffff,
  bord: 0xff4f8b,
  herbe: 0x5fe08a,
  tronc: 0x9a5b3c,
  feuillage: 0x2fc27a,
  fleur: 0xffe14f,
  contour: 0x1b1b2f,
  piece: 0xffc83d,
  barriere: 0xff3b3b,
  barriereRaye: 0xffffff,
  poteau: 0x3d3d5c,
  bloc: 0x8a5cff,
  blocBande: 0xffe14f,
};

// ---------------------------------------------------------------------------
// Rendu, scène, caméra
// ---------------------------------------------------------------------------
const rendu = new THREE.WebGLRenderer({ antialias: true });
rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2));
rendu.setSize(window.innerWidth, window.innerHeight);
rendu.shadowMap.enabled = true;
rendu.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(rendu.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(COULEURS.ciel);
scene.fog = new THREE.Fog(COULEURS.brume, 45, 120);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 4.2, 7.5);
camera.lookAt(0, 1.2, -6);

// Lumières : une directionnelle franche (ombres nettes) + une ambiante douce
scene.add(new THREE.HemisphereLight(0xffffff, 0x88aaff, 1.1));
const soleil = new THREE.DirectionalLight(0xffffff, 2.2);
soleil.position.set(6, 12, 6);
soleil.castShadow = true;
soleil.shadow.mapSize.set(1024, 1024);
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
function toon(couleur) {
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
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), toon(couleur));
  m.castShadow = true;
  return contour ? avecContour(m, 0.05) : m;
}

// ---------------------------------------------------------------------------
// Piste : segments qui avancent vers la caméra et sont recyclés à l'arrière
// ---------------------------------------------------------------------------
const largeurPiste = LARGEUR_COULOIR * 3 + 0.6;
const segments = [];

function creerSegment(index) {
  const seg = new THREE.Group();

  // Sol de la piste (couleurs alternées pour bien voir le défilement)
  const sol = new THREE.Mesh(
    new THREE.BoxGeometry(largeurPiste, 0.4, LONGUEUR_SEGMENT),
    toon(index % 2 === 0 ? COULEURS.piste : COULEURS.pisteAlt),
  );
  sol.position.y = -0.2;
  sol.receiveShadow = true;
  seg.add(sol);

  // Lignes pointillées entre les couloirs
  for (const x of [-LARGEUR_COULOIR / 2, LARGEUR_COULOIR / 2]) {
    for (let k = 0; k < 2; k++) {
      const trait = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 2.5), toon(COULEURS.ligne));
      trait.position.set(x, 0.01, -LONGUEUR_SEGMENT / 4 + k * (LONGUEUR_SEGMENT / 2));
      trait.receiveShadow = true;
      seg.add(trait);
    }
  }

  // Bordures roses de chaque côté
  for (const cote of [-1, 1]) {
    const bordure = bloc(0.35, 0.5, LONGUEUR_SEGMENT, COULEURS.bord, false);
    bordure.position.set(cote * (largeurPiste / 2 + 0.17), 0.05, 0);
    seg.add(bordure);

    // Herbe
    const herbe = new THREE.Mesh(new THREE.BoxGeometry(30, 0.3, LONGUEUR_SEGMENT), toon(COULEURS.herbe));
    herbe.position.set(cote * (largeurPiste / 2 + 15.35), -0.3, 0);
    herbe.receiveShadow = true;
    seg.add(herbe);

    // Arbres « bonbons » (tronc cube + feuillage sphère), placés un peu au hasard
    if (Math.random() < 0.8) {
      const arbre = new THREE.Group();
      const tronc = bloc(0.4, 1.4, 0.4, COULEURS.tronc);
      tronc.position.y = 0.7;
      const feuillage = boule(1.1 + Math.random() * 0.4, COULEURS.feuillage);
      feuillage.position.y = 2.1;
      arbre.add(tronc, feuillage);
      arbre.position.set(cote * (largeurPiste / 2 + 2.5 + Math.random() * 5), 0, (Math.random() - 0.5) * LONGUEUR_SEGMENT);
      seg.add(arbre);
    }

    // Petites fleurs
    for (let f = 0; f < 3; f++) {
      const fleur = boule(0.18, f % 2 ? COULEURS.fleur : COULEURS.bord, false);
      fleur.position.set(cote * (largeurPiste / 2 + 1 + Math.random() * 8), 0.05, (Math.random() - 0.5) * LONGUEUR_SEGMENT);
      seg.add(fleur);
    }
  }

  return seg;
}

for (let i = 0; i < NB_SEGMENTS; i++) {
  const seg = creerSegment(i);
  // Le premier segment couvre la zone sous la caméra, les autres partent vers l'horizon
  seg.position.z = LONGUEUR_SEGMENT - i * LONGUEUR_SEGMENT;
  scene.add(seg);
  segments.push(seg);
}

function avancerPiste(dz) {
  const limite = camera.position.z + LONGUEUR_SEGMENT; // segment entièrement derrière la caméra
  for (const seg of segments) {
    seg.position.z += dz;
    if (seg.position.z - LONGUEUR_SEGMENT / 2 > limite) {
      // On le renvoie tout au bout de la piste
      seg.position.z -= NB_SEGMENTS * LONGUEUR_SEGMENT;
    }
  }
}

// ---------------------------------------------------------------------------
// Héros : personnage original fait de cubes et de sphères
// ---------------------------------------------------------------------------
function creerHeros() {
  const heros = new THREE.Group();
  const corps = new THREE.Group(); // tout ce qui s'incline / rebondit
  heros.add(corps);

  const peau = 0xffd7b5;
  const tenue = 0x3b6bff;
  const cheveux = 0xff7a1a;
  const echarpe = 0xff2d55;

  // Buste
  const buste = bloc(0.8, 0.85, 0.5, tenue);
  buste.position.y = 1.3;
  corps.add(buste);

  // Écharpe qui flotte
  const col = bloc(0.9, 0.18, 0.6, echarpe);
  col.position.y = 1.75;
  corps.add(col);
  const pan = bloc(0.22, 0.12, 0.7, echarpe);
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
  const jambeG = membre(0.3, 0.85, 0x1b1b2f, -0.2, 0.88);
  const jambeD = membre(0.3, 0.85, 0x1b1b2f, 0.2, 0.88);
  // Chaussures
  for (const jambe of [jambeG, jambeD]) {
    const chaussure = bloc(0.34, 0.2, 0.48, 0xffffff);
    chaussure.position.set(0, -0.85, -0.06);
    jambe.add(chaussure);
  }

  heros.userData = { corps, brasG, brasD, jambeG, jambeD, pan };
  return heros;
}

const heros = creerHeros();
scene.add(heros);

// Ombre ronde sous le héros (reste au sol pendant le saut)
const ombreSol = new THREE.Mesh(
  new THREE.CircleGeometry(0.6, 24),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }),
);
ombreSol.rotation.x = -Math.PI / 2;
ombreSol.position.y = 0.02;
scene.add(ombreSol);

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

function fabriquer(type) {
  if (type === 'piece') {
    const m = new THREE.Mesh(geoPiece, materiauPiece);
    m.castShadow = true;
    avecContour(m, 0.04);
    m.userData = { type, demiX: 0.45, demiZ: 0.45 };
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
  return g;
}

const reserve = { piece: [], barriere: [], bloc: [] };
const objets = []; // obstacles et pièces actuellement sur la piste

function placer(type, couloir, z, y = 0) {
  const obj = reserve[type].pop() || fabriquer(type);
  obj.position.set(couloir * LARGEUR_COULOIR, y, z);
  obj.visible = true;
  scene.add(obj);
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

const hasard = (a, b) => a + Math.random() * (b - a);
const auHasard = (liste) => liste[Math.floor(Math.random() * liste.length)];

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
    const couloir = auHasard([-1, 0, 1].filter((c) => contenu[c] !== 'bloc'));
    if (contenu[couloir] === 'barriere') {
      // Arc de pièces au-dessus de la barrière : on les attrape en sautant
      for (let k = -2; k <= 2; k++) {
        placer('piece', couloir, z + k * 1.8, 0.9 + 1.1 * Math.cos((k / 2) * (Math.PI / 2)));
      }
    } else {
      // Ligne de pièces juste avant la rangée
      for (let k = 1; k <= 4; k++) placer('piece', couloir, z + k * 2, 0.9);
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
    if (obj.userData.type === 'piece') obj.rotation.y += dt * 5;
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

    if (d.type === 'piece') {
      const y = obj.position.y;
      if (y > joueur.y - 0.4 && y < joueur.y + HEROS_HAUTEUR + 0.2) {
        retirer(i);
        partie.pieces++;
      }
    } else if (joueur.y < d.hauteur) {
      perdre();
      return;
    }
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
};

const partie = {
  etat: 'accueil', // 'accueil' | 'course' | 'fin'
  vitesse: VITESSE_DEPART,
  distance: 0,
  pieces: 0,
  secousse: 0,
};

function scoreActuel() {
  return Math.floor(partie.distance * POINTS_PAR_UNITE) + partie.pieces * POINTS_PAR_PIECE;
}

function lireMeilleurScore() {
  try {
    return Number(localStorage.getItem(CLE_MEILLEUR_SCORE)) || 0;
  } catch {
    return 0; // stockage indisponible (navigation privée stricte, etc.)
  }
}

function ecrireMeilleurScore(score) {
  try {
    localStorage.setItem(CLE_MEILLEUR_SCORE, String(score));
  } catch {
    /* tant pis : le record ne sera pas gardé */
  }
}

function afficherHud() {
  ui.score.textContent = scoreActuel();
  ui.pieces.textContent = partie.pieces;
}

function reinitialiser() {
  viderPiste();
  Object.assign(joueur, { couloir: 0, x: 0, y: 0, vy: 0, auSol: true });
  partie.vitesse = VITESSE_DEPART;
  partie.distance = 0;
  partie.pieces = 0;
  partie.secousse = 0;
  zDerniereRangee = Z_PREMIERE_RANGEE + ESPACEMENT_MIN;
  prochainEspacement = ESPACEMENT_MIN;
  genererSiBesoin();
  afficherHud();
}

function demarrer() {
  if (partie.etat === 'course') return;
  reinitialiser();
  partie.etat = 'course';
  ui.depart.hidden = true;
  ui.fin.hidden = true;
  ui.hud.hidden = false;
  horloge.getDelta(); // ne pas compter le temps passé sur l'écran
}

function perdre() {
  partie.etat = 'fin';
  partie.secousse = 0.4;
  const score = scoreActuel();
  const ancien = lireMeilleurScore();
  const record = score > ancien;
  if (record) ecrireMeilleurScore(score);
  ui.scoreFin.textContent = score;
  ui.meilleurFin.textContent = Math.max(score, ancien);
  ui.record.hidden = !record;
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
  tempsCourse: 0,
};

function changerCouloir(direction) {
  if (partie.etat !== 'course') return;
  joueur.couloir = THREE.MathUtils.clamp(joueur.couloir + direction, -1, 1);
}

function sauter() {
  if (partie.etat !== 'course') return;
  if (joueur.auSol) {
    joueur.vy = FORCE_SAUT;
    joueur.auSol = false;
  }
}

window.addEventListener('keydown', (e) => {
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
    case 'Enter':
    case 'NumpadEnter':
      if (partie.etat === 'fin') demarrer();
      e.preventDefault();
      break;
  }
});

ui.depart.addEventListener('pointerdown', () => demarrer());
ui.rejouer.addEventListener('click', () => {
  ui.rejouer.blur();
  if (partie.etat === 'fin') demarrer();
});

// ---------------------------------------------------------------------------
// Boucle de jeu
// ---------------------------------------------------------------------------
function mettreAJourJoueur(dt) {
  // Déplacement latéral fluide : on rapproche x de la cible de façon exponentielle
  const cibleX = joueur.couloir * LARGEUR_COULOIR;
  const ecart = cibleX - joueur.x;
  joueur.x += ecart * (1 - Math.exp(-VITESSE_LATERALE * dt));

  // Saut avec gravité
  if (!joueur.auSol) {
    joueur.vy -= GRAVITE * dt;
    joueur.y += joueur.vy * dt;
    if (joueur.y <= 0) {
      joueur.y = 0;
      joueur.vy = 0;
      joueur.auSol = true;
    }
  }

  // Animation
  const { corps, brasG, brasD, jambeG, jambeD, pan } = heros.userData;
  // Les foulées accélèrent avec la vitesse
  joueur.tempsCourse += dt * 13 * Math.sqrt(partie.vitesse / VITESSE_DEPART);
  const t = joueur.tempsCourse;

  if (partie.etat === 'accueil') {
    // Pose d'attente : respiration tranquille
    const souffle = Math.sin(t * 0.25);
    jambeG.rotation.x = jambeD.rotation.x = 0;
    brasG.rotation.x = brasD.rotation.x = 0.1 + souffle * 0.05;
    corps.position.y = souffle * 0.03;
  } else if (joueur.auSol) {
    const balance = Math.sin(t) * 0.9;
    jambeG.rotation.x = balance;
    jambeD.rotation.x = -balance;
    brasG.rotation.x = -balance;
    brasD.rotation.x = balance;
    corps.position.y = Math.abs(Math.cos(t)) * 0.12;
  } else {
    // Pose de saut : jambes repliées, bras en l'air
    jambeG.rotation.x = THREE.MathUtils.lerp(jambeG.rotation.x, -0.9, 0.2);
    jambeD.rotation.x = THREE.MathUtils.lerp(jambeD.rotation.x, 0.4, 0.2);
    brasG.rotation.x = THREE.MathUtils.lerp(brasG.rotation.x, -2.6, 0.2);
    brasD.rotation.x = THREE.MathUtils.lerp(brasD.rotation.x, -2.6, 0.2);
    corps.position.y = 0;
  }
  // Inclinaison dans les virages + légère penche en avant
  corps.rotation.z = THREE.MathUtils.clamp(-ecart * 0.25, -0.4, 0.4);
  corps.rotation.y = THREE.MathUtils.clamp(-ecart * 0.3, -0.5, 0.5);
  corps.rotation.x = partie.etat === 'accueil' ? 0 : -0.12;
  pan.rotation.y = Math.sin(t * 0.7) * 0.3;

  heros.position.set(joueur.x, joueur.y, 0);

  // Ombre au sol : rétrécit quand on monte
  ombreSol.position.x = joueur.x;
  const s = 1 / (1 + joueur.y * 0.35);
  ombreSol.scale.setScalar(s);
  ombreSol.material.opacity = 0.25 * s;
}

function mettreAJourCamera(dt) {
  // La caméra suit doucement le héros sur le côté et un peu en hauteur
  const k = 1 - Math.exp(-4 * dt);
  camera.position.x += (joueur.x * 0.6 - camera.position.x) * k;
  camera.position.y += (4.2 + joueur.y * 0.3 - camera.position.y) * k;
  camera.lookAt(joueur.x * 0.4, 1.2 + joueur.y * 0.2, -6);

  // Petite secousse au moment du choc
  if (partie.secousse > 0) {
    partie.secousse = Math.max(0, partie.secousse - dt);
    const a = partie.secousse * 0.5;
    camera.position.x += hasard(-a, a);
    camera.position.y += hasard(-a, a);
  }

  soleil.position.set(joueur.x + 6, 12, 6);
  soleil.target.position.set(joueur.x, 0, 0);
}

const horloge = new THREE.Clock();
function boucle() {
  const dt = Math.min(horloge.getDelta(), 1 / 20); // évite les grands sauts si l'onglet était en pause

  if (partie.etat === 'course') {
    partie.vitesse = Math.min(VITESSE_MAX, partie.vitesse + ACCELERATION * dt);
    const dz = partie.vitesse * dt;
    partie.distance += dz;
    avancerPiste(dz);
    avancerObjets(dz, dt);
    genererSiBesoin();
    mettreAJourJoueur(dt);
    verifierCollisions(dz);
    if (partie.etat === 'course') afficherHud();
  } else if (partie.etat === 'accueil') {
    mettreAJourJoueur(dt);
  } else {
    // Game over : le monde est figé, le héros bascule en arrière, les pièces tournent encore
    const { corps } = heros.userData;
    corps.rotation.x += (0.5 - corps.rotation.x) * (1 - Math.exp(-10 * dt));
    for (const obj of objets) if (obj.userData.type === 'piece') obj.rotation.y += dt * 5;
  }

  mettreAJourCamera(dt);
  rendu.render(scene, camera);
}
rendu.setAnimationLoop(boucle);

// ---------------------------------------------------------------------------
// Adaptation à la taille de la fenêtre
// ---------------------------------------------------------------------------
function redimensionner() {
  const l = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = l / h;
  // En mode portrait, on élargit le champ de vision pour garder les 3 couloirs visibles
  camera.fov = camera.aspect < 1 ? 60 + (1 - camera.aspect) * 30 : 60;
  camera.updateProjectionMatrix();
  rendu.setSize(l, h);
}
window.addEventListener('resize', redimensionner);
redimensionner();

window.__jeuDemarre = true;
// Accès pratique pour le débogage / les tests dans la console
window.__jeu = { joueur, partie, objets, changerCouloir, sauter, demarrer, scoreActuel };
