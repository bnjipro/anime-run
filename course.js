// Anime Run — mode « Course » : 2000 m contre 3 rivaux, avec des objets à ramasser.
//
// jeu.js prête la scène, le héros et la piste (voir « installer ») et appelle mettreAJour() à
// chaque image tant que partie.etat vaut 'rivaux'. Le mode infini n'utilise rien d'ici.
// Tout se repère par « d », la distance depuis le départ ; le joueur est affiché en z = 0,
// donc un élément placé en d apparaît en z = joueur.d - d.
//
// Course en ligne : multi.js fournit « reseau » (null contre l'ordinateur). Chaque joueur calcule
// son propre coureur ; les autres sont « distants » et suivent les messages reçus.
import * as THREE from 'three';
import { remplirTirelire } from './boutique.js';
import { PISTES } from './decor.js';
import { lire, ecrire } from './stockage.js';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
const LONGUEUR_COURSE = 2000;       // mètres
const ECART_BOITES = 170;           // mètres entre deux rangées de boîtes (plus petit = plus d'objets)

// vitesse : par rapport à la mienne ; erreur : chance de rater une rangée d'obstacles ;
// elastique : un rival loin devant ralentit, loin derrière il accélère (0.06 = 6 % au plus) ;
// attenteObjet : secondes avant de se servir d'un objet ; pieces : gain du 1er, 2e, 3e, 4e
const NIVEAUX = {
  facile: {
    nom: 'Facile', detail: 'Pour découvrir',
    vitesse: 0.98, erreur: 0.2, elastique: 0.05, attenteObjet: [4, 9], pieces: [30, 20, 12, 8],
  },
  normal: {
    nom: 'Normal', detail: 'Rivaux à ta hauteur',
    vitesse: 1.005, erreur: 0.12, elastique: 0.055, attenteObjet: [2, 6], pieces: [50, 30, 20, 10],
  },
  difficile: {
    nom: 'Difficile', detail: 'Ils ne font pas de cadeau',
    vitesse: 1.035, erreur: 0.06, elastique: 0.06, attenteObjet: [1, 4], pieces: [90, 50, 30, 15],
  },
};
const CLE_DIFFICULTE = 'animeRun.difficulte';
const CLE_OBJET_VU = 'animeRun.objetVu'; // le joueur sait se servir d'un objet
const CLE_PISTE = 'animeRun.piste';

// Chaque piste a son caractère : probabilités [barrière à sauter, bloc à contourner] par couloir
// (le décor, lui, est dans decor.js). La somme reste la même : la difficulté aussi.
const PARCOURS = {
  cerisiers: { obstacles: [0.35, 0.35], detail: 'Équilibrée' },
  ville: { obstacles: [0.2, 0.5], detail: 'Il faut slalomer' },
  plage: { obstacles: [0.5, 0.2], detail: 'Ça saute !' },
};

const VITESSE_COURSE = 22;          // mètres par seconde (2000 m ≈ 1 min 35)
const ECART_RANGEES = [0.8, 1.35];  // temps entre deux rangées d'obstacles, en secondes

const DUREE_TREBUCHE = 1.5;         // secondes
const VITESSE_TREBUCHE = 0.35;      // vitesse × 0,35 en trébuchant
const REPIT = 1;                    // secondes sans danger après avoir trébuché
const DUREE_TURBO = 2;
const VITESSE_TURBO = 1.6;
const DUREE_ENCRE = 4;
const VITESSE_ENCRE = 0.78;         // l'encre ralentit les rivaux (le joueur, lui, a l'écran taché)
const ERREUR_ENCRE = 0.15;          // et les rend plus maladroits
const VITESSE_BOMBE = 22;           // en plus de la vitesse de course
const DUREE_BOMBE = 2.5;
const PORTEE_TORNADE = 50;          // mètres, devant ou derrière
const REAPPARITION_BOITE = 1;       // secondes : le suivant peut aussi se servir

// Course en ligne
const NIVEAU_EN_LIGNE = 'normal';   // rivaux ordi et pièces gagnées
const GRILLE_EN_LIGNE = [[-1, 0], [0, 0], [1, 0], [0, -3]]; // couloir et avance, mélangés à chaque course
const PREMIER_ROBOT = 4;            // les joueurs portent les numéros 0 à 3, les rivaux ordi 4 à 6
const TEINTES_JOUEURS = ['#ff4f8b', '#3ee8ff', '#ff8a1f', '#b7f34d'];
const DOUCEUR_RESEAU = 6;           // rapidité avec laquelle un joueur distant rejoint sa vraie position
const PROLONGATION_MAX = 2;         // secondes pendant lesquelles on prolonge sa course sans nouvelles

const OBJETS = {
  petales: { icone: '🌸', nom: 'Bombe de pétales' },
  encre: { icone: '🦑', nom: "Nuage d'encre" },
  tornade: { icone: '🌪️', nom: 'Tornade' },
  turbo: { icone: '⚡', nom: 'Turbo' },
};
// Chances de chaque objet selon la place (1er → 4e) : les derniers ont les meilleurs
const CHANCES_OBJETS = [
  { petales: 55, tornade: 45, encre: 0, turbo: 0 },
  { petales: 45, tornade: 25, encre: 15, turbo: 15 },
  { petales: 25, tornade: 15, encre: 30, turbo: 30 },
  { petales: 10, tornade: 5, encre: 35, turbo: 50 },
];

// « depart » : couloir et avance sur la grille ; « talent » : vitesse en plus ou en moins, pour
// que les trois rivaux ne courent pas en paquet
const RIVAUX = [
  {
    nom: 'Nalou', teinte: '#2f8bff', depart: [-1, 2.5], talent: 0,
    couleurs: {
      cheveux: 0x2f8bff, haut: 0xffffff, bande: 0x2f8bff, short: 0x1c3f94, pois: 0x9fe0ff,
      echarpe: 0x18d0d8, tongs: 0xffffff, elastique: 0x1c3f94, verres: 0x9fe0ff,
    },
  },
  {
    nom: 'Tiloé', teinte: '#35c46a', depart: [1, 2.5], talent: -0.015,
    couleurs: {
      cheveux: 0x35c46a, haut: 0x8a4b2a, bande: 0xfff3c4, short: 0xfff3c4, pois: 0x35c46a,
      echarpe: 0xffe14f, tongs: 0x8a4b2a, elastique: 0xffe14f, verres: 0xfff3c4,
    },
  },
  {
    nom: 'Zirka', teinte: '#a14bff', depart: [0, 6], talent: 0.015,
    couleurs: {
      cheveux: 0xa14bff, haut: 0x2b2b3d, bande: 0xff6fd0, short: 0xff6fd0, pois: 0x2b2b3d,
      echarpe: 0xffffff, tongs: 0xa14bff, elastique: 0xff6fd0, verres: 0xe0b8ff,
    },
  },
];

const NOM_PLACE = ['1er', '2e', '3e', '4e'];
const COULOIRS = [-1, 0, 1];
const VISIBLE_DEVANT = 118;         // au-delà, tout est caché par la brume
const VISIBLE_DERRIERE = 8;

const hasard = (a, b, alea = Math.random) => a + alea() * (b - a);
const auHasard = (liste, alea = Math.random) => liste[Math.floor(alea() * liste.length)];
const auDoigt = matchMedia('(hover: none) and (pointer: coarse)'); // même règle que .tactile dans style.css
const borner = THREE.MathUtils.clamp;

// ---------------------------------------------------------------------------
// État
// ---------------------------------------------------------------------------
let o = null;                       // outils prêtés par jeu.js
let difficulte = Object.hasOwn(NIVEAUX, lire(CLE_DIFFICULTE)) ? lire(CLE_DIFFICULTE) : 'normal';
let niveau = NIVEAUX[difficulte];
let nomPiste = Object.hasOwn(PARCOURS, lire(CLE_PISTE)) ? lire(CLE_PISTE) : 'cerisiers';
let pistePreferee = nomPiste;       // une course en ligne peut en imposer une autre
let monde = null;                   // objets 3D, créés à la première course
let phase = 'arret';                // 'arret' | 'decompte' | 'course' | 'arrivee' | 'resultats'
let temps = 0;                      // secondes depuis le départ (négatif pendant le décompte)
let finDans = 0;                    // secondes avant l'écran d'arrivée
let coureurs = [];
let moi = null;
let elements = [];                  // obstacles et boîtes de toute la course, triés par distance
let bombes = [];
let ordreFinal = [];                // classement affiché sur le podium
let reseau = null;                  // course en ligne : liens fournis par multi.js

const ui = Object.fromEntries([
  'hudCourse', 'placeCourse', 'rail', 'infoCourse', 'boutonObjet', 'iconeObjet', 'decompte', 'encre',
  'ecranArrivee', 'titreArrivee', 'classementCourse', 'piecesCourse', 'revanche', 'accueilCourse', 'boutonCourse',
  'ecranPreparation', 'choixDifficulte', 'choixPiste', 'lancerCourse', 'fermerPreparation', 'autreCourse',
].map((id) => [id, document.getElementById(id)]));

function creerCoureur(nom, teinte, modele, p, d, rival) {
  return {
    nom, teinte, modele, p, d, rival,
    v: 0,
    objet: null,
    trebuche: 0, repit: 0, turbo: 0, encre: 0, tornade: 0, // secondes restantes
    arrivee: null,                  // temps à l'arrivée
    // Pilotage des rivaux
    reflexion: 0, rangeeVue: -1, distrait: false, attenteObjet: 0,
    // Course en ligne : numéro commun à tous, vrai joueur ou non, dernier message reçu
    id: 0, humain: false, distant: false, parti: false, recu: null, sauts: 0, brise: -1,
  };
}

// ---------------------------------------------------------------------------
// Objets 3D
// ---------------------------------------------------------------------------
function textureTexte(texte, couleur, fond, l = 256, h = 96) {
  const canevas = document.createElement('canvas');
  canevas.width = l;
  canevas.height = h;
  const c = canevas.getContext('2d');
  if (fond) {
    c.fillStyle = fond;
    c.fillRect(0, 0, l, h);
  }
  c.font = `${h * 0.72}px Bangers, "Trebuchet MS", sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = h * 0.16;
  c.strokeStyle = '#1b1b2f';
  c.strokeText(texte, l / 2, h * 0.54);
  c.fillStyle = couleur;
  c.fillText(texte, l / 2, h * 0.54);
  const texture = new THREE.CanvasTexture(canevas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function damier(colonnes, lignes) {
  const canevas = document.createElement('canvas');
  canevas.width = colonnes;
  canevas.height = lignes;
  const c = canevas.getContext('2d');
  for (let i = 0; i < colonnes * lignes; i++) {
    const x = i % colonnes;
    const y = Math.floor(i / colonnes);
    c.fillStyle = (x + y) % 2 ? '#1b1b2f' : '#ffffff';
    c.fillRect(x, y, 1, 1);
  }
  const texture = new THREE.CanvasTexture(canevas);
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function creerLigne(d) {
  const ligne = new THREE.Mesh(
    new THREE.PlaneGeometry(o.largeurPiste, 2),
    new THREE.MeshBasicMaterial({ map: damier(14, 4) }),
  );
  ligne.rotation.x = -Math.PI / 2;
  ligne.position.set(0, 0.03, -d);
  return ligne;
}

function creerArche(d) {
  const arche = new THREE.Group();
  const x = o.largeurPiste / 2 + 0.5;
  for (const cote of [-1, 1]) {
    const poteau = o.bloc(0.5, 6.4, 0.5, 0xff4f8b);
    poteau.position.set(cote * x, 3.2, 0);
    arche.add(poteau);
  }
  const panneau = o.bloc(x * 2 + 0.5, 1.5, 0.4, 0xffffff);
  panneau.position.y = 6.2;
  const texte = new THREE.Mesh(
    new THREE.PlaneGeometry(x * 2 + 0.3, 1.4),
    new THREE.MeshBasicMaterial({ map: textureTexte('ARRIVÉE', '#ffe14f', '#ff4f8b', 768, 144) }),
  );
  texte.position.set(0, 6.2, 0.22);
  arche.add(panneau, texte);
  arche.position.z = -d;
  return arche;
}

function fabriquerElement(type) {
  if (type !== 'boite') return o.fabriquer(type); // mêmes obstacles que le mode infini
  const boite = new THREE.Group();
  const cube = new THREE.Mesh(monde.geoBoite, monde.matBoite);
  boite.add(o.avecContour(cube, 0.06));
  return boite;
}

// Effets accrochés à chaque coureur : ombre, tornade, nuage d'encre
function creerEffets() {
  const groupe = new THREE.Group();
  const tornade = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const anneau = new THREE.Mesh(monde.geoAnneau, monde.matTornade);
    anneau.scale.setScalar(0.55 + i * 0.22);
    anneau.position.set(Math.sin(i * 1.7) * 0.15, 0.25 + i * 0.6, 0);
    anneau.rotation.x = Math.PI / 2 + Math.sin(i * 2.1) * 0.2;
    tornade.add(anneau);
  }
  const encre = new THREE.Group();
  for (const [x, y, z, r] of [[0, 2.5, 0.1, 0.55], [-0.5, 2.3, 0, 0.36], [0.5, 2.35, 0.1, 0.4], [0.1, 2.9, 0, 0.36]]) {
    const b = o.boule(r, 0x2a2140, false);
    b.castShadow = false;
    b.position.set(x, y, z);
    encre.add(b);
  }
  const etoiles = new THREE.Group();
  etoiles.position.y = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const etoile = new THREE.Mesh(monde.geoEtoile, i % 2 ? monde.matEtoile : monde.matEtoile2);
    etoile.position.set(Math.cos(a) * 0.75, Math.sin(a * 2) * 0.08, Math.sin(a) * 0.75);
    etoiles.add(etoile);
  }
  groupe.add(tornade, encre, etoiles);
  groupe.userData = { tornade, encre, etoiles };
  o.scene.add(groupe);
  return groupe;
}

// Un adversaire : son modèle, son nom au-dessus de la tête, son ombre et ses effets
function creerCorps(look, texture) {
  const modele = o.creerHeros(look);
  modele.traverse((m) => { m.castShadow = false; }); // une ombre ronde suffit, et c'est plus léger
  const etiquette = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, fog: false, depthWrite: false }),
  );
  modele.add(etiquette);
  const ombre = new THREE.Mesh(o.ombreSol.geometry, o.ombreSol.material.clone());
  ombre.rotation.x = -Math.PI / 2;
  o.scene.add(modele, ombre);
  return { modele, etiquette, ombre, effets: creerEffets(), largeurNom: 1 };
}

// Les modèles des vrais joueurs resservent d'une course à l'autre : on change leur tenue et leur nom
const LARGEUR_PSEUDO = 2;           // par rapport à un prénom de rival : 12 lettres doivent tenir
function habillerInvite(i, { nom, look, teinte }) {
  const texture = textureTexte(nom, teinte, null, 256 * LARGEUR_PSEUDO);
  const invite = monde.invites[i];
  if (!invite) {
    monde.invites[i] = creerCorps(look, texture);
    monde.invites[i].largeurNom = LARGEUR_PSEUDO;
    return monde.invites[i];
  }
  if (invite.modele.userData.look !== look) {
    o.habiller(invite.modele, look);
    invite.modele.traverse((m) => { m.castShadow = false; });
  }
  invite.etiquette.material.map.dispose();
  invite.etiquette.material.map = texture;
  return invite;
}

function cacherCorps({ modele, ombre, effets }) {
  modele.visible = ombre.visible = false;
  for (const effet of Object.values(effets.userData)) effet.visible = false;
}

// Créé à la première course seulement : le mode infini n'est pas alourdi
function creerMonde() {
  const texturePoint = textureTexte('?', '#ffffff', '#ff8a1f', 128, 128);
  monde = {
    piste: new THREE.Group(),       // tout ce qui est posé au sol : il suffit de faire avancer le groupe
    reserve: { barriere: [], bloc: [], boite: [], bombe: [] },
    geoBoite: new THREE.BoxGeometry(1, 1, 1),
    matBoite: new THREE.MeshBasicMaterial({ map: texturePoint }),
    geoEtoile: new THREE.OctahedronGeometry(0.17, 0),
    matEtoile: new THREE.MeshBasicMaterial({ color: 0xffe14f }),
    matEtoile2: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    geoAnneau: new THREE.TorusGeometry(1, 0.09, 8, 28),
    matTornade: new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.8, depthWrite: false }),
  };
  monde.piste.add(creerLigne(0), creerLigne(LONGUEUR_COURSE), creerArche(LONGUEUR_COURSE));
  o.scene.add(monde.piste);

  monde.rivaux = RIVAUX.map((r) => creerCorps(r, textureTexte(r.nom, r.teinte)));
  monde.invites = [];             // vrais joueurs, créés à la première course en ligne
  monde.mesEffets = creerEffets();
  monde.podium = creerPodium();
  o.scene.add(monde.podium);
}

// ---------------------------------------------------------------------------
// Podium 3D : les trois premiers sur les marches, le quatrième à côté
// ---------------------------------------------------------------------------
export const Z_PODIUM = -4;
const MARCHES = [ // du 1er au 4e : place, hauteur, pose et couleur
  { x: 0, h: 1.3, pose: 'victoire', couleur: 0xffc83d },
  { x: -1.75, h: 0.85, pose: 'salut', couleur: 0xd5dbea },
  { x: 1.75, h: 0.5, pose: 'bravo', couleur: 0xf0a267 },
  { x: 3.35, h: 0, pose: 'decu', couleur: null },
];

function creerPodium() {
  const podium = new THREE.Group();
  MARCHES.forEach(({ x, h, couleur }, i) => {
    if (couleur === null) return;
    const marche = o.bloc(1.7, h, 1.7, couleur);
    marche.position.set(x, h / 2, 0);
    const numero = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, Math.min(0.8, h * 0.85)),
      new THREE.MeshBasicMaterial({ map: textureTexte(String(i + 1), '#ffffff', null, 128, 108), transparent: true }),
    );
    numero.position.set(x, h / 2, 0.87);
    podium.add(marche, numero);
  });
  podium.position.z = Z_PODIUM;
  podium.visible = false;
  return podium;
}

export const auPodium = () => phase === 'resultats';

function installerPodium(ordre) {
  monde.podium.visible = true;
  monde.piste.visible = false;
  ordre.forEach((c, rang) => {
    const { x, h } = MARCHES[rang];
    Object.assign(c.p, { tempsCourse: rang * 2, trebuche: 0, glisse: 0, ecart: 0, auSol: true });
    c.modele.position.set(x, h, Z_PODIUM);
    c.modele.rotation.y = Math.PI + (rang === 3 ? 0.35 : -x * 0.06);
    c.modele.visible = true;
    for (const effet of Object.values(c.trois.effets.userData)) effet.visible = false;
    const ombre = c.rival ? c.trois.ombre : o.ombreSol;
    ombre.visible = true;
    ombre.position.set(x, h + 0.02, Z_PODIUM);
    ombre.scale.setScalar(1);
    if (c.rival) {
      c.trois.etiquette.scale.set(1.5 * c.trois.largeurNom, 0.56, 1);
      c.trois.etiquette.position.y = rang === 0 ? 3.95 : 3.2; // le premier saute
    }
  });
}

let minuteurConfettis = 0;
function animerPodium(dt) {
  const ordre = ordreFinal;
  ordre.forEach((c, rang) => o.animerCoureur(c.modele, c.p, dt, 0, MARCHES[rang].pose));
  minuteurConfettis -= dt;
  if (minuteurConfettis <= 0 && ordre[3] !== moi) {
    minuteurConfettis = 0.06;
    o.emettre(o.geoEtincelle, auHasard([0xff4f8b, 0xffe14f, 0x3ee8ff, 0x35c46a, 0xffffff]), hasard(-4.5, 4.5), hasard(5, 6.5), Z_PODIUM + hasard(-1.5, 1.5),
      hasard(-1, 1), hasard(-1, 0), 0, hasard(1.4, 2.2), hasard(0.8, 1.4), -0.2, 2, false);
  }
}

function rangerPodium() {
  monde.podium.visible = false;
  monde.piste.visible = true;
  o.ombreSol.position.y = 0.02;
  o.ombreSol.position.z = 0;
  for (const { modele } of [...monde.rivaux, ...monde.invites]) modele.rotation.y = 0;
}

const zDe = (d) => moi.d - d;

function afficherElements() {
  monde.piste.position.z = moi.d;
  for (const e of elements) {
    const visible = !e.brise && e.d < moi.d + VISIBLE_DEVANT && e.d > moi.d - VISIBLE_DERRIERE;
    if (visible && !e.mesh) {
      e.mesh = monde.reserve[e.type].pop() ?? fabriquerElement(e.type);
      e.mesh.position.set(e.couloir * o.LARGEUR_COULOIR, e.type === 'boite' ? 1.1 : 0, -e.d);
      monde.piste.add(e.mesh);
    } else if (!visible && e.mesh) {
      rangerElement(e);
    }
    if (e.mesh && e.type === 'boite') {
      e.mesh.visible = temps >= e.absenteJusqua;
      e.mesh.rotation.y = temps * 2 + e.couloir;
      e.mesh.position.y = 1.1 + Math.sin(temps * 3 + e.couloir) * 0.12;
    }
  }
}

function rangerElement(e) {
  monde.piste.remove(e.mesh);
  monde.reserve[e.type].push(e.mesh);
  e.mesh = null;
}

function afficherRival(c) {
  const { modele, etiquette, ombre, largeurNom } = c.trois;
  const z = zDe(c.d);
  // Entre le joueur et la caméra, un rival cacherait le héros et la piste
  const visible = z < 2.5 && z > -VISIBLE_DEVANT;
  modele.visible = ombre.visible = visible;
  if (!visible) return;
  modele.position.set(c.p.x, c.p.y, z);
  ombre.position.set(c.p.x, 0.02, z);
  o.ajusterOmbre(ombre, c.p.y);
  // Le prénom reste lisible de loin
  const taille = borner((o.camera.position.z - z) / 13, 0.8, 3.6);
  etiquette.scale.set(1.9 * taille * largeurNom, 0.71 * taille, 1);
  etiquette.position.y = 3 + 0.36 * taille;
}

function afficherEffets(c, dt) {
  const { corps } = c.modele.userData;
  if (c.tornade > 0) corps.rotation.y = c.tornade * 16;

  const { effets } = c.trois;
  const z = zDe(c.d);
  effets.position.set(c.p.x, c.p.y, z);
  effets.userData.tornade.visible = c.tornade > 0;
  effets.userData.tornade.rotation.y += dt * 14;
  // Étoiles qui tournent autour de la tête quand il trébuche
  effets.userData.etoiles.visible = c.trebuche > 0.2 && c.modele.visible;
  effets.userData.etoiles.rotation.y += dt * 7;
  effets.userData.encre.visible = c.rival && c.encre > 0 && c.modele.visible;

  if (c.turbo > 0 && z < 5 && z > -80 && Math.random() < dt * 60) {
    o.emettre(o.geoEtincelle, Math.random() < 0.5 ? 0xffe14f : 0x3ee8ff, c.p.x + hasard(-0.5, 0.5), c.p.y + hasard(0.2, 2), z + 0.4,
      0, hasard(0, 1), hasard(2, 5), 0.4, 1.6, -0.7, 0, true);
  }
}

function eclat(couleurs, x, y, z, nombre = 16, force = 5) {
  for (let i = 0; i < nombre; i++) {
    const a = (i / nombre) * Math.PI * 2;
    o.emettre(i % 2 ? o.geoPoussiere : o.geoEtincelle, couleurs[i % couleurs.length], x, y, z,
      Math.cos(a) * hasard(0.5, 1) * force, Math.sin(a) * hasard(0.5, 1) * force + 1, hasard(-2, 2),
      hasard(0.5, 0.9), hasard(0.8, 1.5), -0.5, 6, true);
  }
}

// ---------------------------------------------------------------------------
// Parcours : une rangée laisse toujours un couloir libre, les boîtes sont sans obstacle autour
// ---------------------------------------------------------------------------
// Hasard reproductible (mulberry32) : la même graine donne la même piste chez tous les joueurs
function aleaDepuis(graine) {
  let etat = graine >>> 0;
  return () => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = Math.imul(etat ^ (etat >>> 15), etat | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function creerParcours(alea = Math.random) {
  elements = [];
  const [barriere, bloc] = PARCOURS[nomPiste].obstacles;
  let rangee = 0;
  const ajouter = (type, couloir, d) => elements.push({ type, couloir, d, rangee, brise: false, absenteJusqua: -9, mesh: null });

  const boites = [];
  for (let d = 90; d < LONGUEUR_COURSE - 60; d += ECART_BOITES) boites.push(d);
  for (const d of boites) {
    for (const c of COULOIRS) ajouter('boite', c, d);
  }

  for (let d = 50; d < LONGUEUR_COURSE - 25; d += VITESSE_COURSE * hasard(...ECART_RANGEES, alea)) {
    const boite = boites.find((b) => Math.abs(b - d) < 10);
    if (boite !== undefined) d = boite + 10;
    rangee++;
    const libre = auHasard(COULOIRS, alea);
    const autres = COULOIRS.filter((c) => c !== libre);
    let pose = false;
    for (const c of autres) {
      const r = alea();
      if (r > barriere + bloc) continue;
      ajouter(r < barriere ? 'barriere' : 'bloc', c, d);
      pose = true;
    }
    if (!pose) ajouter('barriere', auHasard(autres, alea), d);
  }
  elements.sort((a, b) => a.d - b.d);
}

const DEMI_PROFONDEUR = { barriere: 0.15, bloc: 0.5, boite: 0.6 };
const HAUTEUR = { barriere: 0.75, bloc: 2.8 };

// Teste toute la distance parcourue pendant l'image, pour ne rien traverser à grande vitesse
function verifierContacts(c, avant) {
  const demiX = o.LARGEUR_COULOIR * 0.41 + o.HEROS_DEMI_LARGEUR;
  for (const e of elements) {
    const marge = DEMI_PROFONDEUR[e.type] + o.HEROS_DEMI_PROFONDEUR;
    if (e.d + marge < avant) continue;
    if (e.d - marge > c.d) break; // triés : les suivants sont encore plus loin
    if (e.brise || Math.abs(e.couloir * o.LARGEUR_COULOIR - c.p.x) > demiX) continue;
    if (e.type === 'boite') {
      if (!c.objet && temps >= e.absenteJusqua) prendreBoite(c, e);
    } else if (c.p.y < HAUTEUR[e.type]) {
      briser(e);
      c.brise = elements.indexOf(e); // les autres joueurs le verront cassé aussi
      trebucher(c);
    }
  }
}

function briser(e) {
  e.brise = true;
  if (!e.mesh) return;
  // briserObstacle attend une position dans la scène, pas dans le groupe de la piste
  const position = e.mesh.position.clone();
  position.z = zDe(e.d);
  o.briserObstacle({ position, userData: e.mesh.userData });
  rangerElement(e);
}

function trebucher(c) {
  if (c.trebuche > 0 || c.repit > 0 || c.arrivee !== null) return false;
  c.trebuche = DUREE_TREBUCHE;
  c.turbo = 0;
  if (c === moi) {
    o.sons.trebuche();
    o.partie.secousse = 0.4;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Objets
// ---------------------------------------------------------------------------
// Ordre de la course : d'abord ceux qui sont arrivés, puis les autres par distance
function classement() {
  return [...coureurs].sort((a, b) => (a.arrivee ?? Infinity) - (b.arrivee ?? Infinity)
    || (reseau && a.arrivee !== null ? a.id - b.id : b.d - a.d)); // même temps en ligne : même ordre chez tous
}
// (Infinity - Infinity vaut NaN, donc « faux » : on passe bien à la distance)

function tirerObjet(place) {
  const chances = Object.entries(CHANCES_OBJETS[place]);
  let r = Math.random() * chances.reduce((somme, [, poids]) => somme + poids, 0);
  for (const [nom, poids] of chances) {
    r -= poids;
    if (r < 0) return nom;
  }
  return chances[0][0];
}

function prendreBoite(c, boite) {
  boite.absenteJusqua = temps + REAPPARITION_BOITE;
  c.objet = tirerObjet(classement().indexOf(c));
  c.attenteObjet = hasard(...niveau.attenteObjet);
  if (boite.mesh) eclat([0xff8a1f, 0xffffff, 0xffe14f], c.p.x, 1.2, zDe(boite.d), 12, 4);
  if (c === moi) {
    o.sons.bonus();
    const nom = `${OBJETS[c.objet].icone} ${OBJETS[c.objet].nom}`;
    if (lire(CLE_OBJET_VU)) informer(nom);
    else informer(`${nom} : ${auDoigt.matches ? 'touche le bouton' : 'appuie sur Q'} !`, false, 5);
  }
}

const enCourse = (c) => c.arrivee === null;
const rivauxDevant = (c) => coureurs.filter((a) => a !== c && enCourse(a) && a.d > c.d);
function plusProche(c) {
  return coureurs
    .filter((a) => a !== c && enCourse(a) && a.tornade === 0 && Math.abs(a.d - c.d) < PORTEE_TORNADE)
    .sort((a, b) => Math.abs(a.d - c.d) - Math.abs(b.d - c.d))[0];
}

// Sans cible, l'objet n'est pas gaspillé : on le garde. Renvoie true si l'objet a servi.
function utiliserObjet(c) {
  if (!c.objet || !enCourse(c)) return false;
  const { objet } = c;
  if (objet === 'turbo') {
    c.turbo = DUREE_TURBO;
    c.trebuche = 0;
    if (c === moi) o.sons.dash();
  } else if (objet === 'petales') {
    if (!rivauxDevant(c).length) return false;
    lancerBombe(c);
    prevenir(c, 'petales', { couloir: c.p.couloir, d: c.d, v: c.v });
  } else if (objet === 'encre') {
    const cibles = rivauxDevant(c);
    if (!cibles.length) return false;
    for (const cible of cibles) if (!cible.distant) encrer(cible, c);
    prevenir(c, 'encre', { cibles: cibles.map((a) => a.id) });
    if (c === moi || cibles.includes(moi)) o.sons.encre();
  } else {
    const cible = plusProche(c);
    if (!cible) return false;
    if (!cible.distant) pousser(cible);
    prevenir(c, 'tornade', { cibles: [cible.id] });
    if (c === moi || cible === moi) o.sons.tornade();
    if (cible === moi) informer(`🌪️ Tornade de ${c.nom} !`, true);
    else if (c === moi) informer(`🌪️ ${cible.nom} s'envole !`);
  }
  c.objet = null;
  if (c === moi) {
    o.progresser('objet');
    ecrire(CLE_OBJET_VU, '1');
  }
  return true;
}

function encrer(cible, lanceur) {
  cible.encre = DUREE_ENCRE;
  if (cible !== moi) return;
  tacherEcran();
  informer(`🦑 ${lanceur.nom} t'a couvert d'encre !`, true);
}

function utiliserMonObjet() {
  if (phase !== 'course' || !moi.objet || o.enPause()) return;
  const { objet } = moi;
  if (!utiliserObjet(moi)) informer(objet === 'tornade' ? 'Personne à proximité !' : 'Personne devant toi !');
}

// Vers un couloir voisin, de préférence sans obstacle juste à côté
function pousser(c) {
  const voisins = COULOIRS.filter((l) => Math.abs(l - c.p.couloir) === 1);
  const surs = voisins.filter((l) => !obstacleDevant(c, l, 9));
  c.p.couloir = auHasard(surs.length ? surs : voisins);
  c.tornade = 0.8;
  c.reflexion = 0.8; // un rival met un moment à reprendre ses esprits
}

function lancerBombe(c, { couloir = c.p.couloir, d = c.d, v = c.v, retard = 0 } = {}) {
  const mesh = monde.reserve.bombe.pop() ?? fabriquerBombe();
  o.scene.add(mesh);
  // retard : en ligne, temps déjà écoulé depuis le lancer chez l'autre joueur
  bombes.push({ lanceur: c, d: d + 1, x: couloir * o.LARGEUR_COULOIR, v: Math.max(v, VITESSE_COURSE) + VITESSE_BOMBE, vie: DUREE_BOMBE, retard, mesh });
  if (c === moi) o.sons.petales();
}

function fabriquerBombe() {
  const bombe = new THREE.Group();
  bombe.add(o.boule(0.28, 0xffe14f));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const petale = o.boule(0.26, i % 2 ? 0xff8fbf : 0xffb3d1);
    petale.scale.z = 0.5;
    petale.position.set(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0);
    bombe.add(petale);
  }
  return bombe;
}

function avancerBombes(dt) {
  for (let i = bombes.length - 1; i >= 0; i--) {
    const b = bombes[i];
    const avant = b.d;
    b.d += b.v * (dt + b.retard);
    b.vie -= dt + b.retard;
    b.retard = 0;
    const z = zDe(b.d);
    b.mesh.position.set(b.x, 1.2, z);
    b.mesh.rotation.z += dt * 12;
    b.mesh.visible = z > -VISIBLE_DEVANT && z < 6;
    const touche = coureurs.find((c) => c !== b.lanceur && enCourse(c)
      && Math.abs(c.p.x - b.x) < 1.1 && c.d > avant - 0.8 && c.d < b.d + 0.8);
    if (touche) {
      // Un joueur distant décide lui-même s'il est touché, et le dit au lanceur (« touche »)
      const tombe = !touche.distant && trebucher(touche);
      if (tombe && b.lanceur.distant) prevenir(touche, 'touche', { cibles: [b.lanceur.id] });
      if (z > -VISIBLE_DEVANT) eclat([0xffb3d1, 0xff8fbf, 0xffffff], touche.p.x, 1.4, zDe(touche.d), 24, 7);
      if (b.lanceur === moi) {
        o.sons.bouclierCasse();
        if (tombe) informer(`🌸 ${touche.nom} trébuche !`);
      } else if (touche === moi && tombe) informer(`🌸 Touché par ${b.lanceur.nom} !`, true);
    } else if (b.lanceur !== moi && enCourse(moi) && Math.abs(moi.p.x - b.x) < 1.1 && moi.d > b.d && moi.d - b.d < 45) {
      informer('🌸 Bombe derrière toi !', true, 0.3); // laisse le temps de changer de couloir
    }
    if (touche || b.vie <= 0) retirerBombe(i);
  }
}

function retirerBombe(i) {
  const [b] = bombes.splice(i, 1);
  o.scene.remove(b.mesh);
  monde.reserve.bombe.push(b.mesh);
}

// ---------------------------------------------------------------------------
// Pilotage des rivaux
// ---------------------------------------------------------------------------
function obstacleDevant(c, couloir, portee) {
  return elements.find((e) => e.type !== 'boite' && !e.brise && (couloir === null || e.couloir === couloir)
    && e.d > c.d - 0.8 && e.d < c.d + portee);
}

function piloter(c, dt) {
  const portee = Math.max(12, c.v * 1.4);
  // À chaque nouvelle rangée, le rival peut être distrait : il ne fera rien pour l'éviter
  const prochain = obstacleDevant(c, null, portee);
  if (prochain && prochain.rangee !== c.rangeeVue) {
    c.rangeeVue = prochain.rangee;
    c.distrait = Math.random() < niveau.erreur + (c.encre > 0 ? ERREUR_ENCRE : 0);
  }

  c.reflexion -= dt;
  if (!c.distrait && c.reflexion <= 0) {
    c.reflexion = hasard(0.12, 0.28);
    choisirCouloir(c, portee);
  }

  const devant = obstacleDevant(c, c.p.couloir, portee);
  if (!c.distrait && c.p.auSol && c.trebuche === 0 && devant?.type === 'barriere' && devant.d - c.d < c.v * 0.33) {
    c.p.vy = o.FORCE_SAUT;
    c.p.auSol = false;
    c.sauts++;
  }

  if (c.objet) {
    c.attenteObjet -= dt;
    if (c.attenteObjet <= 0 && bonMoment(c)) utiliserObjet(c);
  }
}

function choisirCouloir(c, portee) {
  const note = (couloir) => {
    const obstacle = obstacleDevant(c, couloir, portee);
    let n = obstacle ? obstacle.d - c.d : portee;
    if (obstacle?.type === 'barriere') n += 5; // ça se saute
    n -= Math.abs(couloir - c.p.couloir) * 3;
    // Éviter de courir dans un autre coureur, ou de se coller entre le joueur et la caméra
    if (coureurs.some((a) => a !== c && a.p.couloir === couloir && Math.abs(a.d - c.d) < (a === moi ? 7 : 4))) n -= 9;
    if (!c.objet && elements.some((e) => e.type === 'boite' && e.couloir === couloir && temps >= e.absenteJusqua
      && e.d > c.d + 3 && e.d < c.d + portee)) n += 4;
    return n + hasard(0, 2);
  };
  const meilleur = COULOIRS.map((l) => ({ l, n: note(l) })).sort((a, b) => b.n - a.n)[0].l;
  if (meilleur === c.p.couloir) return;
  const suivant = c.p.couloir + Math.sign(meilleur - c.p.couloir);
  if (!obstacleDevant(c, suivant, Math.max(2, c.v * 0.22))) c.p.couloir = suivant; // sinon, attendre que ça passe
}

function bonMoment(c) {
  if (c.trebuche > 0) return false;
  if (c.objet === 'petales') {
    return rivauxDevant(c).some((a) => a.p.couloir === c.p.couloir && a.d - c.d > 4 && a.d - c.d < 38 && a.repit === 0);
  }
  if (c.objet === 'tornade') return Math.abs((plusProche(c)?.d ?? Infinity) - c.d) < 25;
  return true;
}

// ---------------------------------------------------------------------------
// Déroulement
// ---------------------------------------------------------------------------
// Les rivaux s'adaptent au joueur ; en ligne, à la moyenne des vrais joueurs
function distanceRepere() {
  if (!reseau) return moi.d;
  const humains = coureurs.filter((c) => c.humain);
  return humains.reduce((somme, c) => somme + c.d, 0) / humains.length;
}

function vitesseVisee(c) {
  if (c.arrivee !== null) {
    // Après la ligne, chacun s'arrête à un endroit différent : le premier va le plus loin
    const rang = classement().indexOf(c);
    return Math.max(0, (LONGUEUR_COURSE + 19 - rang * 4 - c.d) * 2.5);
  }
  let v = VITESSE_COURSE;
  if (c.rival) {
    v *= (niveau.vitesse + c.talent) * (1 + niveau.elastique * borner((distanceRepere() - c.d) / 60, -1, 1));
    if (c.encre > 0) v *= VITESSE_ENCRE;
  }
  if (c.turbo > 0) v *= VITESSE_TURBO;
  if (c.trebuche > 0) v *= VITESSE_TREBUCHE;
  return v;
}

const baisser = (valeur, dt) => Math.max(0, valeur - dt);

function avancerCoureur(c, dt) {
  if (c.distant) {
    avancerDistant(c, dt);
    return;
  }
  if (c.trebuche > 0) {
    c.trebuche = baisser(c.trebuche, dt);
    if (c.trebuche === 0) c.repit = REPIT;
  } else c.repit = baisser(c.repit, dt);
  for (const cle of ['turbo', 'encre', 'tornade']) c[cle] = baisser(c[cle], dt);

  if (c.rival && enCourse(c)) piloter(c, dt);

  const avant = c.d;
  const visee = vitesseVisee(c);
  c.v = c.arrivee !== null ? Math.min(c.v, visee) : c.v + (visee - c.v) * (1 - Math.exp(-5 * dt));
  c.d += c.v * dt;

  const pose = c.v < 0.8 ? 'attente' : 'course';
  c.p.trebuche = c.trebuche / DUREE_TREBUCHE;
  if (c.rival) {
    o.deplacerCoureur(c.p, dt);
    o.animerCoureur(c.modele, c.p, dt, c.v, pose, c.turbo > 0 ? 1 : 0);
  } else o.mettreAJourJoueur(dt, c.v, pose);

  if (enCourse(c)) {
    verifierContacts(c, avant);
    if (c.d >= LONGUEUR_COURSE) {
      // Instant exact du passage, pour départager deux arrivées dans la même image
      c.arrivee = temps - (c.d - LONGUEUR_COURSE) / c.v;
      if (reseau) c.arrivee = arrondir(c.arrivee); // exactement le temps envoyé aux autres
      c.trebuche = c.turbo = c.encre = 0;
      c.objet = null;
    }
  }
}

// Appelé par jeu.js à chaque image. Renvoie la vitesse du joueur, qui fait défiler le décor.
export function mettreAJour(dt) {
  if (reseau) {
    temps = reseau.temps();         // horloge commune à tous les joueurs
    reseau.chaqueImage();
    choisirPilote();
  } else temps += dt;
  if (phase === 'decompte') {
    afficherDecompte();
    if (temps >= 0) phase = 'course';
  }

  if (phase === 'decompte') {
    for (const c of coureurs) {
      if (c.rival) o.animerCoureur(c.modele, c.p, dt, 0, 'attente');
    }
    o.mettreAJourJoueur(dt, 0, 'attente');
  } else if (phase === 'resultats') {
    animerPodium(dt);
  } else {
    for (const c of coureurs) avancerCoureur(c, dt);
    avancerBombes(dt);
    if (temps > 0.8) ui.decompte.hidden = true;
  }

  if (phase === 'course' && moi.arrivee !== null) franchirLigne();
  else if (phase === 'arrivee') {
    finDans -= dt;
    if (finDans <= 0 && (!reseau || coureurs.every((c) => !enCourse(c)))) afficherResultats();
  }
  if (reseau && enPiste() && temps > limiteArrivee()) afficherResultats();

  // Le turbo reprend les effets du Dash : traînée, champ de vision, lignes de vitesse
  const { partie } = o;
  partie.boost += ((moi.turbo > 0 ? 1 : 0) - partie.boost) * (1 - Math.exp(-8 * dt));
  if (partie.boost < 0.001) partie.boost = 0;

  if (phase === 'resultats') return 0;
  afficherElements();
  for (const c of coureurs) {
    if (c.rival) afficherRival(c);
    afficherEffets(c, dt);
  }
  afficherHud(dt);
  return moi.v;
}

export function lancer() {
  if (!monde) creerMonde();
  nettoyer();
  creerParcours();
  colorierPoints(RIVAUX.map((r) => r.teinte));
  moi = creerCoureur('Moi', '#ffe14f', o.heros, o.joueur, 0, false);
  moi.trois = { effets: monde.mesEffets };
  coureurs = [moi, ...RIVAUX.map((r, i) => {
    const [couloir, d] = r.depart;
    const p = { couloir, x: couloir * o.LARGEUR_COULOIR, y: 0, vy: 0, auSol: true, ecart: 0, tempsCourse: hasard(0, 9) };
    const c = creerCoureur(r.nom, r.teinte, monde.rivaux[i].modele, p, d, true);
    c.trois = monde.rivaux[i];
    c.talent = r.talent;
    return c;
  })];
  temps = -3;
  commencerDecompte();
}

function commencerDecompte() {
  phase = 'decompte';
  coureurs.forEach((c, i) => { c.point = points[i]; });
  dernierChiffre = null;
  dernierePlace = -1;
  ui.hudCourse.hidden = ui.boutonObjet.hidden = false;
  ui.ecranArrivee.hidden = true;
  ui.autreCourse.hidden = reseau !== null; // en ligne, la piste se choisit dans le salon
  afficherElements();
  if (!lire(CLE_OBJET_VU)) informer('Attrape les boîtes ? pour avoir des objets', false, 6);
}

// Retire tout ce que la course a posé dans la scène
function nettoyer() {
  rangerPodium();
  for (const e of elements) if (e.mesh) rangerElement(e);
  elements = [];
  while (bombes.length) retirerBombe(0);
  ui.encre.classList.remove('actif');
  informer('');
}

export function quitter() {
  if (reseau && phase === 'arrivee') payer(classement().indexOf(moi)); // parti avant le podium
  const liens = reseau;
  ranger();
  liens?.quitter();
}

// Course en ligne : retour au salon, pour une revanche
function retournerAuSalon() {
  const liens = reseau;
  ranger();
  liens.revenir();
}

function ranger() {
  nettoyer();
  phase = 'arret';
  if (reseau) {
    reseau = null;
    niveau = NIVEAUX[difficulte];
    nomPiste = pistePreferee;
  }
  for (const corps of [...monde.rivaux, ...monde.invites]) cacherCorps(corps);
  for (const effet of Object.values(monde.mesEffets.userData)) effet.visible = false;
  monde.piste.position.z = -500; // lignes et arche hors de vue, pour le mode infini
  ui.hudCourse.hidden = ui.boutonObjet.hidden = ui.decompte.hidden = ui.ecranArrivee.hidden = true;
  o.retourAccueil();
}

function payer(place) {
  remplirTirelire(niveau.pieces[place]);
  o.progresser('course');
  o.progresser(`piste-${nomPiste}`);
  if (place < 3) o.progresser('podium');
  if (place === 0) o.progresser('victoire');
  o.faireLePoint();
}

function franchirLigne() {
  phase = 'arrivee';
  finDans = 2.2;
  ui.encre.classList.remove('actif');
  ui.boutonObjet.hidden = true;
  o.musique.arreter();
  o.sons.arrivee();
  if (reseau) informer('Arrivée ! On attend les autres…', false, 60); // un temps meilleur peut encore arriver
  else {
    const place = classement().indexOf(moi); // ne peut plus changer
    payer(place);
    informer(`Arrivée : ${NOM_PLACE[place]} !`, false, 9);
  }
  for (let i = 0; i < 4; i++) eclat([0xff4f8b, 0xffe14f, 0x3ee8ff, 0x35c46a], hasard(-3, 3), hasard(2, 4), hasard(-9, -4), 16, 8);
}

// ---------------------------------------------------------------------------
// Course en ligne : coureurs distants et messages (voir multi.js)
// ---------------------------------------------------------------------------
const arrondir = (n) => Math.round(n * 1000) / 1000;
const parId = (id) => coureurs.find((c) => c.id === id);
let absents = [];                   // partis en cours de route ; ils peuvent revenir

// liens : { graine, piste, joueurs: [{ place, nom, look, moi }], temps(), chaqueImage(), emettre(),
// terminer(), quitter(), revenir(), attenteArrivee }
export function lancerEnLigne(liens) {
  if (!monde) creerMonde();
  nettoyer();
  reseau = liens;
  absents = [];
  niveau = NIVEAUX[NIVEAU_EN_LIGNE];
  nomPiste = liens.piste;
  const alea = aleaDepuis(liens.graine);
  creerParcours(alea);

  // Le même tirage chez tous : on mélange la grille, puis on place chacun selon son numéro
  const grille = GRILLE_EN_LIGNE.map((depart) => ({ depart, n: alea() })).sort((a, b) => a.n - b.n);
  const inscrits = liens.joueurs.map((j) => ({ ...j, id: j.place, teinte: TEINTES_JOUEURS[j.place], humain: true }));
  RIVAUX.slice(0, GRILLE_EN_LIGNE.length - inscrits.length).forEach((r, i) => {
    inscrits.push({ id: PREMIER_ROBOT + i, nom: r.nom, teinte: r.teinte, talent: r.talent, corps: monde.rivaux[i] });
  });

  for (const corps of [...monde.rivaux, ...monde.invites]) cacherCorps(corps);
  let nbInvites = 0;
  coureurs = inscrits.map((j, i) => {
    const [couloir, d] = grille[i].depart;
    const place = { couloir, x: couloir * o.LARGEUR_COULOIR };
    let c;
    if (j.moi) {
      c = creerCoureur(j.nom, '#ffe14f', o.heros, Object.assign(o.joueur, place), d, false);
      c.trois = { effets: monde.mesEffets };
      moi = c;
    } else {
      const corps = j.corps ?? habillerInvite(nbInvites++, j);
      const p = { ...place, y: 0, vy: 0, auSol: true, ecart: 0, tempsCourse: i * 2 };
      c = creerCoureur(j.nom, j.teinte, corps.modele, p, d, true);
      c.trois = corps;
      c.talent = j.talent ?? 0;
      c.distant = true;
    }
    return Object.assign(c, { id: j.id, humain: j.humain ?? false });
  });
  coureurs.sort((a, b) => (b === moi) - (a === moi)); // moi d'abord, comme contre l'ordinateur
  colorierPoints(coureurs.slice(1).map((c) => c.teinte));
  choisirPilote();
  temps = reseau.temps();
  commencerDecompte();
}

// Un seul joueur calcule les rivaux ordi : le plus petit numéro encore là. S'il part, le suivant
// reprend d'où ils sont.
let jePilote = false;
function choisirPilote() {
  jePilote = pilote() === moi.id;
  for (const c of coureurs) if (!c.humain) c.distant = !jePilote;
}
const pilote = () => Math.min(...coureurs.filter((c) => c.humain && !c.parti).map((c) => c.id));

function avancerDistant(c, dt) {
  const { recu } = c;
  for (const cle of ['trebuche', 'turbo', 'encre', 'tornade']) c[cle] = baisser(c[cle], dt);
  if (!enCourse(c)) { // après la ligne, plus besoin de messages : il s'arrête tout seul
    c.v = Math.min(c.v, vitesseVisee(c));
    c.d += c.v * dt;
  } else if (recu) {
    // Où il doit être maintenant, vu sa vitesse dans le dernier message ; on s'en approche en douceur
    const age = borner(temps - recu.t, 0, PROLONGATION_MAX);
    const cible = Math.min(recu.d + recu.v * age, LONGUEUR_COURSE - 0.5);
    c.v = age < PROLONGATION_MAX ? recu.v : 0;
    c.d += c.v * dt;
    c.d += (cible - c.d) * (1 - Math.exp(-DOUCEUR_RESEAU * dt));
  }
  c.p.trebuche = c.trebuche / DUREE_TREBUCHE;
  o.deplacerCoureur(c.p, dt);
  o.animerCoureur(c.modele, c.p, dt, c.v, c.v < 0.8 ? 'attente' : 'course', c.turbo > 0 ? 1 : 0);
}

// Ce que les autres doivent savoir d'un coureur. Les clés sont courtes : plusieurs envois par seconde.
// (mêmes clés et mêmes limites dans database.rules.json)
function resumer(c) {
  return {
    i: c.id, t: arrondir(temps), d: arrondir(c.d), v: arrondir(c.v), c: c.p.couloir, s: c.sauts, b: c.brise,
    tr: arrondir(c.trebuche), tu: arrondir(c.turbo), en: arrondir(c.encre), to: arrondir(c.tornade), a: c.arrivee,
  };
}

export function monEtat() {
  return {
    moi: resumer(moi),
    robots: jePilote ? coureurs.filter((c) => !c.humain).map(resumer) : [],
    fini: [moi, ...(jePilote ? coureurs.filter((c) => !c.humain) : [])].every((c) => !enCourse(c)),
  };
}

// Message d'un joueur : son état et, s'il pilote les rivaux ordi, le leur
export function recevoirEtat(place, message, robots) {
  if (!reseau || phase === 'resultats') return;
  const revenant = absents.find((c) => c.id === place);
  if (revenant) {
    absents = absents.filter((c) => c !== revenant);
    coureurs.push(revenant);
    revenant.point.hidden = false;
    informer(`${revenant.nom} est de retour !`);
    choisirPilote();
  }
  parId(place).parti = false;
  appliquer(parId(place), message);
  if (place === pilote()) for (const r of robots) if (r.i >= PREMIER_ROBOT) appliquer(parId(r.i), r);
}

function appliquer(c, m) {
  if (!c?.distant || (c.recu && m.t <= c.recu.t)) return;
  const premier = c.recu === null;
  c.recu = m;
  c.p.couloir = m.c;
  Object.assign(c, { trebuche: m.tr, turbo: m.tu, encre: m.en, tornade: m.to });
  if (m.s > c.sauts) {              // il a sauté depuis le dernier message : on rejoue le saut
    c.sauts = m.s;
    if (c.p.auSol && !premier) {
      c.p.vy = o.FORCE_SAUT;
      c.p.auSol = false;
    }
  }
  if (m.b !== c.brise) {
    c.brise = m.b;
    const e = elements[m.b];
    if (e && e.type !== 'boite' && !e.brise) briser(e);
  }
  if (m.a !== null && enCourse(c)) {
    c.arrivee = m.a;
    c.v = VITESSE_COURSE;
    c.d = Math.max(c.d, LONGUEUR_COURSE);
  }
}

// Il a quitté la course ou perdu internet : on continue sans lui (s'il est déjà arrivé, sa place reste)
export function retirerJoueur(place, muet) {
  const c = parId(place);
  if (!reseau || phase === 'resultats' || !c || c === moi) return;
  c.parti = true;                   // il ne peut plus piloter les rivaux ordi
  if (!enCourse(c)) return;
  coureurs = coureurs.filter((a) => a !== c);
  absents.push(c);
  cacherCorps(c.trois);
  c.point.hidden = true;
  choisirPilote();
  if (!muet) informer(`${c.nom} a quitté la course`);
}

// Prévenir les autres joueurs qu'un de mes coureurs a fait quelque chose
function prevenir(c, type, details) {
  reseau?.emettre({ type, de: c.id, t: arrondir(temps), cibles: [], couloir: 0, d: 0, v: 0, ...details });
}

export function recevoirEvenement({ type, de, cibles, couloir, d, v, t }) {
  const c = parId(de);
  if (!reseau || !c?.distant || (phase !== 'course' && phase !== 'arrivee')) return;
  const touches = coureurs.filter((a) => cibles.includes(a.id) && !a.distant && enCourse(a));
  if (type === 'petales') lancerBombe(c, { couloir, d, v, retard: borner(temps - t, 0, 1.5) });
  else if (type === 'encre') {
    for (const a of touches) encrer(a, c);
    if (touches.includes(moi)) o.sons.encre();
  } else if (type === 'tornade') {
    for (const a of touches) pousser(a);
    if (!touches.includes(moi)) return;
    o.sons.tornade();
    informer(`🌪️ Tornade de ${c.nom} !`, true);
  } else if (type === 'touche' && cibles.includes(moi.id)) informer(`🌸 ${c.nom} trébuche !`);
}

export const signalerCoupure = () => informer('📡 Connexion perdue…', true, 1);

// Passé ce moment, on n'attend plus les retardataires : podium pour tout le monde
function limiteArrivee() {
  const premier = Math.min(...coureurs.map((c) => c.arrivee ?? Infinity));
  return premier + reseau.attenteArrivee;
}

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------
let dernierChiffre = null;
let dernierePlace = -1;
let dernierObjet;
let finInfo = 0; // secondes restantes pour le message affiché

function afficherDecompte() {
  const chiffre = Math.ceil(-temps);
  if (chiffre === dernierChiffre) return;
  dernierChiffre = chiffre;
  ui.decompte.hidden = false;
  ui.decompte.textContent = chiffre > 0 ? chiffre : 'Partez !';
  o.sons.decompte(chiffre <= 0);
  if (chiffre <= 0) o.musique.demarrer();
}

function informer(texte, danger = false, duree = 1.8) {
  finInfo = duree;
  if (ui.infoCourse.textContent === texte) return;
  ui.infoCourse.textContent = texte;
  ui.infoCourse.classList.toggle('danger', danger);
}

let points = [];
function creerPoints() {
  points = [{ teinte: '#ffe14f' }, ...RIVAUX].map(({ teinte }, i) => {
    const point = document.createElement('span');
    point.style.background = teinte;
    if (i === 0) point.className = 'moi';
    ui.rail.append(point);
    return point;
  });
}

function colorierPoints(teintes) {
  teintes.forEach((teinte, i) => { points[i + 1].style.background = teinte; });
  for (const point of points) point.hidden = false;
}

function afficherHud(dt) {
  const place = classement().indexOf(moi);
  if (place !== dernierePlace) {
    dernierePlace = place;
    ui.placeCourse.textContent = NOM_PLACE[place];
    ui.placeCourse.dataset.place = place + 1;
    ui.placeCourse.classList.remove('change');
    void ui.placeCourse.offsetWidth; // relance l'animation
    ui.placeCourse.classList.add('change');
  }
  coureurs.forEach((c) => {
    c.point.style.left = `${(borner(c.d / LONGUEUR_COURSE, 0, 1) * 100).toFixed(1)}%`;
  });
  if (moi.objet !== dernierObjet) {
    dernierObjet = moi.objet;
    ui.iconeObjet.textContent = moi.objet ? OBJETS[moi.objet].icone : '';
    ui.boutonObjet.classList.toggle('plein', moi.objet !== null);
    ui.boutonObjet.setAttribute('aria-label', moi.objet ? `Utiliser : ${OBJETS[moi.objet].nom}` : 'Aucun objet');
  }
  if (finInfo > 0) {
    finInfo -= dt;
    if (finInfo <= 0) informer('');
  }
  if (moi.encre === 0) ui.encre.classList.remove('actif'); // s'efface en fondu
}

// Grosses taches tirées au hasard, avec éclaboussures et coulures
function tacherEcran() {
  const l = ui.encre.width = window.innerWidth;
  const h = ui.encre.height = window.innerHeight;
  const c = ui.encre.getContext('2d');
  c.fillStyle = '#1d1730';
  const rond = (x, y, r) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  const base = Math.sqrt(l * h) * 0.1;
  for (let i = 0; i < 9; i++) {
    // Une tache par case d'une grille 3 × 3 : bien réparties, il reste toujours de quoi voir
    const x = ((i % 3) + hasard(0.2, 0.8)) * (l / 3);
    const y = (Math.floor(i / 3) + hasard(0.2, 0.8)) * (h / 3);
    const r = base * hasard(0.5, 0.9);
    rond(x, y, r);
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + hasard(-0.2, 0.2);
      rond(x + Math.cos(a) * r, y + Math.sin(a) * r, r * hasard(0.12, 0.34));
      if (k % 2) rond(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5, r * hasard(0.04, 0.12));
    }
    const coulure = r * hasard(0.1, 0.16);
    const bas = y + r * hasard(1.4, 2.1);
    c.fillRect(x - coulure, y, coulure * 2, bas - y);
    rond(x, bas, coulure * 1.3);
  }
  ui.encre.classList.add('actif');
}

function afficherResultats() {
  phase = 'resultats';
  const ordre = classement();
  ordreFinal = ordre;
  const place = ordre.indexOf(moi);
  if (reseau) {
    payer(place);
    reseau.terminer();
    o.fermerPause();
    ui.boutonObjet.hidden = true;
    ui.encre.classList.remove('actif');
    o.musique.arreter();
  }
  informer('');
  ui.titreArrivee.textContent = place === 0 ? 'Victoire !' : `${NOM_PLACE[place]} place`;
  installerPodium(ordre);
  ui.classementCourse.replaceChildren(...ordre.map((c, rang) => {
    const ligne = document.createElement('li');
    ligne.classList.toggle('moi', c === moi);
    const pastille = document.createElement('span');
    pastille.className = 'pastille';
    pastille.style.background = c.teinte;
    ligne.append(`${NOM_PLACE[rang]}`, pastille, c.nom); // du texte, jamais du HTML : un inconnu a pu choisir ce pseudo
    return ligne;
  }));
  ui.piecesCourse.textContent = niveau.pieces[place];
  ui.hudCourse.hidden = true;
  ui.ecranArrivee.hidden = false;
}

// ---------------------------------------------------------------------------
// Écran de préparation : choix de la piste et de la difficulté
// ---------------------------------------------------------------------------
export function cocher(cartes, choix) {
  for (const bouton of cartes.children) {
    bouton.setAttribute('aria-pressed', String(bouton.dataset.choix === choix));
  }
}

function choisirDifficulte(nom) {
  difficulte = nom;
  niveau = NIVEAUX[nom];
  ecrire(CLE_DIFFICULTE, nom);
  cocher(ui.choixDifficulte, nom);
}

function choisirPiste(nom) {
  nomPiste = pistePreferee = nom;
  ecrire(CLE_PISTE, nom);
  cocher(ui.choixPiste, nom);
}

export const pisteChoisie = () => nomPiste;

function creerCarte(choix, titre, details) {
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = 'carte';
  bouton.dataset.choix = choix;
  const nom = document.createElement('b');
  nom.textContent = titre;
  bouton.append(nom, ...details.map((texte) => {
    const ligne = document.createElement('small');
    ligne.textContent = texte;
    return ligne;
  }));
  return bouton;
}

// Une carte par piste ; aussi utilisé par la salle d'attente de multi.js
export function remplirCartesPistes(conteneur, surChoix) {
  const enCss = (couleur) => `#${couleur.toString(16).padStart(6, '0')}`;
  for (const [cle, { detail }] of Object.entries(PARCOURS)) {
    const { nom, icone, ciel, sol } = PISTES[cle];
    const bouton = creerCarte(cle, nom, [detail]);
    const vue = document.createElement('span'); // petite vignette : le ciel, le sol et une icône
    vue.className = 'vue';
    vue.textContent = icone;
    vue.style.background = `linear-gradient(${ciel.map(enCss).join(', ')} 68%, ${enCss(sol)} 68%)`;
    bouton.prepend(vue);
    bouton.addEventListener('click', () => surChoix(cle));
    conteneur.append(bouton);
  }
}

function installerPreparation() {
  for (const [cle, { nom, detail, pieces }] of Object.entries(NIVEAUX)) {
    const bouton = creerCarte(cle, nom, [detail, `1er : +${pieces[0]} pièces`]);
    bouton.addEventListener('click', () => choisirDifficulte(cle));
    ui.choixDifficulte.append(bouton);
  }
  choisirDifficulte(difficulte);

  remplirCartesPistes(ui.choixPiste, choisirPiste);
  choisirPiste(nomPiste);

  ui.lancerCourse.addEventListener('click', () => {
    ui.ecranPreparation.close();
    o.demarrer();
  });
  ui.fermerPreparation.addEventListener('click', () => ui.ecranPreparation.close());
  ui.ecranPreparation.addEventListener('close', () => document.activeElement?.blur());
}

function preparer() {
  if (ui.ecranPreparation.open) return;
  ui.ecranPreparation.showModal();
  ui.lancerCourse.focus(); // Entrée lance la course
}

// ---------------------------------------------------------------------------
// Liens avec jeu.js
// ---------------------------------------------------------------------------
export const enPiste = () => phase === 'decompte' || phase === 'course'
  || (reseau !== null && phase === 'arrivee'); // en ligne, on peut partir sans attendre les autres
export const enLigne = () => reseau !== null;
export const peutBouger = () => phase === 'course';
export const peutSauter = () => phase === 'course' && moi.trebuche === 0;
export const signalerSaut = () => { if (reseau) moi.sauts++; };

const relancer = () => (reseau ? retournerAuSalon() : o.demarrer());

// Touches propres à ce mode. Renvoie true si la touche a été utilisée.
// On regarde la lettre (e.key) et non l'emplacement : sur un clavier AZERTY, la touche
// marquée Q est à l'emplacement « KeyA », qui sert sinon à aller à gauche.
export function touche(e) {
  if (e.key.toLowerCase() === 'q' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (!e.repeat) utiliserMonObjet();
    return true;
  }
  if (e.key === 'Enter' && phase === 'resultats') {
    if (!e.repeat) relancer();
    return true;
  }
  return false;
}

// Appelé une fois par jeu.js, quand tout est prêt
export function installer(outils) {
  o = outils;
  creerPoints();
  installerPreparation();
  const surClic = (bouton, action) => bouton.addEventListener('click', () => {
    bouton.blur(); // pour qu'Espace ne « reclique » pas dessus
    action();
  });
  surClic(ui.boutonCourse, preparer);
  surClic(ui.revanche, relancer);
  surClic(ui.autreCourse, preparer);
  surClic(ui.accueilCourse, quitter);
  // « pointerdown » et non « click » : immédiat, et marche avec un autre doigt déjà posé
  ui.boutonObjet.addEventListener('pointerdown', utiliserMonObjet);
  ui.boutonObjet.addEventListener('mousedown', (e) => e.preventDefault()); // ne prend pas le focus
}

// Accès pour le débogage dans la console : __jeu.course
export const debogage = {
  get phase() { return phase; },
  get temps() { return temps; },
  get coureurs() { return coureurs; },
  get elements() { return elements; },
  get bombes() { return bombes; },
  get moi() { return moi; },
  classement, tirerObjet, utiliserObjet, obstacleDevant, mettreAJour, LONGUEUR_COURSE, NIVEAUX,
  regler: choisirDifficulte,
  choisirPiste,
  lancerDirect: () => o.demarrer(),
};
