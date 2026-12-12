// Anime Run — le personnage : modèle 3D et animations (héros, rivaux, aperçu de la boutique).
import * as THREE from 'three';
import { compacter } from './fusion.js';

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
// look : { couleurs, details } — voir LOOKS dans boutique.js pour les couleurs et les détails
export function creerHeros(look) {
  return habiller(new THREE.Group(), look);
}

// (Re)construit tout le personnage dans le groupe « heros » : les détails changent aussi sa forme
export function habiller(heros, look) {
  heros.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
  heros.userData.aura?.material.dispose();
  for (const enfant of [...heros.children]) if (!enfant.isSprite) heros.remove(enfant);
  const { couleurs, details = [] } = look;
  const avec = (detail) => details.includes(detail);
  const vrille = new THREE.Group(); // tourne autour du ventre, pour les figures en l'air
  vrille.position.y = HAUTEUR_VENTRE;
  heros.add(vrille);
  const corps = new THREE.Group(); // tout ce qui s'incline / rebondit, à partir des pieds
  corps.position.y = -HAUTEUR_VENTRE;
  vrille.add(corps);

  const peau = 0xffd7b5;
  // haut = lycra de surf, bande = sa rayure, short = short de bain, pois = ses pois,
  // elastique et verres = lunettes de natation ; manches et collants sont facultatifs
  const { cheveux, haut, bande: rayure, short, pois, echarpe, tongs, elastique: sangle, verres, manches = peau, collants = peau } = couleurs;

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
  if (avec('capuche')) cheveuxBase.position.set(0, 0.23, 0.06); // une frange, le reste est sous le tissu
  tete.add(cheveuxBase);
  // Lunettes de natation relevées sur le front (élastique tout autour de la tête)
  const natation = new THREE.Group();
  if (!avec('capuche') && !avec('visiere')) tete.add(natation);
  const elastique = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 32), o.toon(sangle));
  elastique.rotation.x = Math.PI / 2 + 0.35; // plus haut devant, au niveau des verres
  elastique.position.y = 0.14;
  natation.add(elastique);
  for (const cote of [-1, 1]) {
    const verre = o.boule(0.12, verres);
    verre.scale.set(1, 0.75, 0.5);
    verre.position.set(cote * 0.17, 0.3, -0.42);
    natation.add(verre);
  }
  for (let i = 0; i < (avec('capuche') ? 0 : 5); i++) {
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
  function membre(l, haut1, haut2, x, y, couleur) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const premier = o.bloc(l, haut1, l, couleur);
    premier.position.y = -haut1 / 2;
    const pli = new THREE.Group();
    pli.position.y = -haut1;
    const second = o.bloc(l * 0.94, haut2, l * 0.94, couleur);
    second.position.y = -haut2 / 2 + 0.04; // rentre un peu dans le premier : pas de trou quand ça plie
    pli.add(second);
    pivot.add(premier, pli);
    corps.add(pivot);
    return [pivot, pli];
  }
  const [brasG, coudeG] = membre(0.24, 0.36, 0.4, -0.55, 1.65, manches);
  const [brasD, coudeD] = membre(0.24, 0.36, 0.4, 0.55, 1.65, manches);
  const [jambeG, genouG] = membre(0.28, 0.42, 0.46, -0.2, 0.88, collants);
  const [jambeD, genouD] = membre(0.28, 0.42, 0.46, 0.2, 0.88, collants);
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

  // Détails des looks les plus chers
  const outils = { tete, corps, couleurs, articules: {} };
  for (const detail of details) DETAILS[detail]?.(outils);
  const { capeHaut, capeBas, queue } = outils.articules;

  // Chaque partie articulée devient 2 objets (couleurs et traits noirs) au lieu d'une dizaine
  const parties = new Set([corps, tete, brasG, brasD, jambeG, jambeD, coudeG, coudeD, genouG, genouD, pan, capeHaut, capeBas, queue].filter(Boolean));
  for (const partie of parties) compacter(partie, parties);
  for (const m of tete.children) m.receiveShadow = false; // sinon les cheveux zèbrent le visage
  const aura = couleurs.aura === undefined ? null : creerAura(couleurs.aura);
  if (aura) heros.add(aura);

  heros.userData = {
    corps, vrille, tete, brasG, brasD, coudeG, coudeD, jambeG, jambeD, genouG, genouD, pan,
    capeHaut, capeBas, queue, aura, look,
  };
  return heros;
}

// ---------------------------------------------------------------------------
// Détails des looks. Chacun ajoute ses pièces à la tête ou au corps ; ce qui bouge tout seul est
// un groupe rangé dans « articules » et animé par animerDetails().
// ---------------------------------------------------------------------------
const poser = (mesh, x, y, z, rx = 0, ry = 0, rz = 0) => {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  return mesh;
};
const cone = (r, h, couleur, faces = 10) => o.avecContour(new THREE.Mesh(new THREE.ConeGeometry(r, h, faces), o.toon(couleur)), 0.04);
// Couleur pure, qui a l'air de briller même à l'ombre
const brillant = (geo, couleur) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: couleur }));

function etoile(r, epaisseur) {
  const forme = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const rayon = i % 2 ? r * 0.45 : r;
    forme[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rayon, Math.sin(a) * rayon);
  }
  return new THREE.ExtrudeGeometry(forme, { depth: epaisseur, bevelEnabled: false });
}

const DETAILS = {
  oreilles({ tete, couleurs }) {
    for (const cote of [-1, 1]) {
      const oreille = new THREE.Group();
      const dehors = cone(0.21, 0.5, couleurs.cheveux, 4);
      const dedans = cone(0.12, 0.34, couleurs.oreilles, 4);
      oreille.add(dehors, poser(dedans, 0, -0.04, -0.09), poser(cone(0.09, 0.18, couleurs.pointes, 4), 0, 0.2, 0));
      tete.add(poser(oreille, cote * 0.31, 0.68, 0, 0.1, 0, -cote * 0.32));
    }
  },

  queue({ corps, couleurs, articules }) {
    const queue = new THREE.Group();
    for (const [r, z, y, couleur] of [[0.16, 0.16, 0.02, couleurs.cheveux], [0.25, 0.42, 0.12, couleurs.cheveux], [0.27, 0.72, 0.3, couleurs.cheveux], [0.2, 0.98, 0.5, couleurs.pointes]]) {
      queue.add(poser(o.boule(r, couleur), 0, y, z));
    }
    queue.add(poser(cone(0.14, 0.3, couleurs.pointes, 8), 0, 0.68, 1.1, 0.5));
    corps.add(poser(queue, 0, 0.82, 0.22));
    articules.queue = queue;
  },

  // Une sphère ouverte devant, avec une pointe qui retombe derrière
  capuche({ tete, corps, couleurs }) {
    const geo = new THREE.SphereGeometry(0.62, 22, 14, 0, Math.PI * 2, 0.98, Math.PI - 0.98);
    geo.rotateX(-Math.PI / 2);
    const tissu = new THREE.Mesh(geo, o.toon(couleurs.capuche));
    tissu.castShadow = true;
    tete.add(poser(o.avecContour(tissu, 0.05), 0, 0.06, 0.08));
    const bord = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.055, 8, 28), o.toon(couleurs.bande));
    tete.add(poser(bord, 0, 0.06, -0.27));
    tete.add(poser(cone(0.3, 0.6, couleurs.capuche), 0, 0.42, 0.52, 1.05));
    corps.add(poser(o.bloc(1, 0.26, 0.66, couleurs.capuche), 0, 1.72, 0.02));
  },

  masque({ tete, couleurs }) {
    const tissu = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 8, 0, Math.PI * 2, 1.72, 0.95), o.toon(couleurs.masque));
    tete.add(tissu);
    // Deux rubans noués derrière la tête
    for (const cote of [-1, 1]) tete.add(poser(o.bloc(0.12, 0.05, 0.75, couleurs.bande), cote * 0.14, 0.02, 0.98, 0.25, cote * 0.25));
  },

  visiere({ tete, couleurs }) {
    const ecran = new THREE.CylinderGeometry(0.53, 0.53, 0.26, 20, 1, true, Math.PI - 1.15, 2.3);
    tete.add(poser(brillant(ecran, couleurs.verres), 0, 0.02, 0));
    const reflet = new THREE.CylinderGeometry(0.54, 0.54, 0.05, 20, 1, true, Math.PI - 0.9, 0.9);
    tete.add(poser(brillant(reflet, 0xffffff), 0, 0.07, 0));
    const monture = new THREE.TorusGeometry(0.53, 0.035, 6, 30);
    tete.add(poser(new THREE.Mesh(monture, o.toon(couleurs.elastique)), 0, 0.17, 0, Math.PI / 2), poser(new THREE.Mesh(monture, o.toon(couleurs.elastique)), 0, -0.12, 0, Math.PI / 2));
    for (const cote of [-1, 1]) tete.add(poser(o.boule(0.15, couleurs.elastique), cote * 0.5, 0.02, 0.04), poser(brillant(new THREE.SphereGeometry(0.08, 10, 8), couleurs.verres), cote * 0.62, 0.02, 0.04));
  },

  // Circuits lumineux dans le dos, sur les flancs et devant
  circuits({ corps, couleurs }) {
    const trait = (l, h, p) => brillant(new THREE.BoxGeometry(l, h, p), couleurs.circuits);
    for (const z of [-0.27, 0.27]) {
      corps.add(poser(trait(0.06, 0.5, 0.03), -0.2, 1.42, z), poser(trait(0.06, 0.34, 0.03), 0.2, 1.5, z));
      corps.add(poser(trait(0.46, 0.06, 0.03), 0, 1.36, z), poser(trait(0.16, 0.16, 0.04), 0, 1.36, z));
    }
    for (const cote of [-1, 1]) corps.add(poser(trait(0.03, 0.06, 0.5), cote * 0.43, 1.05, 0), poser(trait(0.03, 0.06, 0.56), cote * 0.44, 0.7, 0));
  },

  // Deux pans articulés, pour qu'elle ondule ; ses motifs sont du côté de la caméra
  cape({ corps, couleurs, articules }) {
    const capeHaut = new THREE.Group();
    const capeBas = new THREE.Group();
    capeHaut.add(poser(o.bloc(0.92, 0.62, 0.07, couleurs.cape), 0, -0.3, 0));
    capeBas.add(poser(o.bloc(1.12, 0.62, 0.07, couleurs.cape), 0, -0.3, 0));
    capeBas.add(poser(o.bloc(1.13, 0.1, 0.08, couleurs.bande, false), 0, -0.56, 0));
    capeHaut.add(poser(brillant(etoile(0.24, 0.03), couleurs.motif), 0, -0.34, 0.04));
    for (const [x, y, r] of [[-0.36, -0.12, 0.07], [0.34, -0.2, 0.09], [0.1, -0.34, 0.06], [-0.16, -0.38, 0.08]]) {
      capeBas.add(poser(brillant(etoile(r, 0.02), couleurs.motif), x, y, 0.04));
    }
    capeHaut.add(poser(capeBas, 0, -0.58, 0));
    corps.add(poser(capeHaut, 0, 1.76, 0.34));
    for (const cote of [-1, 1]) corps.add(poser(o.boule(0.1, couleurs.motif), cote * 0.36, 1.74, -0.26)); // fermoirs
    Object.assign(articules, { capeHaut, capeBas });
  },

  cornes({ tete, couleurs }) {
    for (const cote of [-1, 1]) {
      tete.add(poser(cone(0.13, 0.34, couleurs.cornes, 8), cote * 0.36, 0.52, 0, 0, 0, -cote * 0.75));
      tete.add(poser(cone(0.09, 0.36, couleurs.cornes, 8), cote * 0.52, 0.76, 0.02, 0, 0, cote * 0.12));
    }
  },

  // Crête d'écailles, de la tête au bas du dos, et queue pointue
  ecailles({ tete, corps, couleurs, articules }) {
    for (const [y, z, r] of [[0.6, 0.12, 0.13], [0.42, 0.42, 0.14], [0.14, 0.55, 0.12]]) {
      tete.add(poser(cone(r, 0.3, couleurs.cornes, 4), 0, y, z, Math.atan2(z, y)));
    }
    const queue = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const r = 0.2 - i * 0.032;
      queue.add(poser(o.boule(r, couleurs.haut), 0, -0.02 + i * i * 0.03, 0.12 + i * 0.24));
      if (i < 4) queue.add(poser(cone(r * 0.55, 0.2, couleurs.cornes, 4), 0, r + 0.05 + i * i * 0.03, 0.12 + i * 0.24));
    }
    queue.add(poser(cone(0.15, 0.36, couleurs.cornes, 4), 0, 0.58, 1.28, 1.1));
    corps.add(poser(queue, 0, 0.8, 0.24));
    articules.queue = queue;
  },
};

// Halo lumineux derrière le corps (seule la face arrière de la sphère est dessinée), avec des
// flammèches qui montent ; il s'efface vers les bords
function creerAura(couleur) {
  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { couleur: { value: new THREE.Color(couleur) }, temps: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vNormale, vVue, vPos;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          vNormale = normalMatrix * normal;
          vVue = -p.xyz;
          vPos = position;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 couleur;
        uniform float temps;
        varying vec3 vNormale, vVue, vPos;
        void main() {
          float face = abs(dot(normalize(vNormale), normalize(vVue)));
          float lueur = smoothstep(0.05, 0.85, face);
          float flammes = 0.65 + 0.35 * sin(vPos.y * 9.0 - temps * 7.0 + sin(atan(vPos.x, vPos.z) * 5.0) * 1.5);
          gl_FragColor = vec4(couleur, lueur * flammes * 0.85);
          #include <colorspace_fragment>
        }`,
    }),
  );
  aura.scale.set(1.3, 1.9, 1.3);
  aura.position.y = 1.45;
  aura.renderOrder = 2;
  return aura;
}

// Cape, queue et aura réagissent à la vitesse et aux sauts
function animerDetails(u, p, dt, allure, nomPose) {
  const { capeHaut, capeBas, queue, aura } = u;
  const t = p.tempsCourse;
  const vent = nomPose === 'course' ? 0.65 + 0.55 * allure : 0.08;
  const chute = p.auSol === false ? borner(-p.vy * 0.08, -0.35, 0.7) : 0; // se soulève en retombant
  const k = 1 - Math.exp(-9 * dt);
  if (capeHaut) {
    capeHaut.rotation.x += (-vent - chute + Math.sin(t * 0.9) * 0.1 * (0.4 + vent) - capeHaut.rotation.x) * k;
    capeBas.rotation.x += (-vent * 0.35 + Math.sin(t * 0.9 - 1.2) * 0.28 * (0.3 + vent) - capeBas.rotation.x) * k;
    capeHaut.rotation.z += (borner((p.ecart ?? 0) * 0.3, -0.5, 0.5) - capeHaut.rotation.z) * k;
  }
  if (queue) {
    queue.rotation.y = Math.sin(t * (nomPose === 'course' ? 0.5 : 0.25)) * 0.45;
    queue.rotation.x += (chute * 0.8 - 0.1 - queue.rotation.x) * k;
  }
  if (aura) {
    aura.material.uniforms.temps.value += dt;
    const bat = 1 + 0.04 * Math.sin(aura.material.uniforms.temps.value * 4);
    aura.scale.set(1.3 * bat, 1.9 * bat, 1.3 * bat);
  }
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
  animerDetails(u, p, dt, Math.max(elan, borner((vitesse - VITESSE_REFERENCE) / 20, 0, 1)), nomPose);
  u.corps.position.y += (pose.hauteur - HAUTEUR_VENTRE - u.corps.position.y) * k;
}
