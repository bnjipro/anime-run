// Anime Run — tirelire et boutique de personnages.
//
// Les looks ne changent que les couleurs du héros : aucun effet sur les règles du jeu.
// Tout est gardé dans le navigateur (tirelire, looks achetés, look équipé).
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
// Le premier look est gratuit et sert de look par défaut. Les « id » sont enregistrés dans
// le navigateur des joueurs : ne pas les renommer.
const LOOKS = [
  {
    id: 'vague', nom: 'Vague Turquoise', prix: 0,
    couleurs: {
      cheveux: 0xff7a1a, haut: 0x22c9c0, bande: 0xffffff, short: 0xff8a1f, pois: 0xfff3c4,
      echarpe: 0xff2d55, tongs: 0x2f6bff, elastique: 0x2f6bff, verres: 0x7fe9ff,
    },
  },
  {
    id: 'sorbet', nom: 'Sorbet Cerise', prix: 100,
    couleurs: {
      cheveux: 0xff6fa8, haut: 0xfff1f5, bande: 0xff4f7b, short: 0xd81e5b, pois: 0xffffff,
      echarpe: 0x7be0b0, tongs: 0x7be0b0, elastique: 0xd81e5b, verres: 0xffd0e2,
    },
  },
  {
    id: 'jungle', nom: 'Jungle Citron', prix: 250,
    couleurs: {
      cheveux: 0x2fa84f, haut: 0xffe14f, bande: 0x1f6b3a, short: 0x1f6b3a, pois: 0xffe14f,
      echarpe: 0xff8a1f, tongs: 0x8a4b2a, elastique: 0xff8a1f, verres: 0xd6ff7a,
    },
  },
  {
    id: 'orage', nom: 'Orage Violet', prix: 500,
    couleurs: {
      cheveux: 0x6ea8ff, haut: 0x4b2a8c, bande: 0xffe14f, short: 0x2a2355, pois: 0x9fe8ff,
      echarpe: 0xffe14f, tongs: 0xffe14f, elastique: 0x9fe8ff, verres: 0xc9a6ff,
    },
  },
  {
    id: 'eclipse', nom: 'Éclipse Dorée', prix: 1000,
    couleurs: {
      cheveux: 0xf4f1ff, haut: 0x2b2b3d, bande: 0xffc83d, short: 0xffc83d, pois: 0x2b2b3d,
      echarpe: 0x9b1b3f, tongs: 0x2b2b3d, elastique: 0xffc83d, verres: 0xff5a3c,
    },
  },
];
const VITESSE_APERCU = 0.9;         // rotation de l'aperçu, en radians par seconde
const CLE_TIRELIRE = 'animeRun.tirelire';
const CLE_ACHETES = 'animeRun.looksAchetes';
const CLE_EQUIPE = 'animeRun.lookEquipe';

// ---------------------------------------------------------------------------
// Stockage : relu à chaque fois (le jeu peut être ouvert dans deux onglets). Si le
// navigateur le refuse, « memoire » prend le relais jusqu'à la fermeture de la page.
// ---------------------------------------------------------------------------
const memoire = {};

function lire(cle) {
  if (cle in memoire) return memoire[cle];
  try {
    return localStorage.getItem(cle) ?? '';
  } catch {
    return '';
  }
}

function ecrire(cle, valeur) {
  try {
    localStorage.setItem(cle, valeur);
    delete memoire[cle];
  } catch {
    memoire[cle] = String(valeur);
  }
}

function tirelire() {
  const n = Math.floor(Number(lire(CLE_TIRELIRE)));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const estAchete = (look) => look.prix === 0 || lire(CLE_ACHETES).split(',').includes(look.id);

function lookEquipe() {
  const look = LOOKS.find((l) => l.id === lire(CLE_EQUIPE));
  return look && estAchete(look) ? look : LOOKS[0];
}

export const couleursEquipees = () => lookEquipe().couleurs;

// Appelé par jeu.js à chaque Game Over
export function remplirTirelire(pieces) {
  ecrire(CLE_TIRELIRE, tirelire() + pieces);
  afficherTirelire();
}

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------
const ui = {
  boutique: document.getElementById('ecranBoutique'),
  soldes: document.querySelectorAll('.solde'),
  apercu: document.getElementById('apercuLook'),
  nom: document.getElementById('nomLook'),
  looks: document.getElementById('listeLooks'),
  action: document.getElementById('actionLook'),
  fermer: document.getElementById('fermerBoutique'),
};

let choisi = lookEquipe(); // look montré dans l'aperçu
let heros = null;          // { creer, colorer, equiper } fournis par jeu.js

export function boutiqueOuverte() {
  return ui.boutique.open;
}

function afficherTirelire() {
  for (const solde of ui.soldes) solde.textContent = tirelire();
}

const enCss = (couleur) => `#${couleur.toString(16).padStart(6, '0')}`;

// Une vignette par look : trois bandes de couleur (cheveux, écharpe, tenue) et son prix
const vignettes = LOOKS.map((look) => {
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = 'vignette';
  const { cheveux, echarpe, haut, short } = look.couleurs;
  const pastille = document.createElement('span');
  pastille.className = 'pastille';
  pastille.style.background = `linear-gradient(${enCss(cheveux)} 35%, ${enCss(echarpe)} 35% 50%, `
    + `${enCss(haut)} 50% 78%, ${enCss(short)} 78%)`;
  const etat = document.createElement('span');
  bouton.append(pastille, etat);
  bouton.addEventListener('click', () => {
    choisi = look;
    afficherBoutique();
  });
  ui.looks.append(bouton);
  return { look, bouton, etat };
});

function afficherBoutique() {
  afficherTirelire();
  const equipe = lookEquipe();
  for (const { look, bouton, etat } of vignettes) {
    etat.textContent = look === equipe ? '✓' : estAchete(look) ? 'À toi' : look.prix;
    const detail = look === equipe ? 'équipé' : estAchete(look) ? 'acheté' : `${look.prix} pièces`;
    bouton.setAttribute('aria-label', `${look.nom}, ${detail}`);
    bouton.setAttribute('aria-pressed', String(look === choisi));
  }
  ui.nom.textContent = choisi.nom;
  const manque = choisi.prix - tirelire();
  if (choisi === equipe) ui.action.textContent = 'Équipé ✓';
  else if (estAchete(choisi)) ui.action.textContent = 'Équiper';
  else if (manque > 0) ui.action.textContent = `Encore ${manque} pièce${manque > 1 ? 's' : ''}`;
  else ui.action.textContent = `Acheter (${choisi.prix} pièces)`;
  ui.action.disabled = choisi === equipe || (!estAchete(choisi) && manque > 0);
  if (apercu) heros.colorer(apercu.modele, choisi.couleurs);
}

ui.action.addEventListener('click', () => {
  if (estAchete(choisi)) {
    ecrire(CLE_EQUIPE, choisi.id);
    heros.equiper(choisi.couleurs);
  } else if (tirelire() >= choisi.prix) {
    ecrire(CLE_TIRELIRE, tirelire() - choisi.prix);
    ecrire(CLE_ACHETES, [lire(CLE_ACHETES), choisi.id].filter(Boolean).join(','));
  }
  afficherBoutique();
});

// ---------------------------------------------------------------------------
// Aperçu 3D : petit rendu séparé, créé à la première ouverture et animé seulement
// quand la boutique est ouverte
// ---------------------------------------------------------------------------
let apercu = null;

function creerApercu() {
  const rendu = new THREE.WebGLRenderer({ canvas: ui.apercu, antialias: true, alpha: true });
  rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a6ac0, 1.5));
  const lumiere = new THREE.DirectionalLight(0xfff0dd, 2.1);
  lumiere.position.set(3, 5, 6);
  scene.add(lumiere);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
  camera.position.set(0, 2, 6.4);
  camera.lookAt(0, 1.42, 0);
  const modele = heros.creer();
  modele.rotation.y = Math.PI - 0.5; // le héros regarde vers -z : on le montre d'abord de face
  scene.add(modele);
  apercu = { rendu, scene, camera, modele, avant: 0 };
}

function animerApercu(maintenant) {
  const { rendu, scene, camera, modele } = apercu;
  const dt = Math.min((maintenant - apercu.avant) / 1000, 0.05);
  apercu.avant = maintenant;
  modele.rotation.y += dt * VITESSE_APERCU;

  const l = ui.apercu.clientWidth;
  const h = ui.apercu.clientHeight;
  const taille = `${l}x${h}`;
  if (l && h && taille !== apercu.taille) { // ouverture, ou téléphone tourné
    apercu.taille = taille;
    rendu.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
  }
  rendu.render(scene, camera);
}

function ouvrirBoutique() {
  if (ui.boutique.open) return;
  choisi = lookEquipe();
  try {
    if (!apercu) creerApercu();
  } catch (erreur) {
    console.warn('Aperçu 3D indisponible :', erreur); // la boutique marche quand même
  }
  afficherBoutique();
  ui.boutique.showModal();
  apercu?.rendu.setAnimationLoop(animerApercu);
}

// Appelé une fois par jeu.js, quand le héros existe
export function installerBoutique(fonctionsHeros) {
  heros = fonctionsHeros;
  for (const bouton of document.querySelectorAll('.bouton-boutique')) {
    bouton.addEventListener('click', ouvrirBoutique);
  }
}
ui.fermer.addEventListener('click', () => ui.boutique.close());
// Comme pour le classement : Espace et Entrée doivent relancer la partie ensuite
ui.boutique.addEventListener('close', () => {
  apercu?.rendu.setAnimationLoop(null);
  document.activeElement?.blur();
});
afficherTirelire();
