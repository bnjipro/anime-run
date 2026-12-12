// Anime Run — le personnage : modèle 3D et animations (héros, rivaux, aperçu de la boutique).
import * as THREE from 'three';
import { compacter, recolorer } from './fusion.js';

const HAUTEUR_VENTRE = 1.25;        // centre des figures en l'air
const CADENCE = 13;                 // rapidité des foulées
const VITESSE_REFERENCE = 14;       // vitesse à laquelle CADENCE s'applique

let o = null;                       // outils prêtés par jeu.js
export function installerHeros(outils) {
  o = outils;
}

// ---------------------------------------------------------------------------
// Héros : personnage original fait de cubes et de sphères
// ---------------------------------------------------------------------------
// Chaque héros (celui du jeu, celui de la boutique) a ses propres matériaux pour les parties
// qui changent avec le look ; les couleurs sont dans boutique.js (LOOKS).
export function creerHeros(couleurs) {
  const heros = new THREE.Group();
  const vrille = new THREE.Group(); // tourne autour du ventre, pour les figures en l'air
  vrille.position.y = HAUTEUR_VENTRE;
  heros.add(vrille);
  const corps = new THREE.Group(); // tout ce qui s'incline / rebondit, à partir des pieds
  corps.position.y = -HAUTEUR_VENTRE;
  vrille.add(corps);

  const peau = 0xffd7b5;
  const materiaux = {};
  for (const [partie, couleur] of Object.entries(couleurs)) {
    materiaux[partie] = new THREE.MeshToonMaterial({ color: couleur, gradientMap: o.degradeToon });
  }
  // haut = lycra de surf, bande = sa rayure, short = short de bain, pois = ses pois,
  // elastique et verres = lunettes de natation
  const { cheveux, haut, bande: rayure, short, pois, echarpe, tongs, elastique: sangle, verres } = materiaux;

  // Buste : lycra de surf avec une bande
  const buste = o.bloc(0.8, 0.85, 0.5, haut);
  buste.position.y = 1.3;
  corps.add(buste);
  const bande = o.bloc(0.82, 0.14, 0.52, rayure, false);
  bande.position.y = 1.2;
  corps.add(bande);

  // Short de bain à pois (bassin)
  const bassin = o.bloc(0.84, 0.32, 0.54, short);
  bassin.position.y = 0.78;
  corps.add(bassin);
  for (const [x, y] of [[-0.25, 0.84], [0.05, 0.72], [0.3, 0.86]]) {
    for (const z of [-0.28, 0.28]) {
      const p = o.boule(0.06, pois, false);
      p.scale.z = 0.3;
      p.position.set(x, y, z);
      corps.add(p);
    }
  }

  // Écharpe qui flotte
  const col = o.bloc(0.9, 0.18, 0.6, echarpe);
  col.position.y = 1.75;
  corps.add(col);
  const pan = new THREE.Group();
  pan.add(o.bloc(0.22, 0.12, 0.7, echarpe));
  pan.position.set(0.25, 1.72, 0.55);
  corps.add(pan);

  // Tête : grosse sphère, grands yeux, cheveux en pointes (cubes tournés)
  const tete = new THREE.Group();
  tete.position.y = 2.25;
  corps.add(tete);
  tete.add(o.boule(0.48, peau));
  const cheveuxBase = o.boule(0.52, cheveux);
  cheveuxBase.scale.set(1, 0.75, 1);
  cheveuxBase.position.set(0, 0.16, 0.05);
  tete.add(cheveuxBase);
  // Lunettes de natation relevées sur le front (élastique tout autour de la tête)
  const elastique = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 32), o.toon(sangle));
  elastique.rotation.x = Math.PI / 2 + 0.35; // plus haut devant, au niveau des verres
  elastique.position.y = 0.14;
  tete.add(elastique);
  for (const cote of [-1, 1]) {
    const verre = o.boule(0.12, verres);
    verre.scale.set(1, 0.75, 0.5);
    verre.position.set(cote * 0.17, 0.3, -0.42);
    tete.add(verre);
  }
  for (let i = 0; i < 5; i++) {
    const meche = o.bloc(0.22, 0.22, 0.55, cheveux);
    const a = (i / 4 - 0.5) * 1.6;
    meche.position.set(Math.sin(a) * 0.35, 0.35 + Math.cos(a) * 0.08, 0.3);
    meche.rotation.set(0.6, a * 0.5, 0.785);
    tete.add(meche);
  }
  // Yeux (côté -z : le héros court vers l'horizon, on voit surtout son dos,
  // mais on les voit pendant les changements de couloir)
  for (const cote of [-1, 1]) {
    const oeil = o.boule(0.11, 0x1b1b2f, false);
    oeil.scale.set(0.8, 1.2, 0.5);
    oeil.position.set(cote * 0.18, -0.02, -0.43);
    tete.add(oeil);
    const reflet = o.boule(0.035, 0xffffff, false);
    reflet.position.set(cote * 0.18 + 0.03, 0.04, -0.48);
    tete.add(reflet);
  }

  // Petit sourire et joues roses
  const sourire = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 12, Math.PI), o.toon(0x8a2f3f));
  sourire.rotation.z = Math.PI;
  sourire.position.set(0, -0.17, -0.45);
  tete.add(sourire);
  for (const cote of [-1, 1]) {
    const joue = o.boule(0.07, 0xff9d94, false);
    joue.scale.set(1.2, 0.7, 0.3);
    joue.position.set(cote * 0.28, -0.15, -0.38);
    tete.add(joue);
  }

  // Membres en deux morceaux : pivot à l'épaule / à la hanche, puis au coude / au genou
  function membre(l, haut1, haut2, x, y) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const premier = o.bloc(l, haut1, l, peau);
    premier.position.y = -haut1 / 2;
    const pli = new THREE.Group();
    pli.position.y = -haut1;
    const second = o.bloc(l * 0.94, haut2, l * 0.94, peau);
    second.position.y = -haut2 / 2 + 0.04; // rentre un peu dans le premier : pas de trou quand ça plie
    pli.add(second);
    pivot.add(premier, pli);
    corps.add(pivot);
    return [pivot, pli];
  }
  const [brasG, coudeG] = membre(0.24, 0.36, 0.4, -0.55, 1.65);
  const [brasD, coudeD] = membre(0.24, 0.36, 0.4, 0.55, 1.65);
  const [jambeG, genouG] = membre(0.28, 0.42, 0.46, -0.2, 0.88);
  const [jambeD, genouD] = membre(0.28, 0.42, 0.46, 0.2, 0.88);
  // Manches courtes du lycra
  for (const bras of [brasG, brasD]) {
    const manche = o.bloc(0.3, 0.26, 0.3, haut);
    manche.position.y = -0.12;
    bras.add(manche);
  }
  // Jambes du short, puis tongs (semelle + lanière) sous des pieds nus
  for (const [jambe, genou] of [[jambeG, genouG], [jambeD, genouD]]) {
    const jambeShort = o.bloc(0.36, 0.34, 0.38, short);
    jambeShort.position.y = -0.14;
    jambe.add(jambeShort);
    const pied = o.bloc(0.28, 0.14, 0.42, peau);
    pied.position.set(0, -0.42, -0.06);
    const semelle = o.bloc(0.34, 0.07, 0.5, tongs);
    semelle.position.set(0, -0.51, -0.06);
    const laniere = o.bloc(0.3, 0.05, 0.06, tongs, false);
    laniere.position.set(0, -0.34, -0.14);
    genou.add(pied, semelle, laniere);
  }

  // Chaque partie articulée devient 2 objets (couleurs et traits noirs) au lieu d'une dizaine
  const parties = new Set([corps, tete, brasG, brasD, jambeG, jambeD, coudeG, coudeD, genouG, genouD, pan]);
  for (const partie of parties) compacter(partie, parties);
  for (const m of tete.children) m.receiveShadow = false; // sinon les cheveux zèbrent le visage
  const colores = [];
  heros.traverse((m) => { if (m.userData.plages) colores.push(m); });

  heros.userData = {
    corps, vrille, tete, brasG, brasD, coudeG, coudeD, jambeG, jambeD, genouG, genouD, pan, materiaux, colores,
  };
  return heros;
}

export function colorerHeros(heros, couleurs) {
  for (const [partie, couleur] of Object.entries(couleurs)) {
    heros.userData.materiaux[partie].color.setHex(couleur);
  }
  heros.userData.colores.forEach(recolorer);
}

// ---------------------------------------------------------------------------
// Animation. Chaque pose donne l'angle voulu de chaque articulation (POSES) ; le modèle s'en
// approche en douceur, donc on passe d'une pose à l'autre sans à-coup.
//
// Sens des angles (le héros regarde vers -z) : x > 0 lance un membre vers l'avant ; un coude plie
// avec x > 0, un genou avec x < 0 ; le buste penche en avant avec x < 0.
// ---------------------------------------------------------------------------
const ARTICULATIONS = ['corps', 'tete', 'brasG', 'brasD', 'coudeG', 'coudeD', 'jambeG', 'jambeD', 'genouG', 'genouD', 'pan'];
const AXES = ['x', 'y', 'z'];
const borner = THREE.MathUtils.clamp;
const { smoothstep, lerp } = THREE.MathUtils;

// Pose voulue, réutilisée à chaque appel : pose.brasG.x, pose.hauteur…
const pose = { hauteur: 0 };
for (const nom of ARTICULATIONS) pose[nom] = { x: 0, y: 0, z: 0 };

function effacerPose() {
  pose.hauteur = 0;
  for (const nom of ARTICULATIONS) pose[nom].x = pose[nom].y = pose[nom].z = 0;
}

// t : phase des foulées ; allure : 0 (tranquille) → 1 (à fond)
function poseCourse(t, allure) {
  const ampleur = 0.95 + 0.3 * allure;
  for (const [cote, signe] of [['G', 1], ['D', -1]]) {
    const balance = Math.sin(t) * signe;
    const remonte = Math.max(0, Math.cos(t) * signe); // la jambe qui revient vers l'avant se plie
    pose[`jambe${cote}`].x = 0.18 + balance * ampleur;
    pose[`genou${cote}`].x = -0.25 - remonte * (1.35 + 0.35 * allure);
    pose[`bras${cote}`].x = -balance * (1.05 + 0.25 * allure);
    pose[`bras${cote}`].z = -signe * 0.16;
    pose[`coude${cote}`].x = 1.45 - balance * 0.35;
  }
  pose.hauteur = Math.abs(Math.cos(t)) * (0.16 + 0.06 * allure) - 0.04;
  pose.corps.x = -0.16 - 0.2 * allure;
  pose.corps.y = Math.sin(t) * 0.16; // les épaules tournent avec les bras
  pose.corps.z = Math.sin(t) * 0.04;
  pose.tete.x = 0.1 + 0.14 * allure + Math.cos(t * 2) * 0.04; // le regard reste droit devant
  pose.tete.y = -pose.corps.y * 0.8;
  pose.pan.x = 0.25 * Math.sin(t * 1.4) - 0.15 - 0.25 * allure;
  pose.pan.y = Math.sin(t * 0.7) * 0.35;
}

const POSES = {
  attente(t) {
    const souffle = Math.sin(t * 0.19);
    for (const [cote, signe] of [['G', -1], ['D', 1]]) {
      pose[`bras${cote}`].x = 0.06 + souffle * 0.04;
      pose[`bras${cote}`].z = signe * (0.12 + souffle * 0.03);
      pose[`coude${cote}`].x = 0.25;
    }
    pose.hauteur = souffle * 0.03;
    pose.corps.z = Math.sin(t * 0.095) * 0.03; // passe d'un pied sur l'autre
    pose.tete.y = Math.sin(t * 0.06) * 0.2;
    pose.tete.x = souffle * 0.04;
    pose.pan.y = Math.sin(t * 0.15) * 0.15;
  },

  // Première marche : sauts de joie, poings en l'air
  victoire(t) {
    const saut = Math.max(0, Math.sin(t * 0.5));
    pose.hauteur = saut * 0.75;
    for (const [cote, signe] of [['G', -1], ['D', 1]]) {
      pose[`bras${cote}`].x = 0.2;
      pose[`bras${cote}`].z = signe * (2.65 + 0.2 * Math.sin(t * 1.0));
      pose[`coude${cote}`].x = 0.3 + 0.9 * (1 - saut);
      pose[`jambe${cote}`].x = saut * (signe > 0 ? 0.9 : -0.3);
      pose[`genou${cote}`].x = -saut * 1.5 - (1 - saut) * 0.25;
      pose[`jambe${cote}`].z = signe * 0.12;
    }
    pose.tete.x = 0.2 * saut;
    pose.tete.z = Math.sin(t * 0.25) * 0.15;
    pose.pan.x = -0.6 * saut;
  },

  // Deuxième : salue la foule d'une main, l'autre sur la hanche
  salut(t) {
    POSES.attente(t);
    pose.brasD.z = 2.5 + 0.35 * Math.sin(t * 0.8);
    pose.coudeD.x = 0.35;
    pose.brasG.z = -0.75;
    pose.brasG.x = 0.1;
    pose.coudeG.x = 0;
    pose.coudeG.z = 1.45;
    pose.corps.z = 0.06 * Math.sin(t * 0.4);
    pose.tete.z = 0.12;
  },

  // Troisième : applaudit
  bravo(t) {
    const clap = Math.abs(Math.sin(t * 0.7));
    for (const [cote, signe] of [['G', -1], ['D', 1]]) {
      pose[`bras${cote}`].x = 1.05;
      pose[`bras${cote}`].z = signe * (0.05 + 0.25 * clap);
      pose[`coude${cote}`].x = 0.6;
      pose[`coude${cote}`].z = -signe * 0.5;
    }
    pose.hauteur = 0.05 * clap;
    pose.tete.x = 0.08;
    pose.tete.y = 0.2 * Math.sin(t * 0.12);
  },

  // Quatrième : tête basse, épaules tombantes
  decu(t) {
    const soupir = Math.sin(t * 0.14);
    pose.corps.x = -0.2 + 0.03 * soupir;
    pose.tete.x = -0.5 + 0.05 * soupir;
    pose.tete.y = 0.12 * Math.sin(t * 0.3);
    for (const [cote, signe] of [['G', -1], ['D', 1]]) {
      pose[`bras${cote}`].x = 0.3;
      pose[`bras${cote}`].z = signe * 0.04;
      pose[`coude${cote}`].x = 0.1;
      pose[`genou${cote}`].x = -0.2;
      pose[`jambe${cote}`].x = 0.12;
    }
  },

  // Game Over : tombe à la renverse
  chute(t, p) {
    p.tempsChute = (p.tempsChute ?? 0) + p.dernierDt;
    const tombe = Math.min(1, p.tempsChute / 0.45);
    pose.corps.x = 1.42 * tombe * tombe;
    pose.hauteur = Math.sin(Math.PI * tombe) * 0.7 + 0.22 * tombe;
    for (const [cote, signe] of [['G', -1], ['D', 1]]) {
      pose[`bras${cote}`].z = signe * lerp(2.2, 1.35, tombe);
      pose[`jambe${cote}`].x = (1 - tombe) * 1.2 + 0.2;
      pose[`jambe${cote}`].z = signe * 0.28 * tombe;
      pose[`genou${cote}`].x = -0.5;
    }
    pose.tete.x = 0.3 * (1 - tombe);
  },
};

function poseSaut(p) {
  // u : avancement du saut, de 0 (décollage) à 1 (atterrissage)
  const u = borner((o.FORCE_SAUT - p.vy) / (2 * o.FORCE_SAUT), 0, 1);
  const groupe = Math.sin(Math.PI * u); // replié au milieu du saut, déplié pour se recevoir
  for (const [cote, signe] of [['G', -1], ['D', 1]]) {
    pose[`jambe${cote}`].x = lerp(signe > 0 ? 0.7 : -0.35, 1.7, groupe);
    pose[`genou${cote}`].x = -0.5 - 1.5 * groupe;
    pose[`bras${cote}`].x = lerp(2.4, 1.1, groupe);
    pose[`bras${cote}`].z = signe * 0.35 * (1 - groupe);
    pose[`coude${cote}`].x = 0.3 + 1.1 * groupe;
  }
  pose.corps.x = -0.15;
  pose.pan.x = -0.9 * (1 - u) + 0.3 * u;
  return smoothstep(u, 0.08, 0.92); // part du tour déjà faite
}

// Changement de couloir : il se baisse et glisse sur le côté, une jambe tendue derrière
function poseGlissade(p) {
  const { glisse: g, sensGlisse: sens } = p;
  const melanger = (articulation, axe, valeur) => {
    pose[articulation][axe] = lerp(pose[articulation][axe], valeur, g);
  };
  const [avant, arriere] = sens > 0 ? ['D', 'G'] : ['G', 'D'];
  melanger('corps', 'z', -sens * 0.42);
  melanger('corps', 'y', -sens * 0.55);
  melanger('corps', 'x', -0.3);
  melanger(`jambe${arriere}`, 'z', -sens * 0.75);
  melanger(`jambe${arriere}`, 'x', 0);
  melanger(`genou${arriere}`, 'x', -0.1);
  melanger(`jambe${avant}`, 'x', 0.9);
  melanger(`genou${avant}`, 'x', -1.35);
  melanger(`bras${arriere}`, 'z', -sens * 1.5);
  melanger(`bras${arriere}`, 'x', 0);
  melanger(`coude${arriere}`, 'x', 0.2);
  melanger(`bras${avant}`, 'x', -0.7);
  melanger('tete', 'z', sens * 0.25);
  pose.hauteur = lerp(pose.hauteur, -0.14, g);
}

// p.trebuche : 1 (vient de heurter) → 0 (rétabli)
function poseTrebuche(p) {
  const t = 1 - p.trebuche;
  const force = 1 - smoothstep(t, 0.55, 1);
  const plonge = Math.sin(Math.PI * Math.min(1, t * 1.6)); // part en avant, se rattrape…
  const titube = Math.sin(t * 20) * (1 - t);               // …puis titube
  pose.corps.x = lerp(pose.corps.x, -1.0 * plonge - 0.15, force);
  pose.corps.z += titube * 0.35;
  pose.corps.y += Math.sin(t * 13) * 0.3 * force;
  pose.tete.x = lerp(pose.tete.x, 0.55 * plonge, force);
  pose.hauteur += 0.25 * plonge * force - 0.05;
  for (const [cote, signe] of [['G', -1], ['D', 1]]) {
    // Moulinets des bras
    pose[`bras${cote}`].x = lerp(pose[`bras${cote}`].x, 1.2 + Math.sin(t * 26 + signe) * 1.2, force);
    pose[`bras${cote}`].z = lerp(pose[`bras${cote}`].z, signe * 1.1, force);
    pose[`coude${cote}`].x = lerp(pose[`coude${cote}`].x, 0.3, force);
  }
}

const FIGURES = [
  ['x', -1], // salto avant
  ['y', 1],  // vrille
  ['x', -1],
  ['y', -1],
];

// p : état du coureur (auSol, vy, ecart, trebuche…) ; nomPose : 'course' ou une entrée de POSES
export function animerCoureur(modele, p, dt, vitesse, nomPose = 'course', elan = 0) {
  const u = modele.userData;
  const enCourse = nomPose === 'course';
  p.dernierDt = dt;
  p.tempsCourse += dt * CADENCE * (enCourse ? Math.sqrt(vitesse / VITESSE_REFERENCE) : 1);
  if (nomPose !== 'chute') p.tempsChute = 0;

  // Le changement de couloir est très court : la glissade se prolonge un peu
  const ecart = p.ecart ?? 0;
  if (Math.abs(ecart) > 0.25) p.sensGlisse = Math.sign(ecart);
  p.glisse = enCourse && p.auSol ? Math.max((p.glisse ?? 0) - dt * 4.5, Math.min(1, Math.abs(ecart) / 1.3)) : 0;

  effacerPose();
  let tour = 0;
  if (!enCourse) POSES[nomPose](p.tempsCourse, p);
  else {
    const allure = borner((vitesse - VITESSE_REFERENCE) / 20, 0, 1);
    if (p.auSol) {
      poseCourse(p.tempsCourse, Math.max(allure, elan));
      p.enAir = false;
      if (p.glisse > 0) poseGlissade(p);
    } else {
      if (!p.enAir) {
        p.enAir = true;
        p.figure = ((p.figure ?? -1) + 1) % FIGURES.length;
      }
      tour = poseSaut(p);
      pose.corps.z = borner(-ecart * 0.25, -0.4, 0.4);
    }
    pose.corps.x -= elan * 0.25; // Dash ou turbo : fend l'air
    if (p.trebuche > 0) poseTrebuche(p);
  }

  // Figure en l'air ; au sol, l'angle revient à 0 (un tour complet : invisible)
  const [axe, sens] = FIGURES[p.figure ?? 0];
  u.vrille.rotation.set(0, 0, 0);
  if (tour > 0 && !(p.trebuche > 0)) u.vrille.rotation[axe] = sens * tour * Math.PI * 2;

  const k = 1 - Math.exp(-26 * dt);
  for (const nom of ARTICULATIONS) {
    for (const a of AXES) u[nom].rotation[a] += (pose[nom][a] - u[nom].rotation[a]) * k;
  }
  u.corps.position.y += (pose.hauteur - HAUTEUR_VENTRE - u.corps.position.y) * k;
}
