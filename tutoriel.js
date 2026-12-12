// Anime Run — tutoriel : à la toute première partie, le joueur essaie chaque geste sur une piste
// vide, puis la partie démarre. jeu.js signale les actions réussies avec signaler().
import { lire, ecrire } from './stockage.js';

// « action » : ce que jeu.js signale ; « fois » : combien de fois il faut le faire
const ETAPES = [
  { action: 'couloir', fois: 2, texte: 'Change de couloir', touches: ['←', '→'], geste: 'horizontal' },
  { action: 'saut', fois: 1, texte: 'Saute par-dessus les barrières', touches: ['Espace'], geste: 'haut' },
  { action: 'dash', fois: 1, texte: 'Lance un Dash pour foncer', touches: ['Maj'], geste: 'bas' },
];
const PAUSE = 900; // ms entre deux étapes, le temps de voir le geste réussi
const CLE = 'animeRun.tutoriel';

const ui = {
  boite: document.getElementById('tutoriel'),
  texte: document.getElementById('texteTutoriel'),
  touches: document.getElementById('touchesTutoriel'),
  geste: document.getElementById('gesteTutoriel'),
  points: document.getElementById('pointsTutoriel'),
  passer: document.getElementById('passerTutoriel'),
};

let etape = -1;                     // -1 : pas de tutoriel en cours
let reste = 0;
let suite = null;                   // ce qu'on lance à la fin
let minuterie = null;

export const tutorielActif = () => etape >= 0;
export const tutorielAFaire = () => lire(CLE) !== 'vu';
export const oublierTutoriel = () => ecrire(CLE, '');

export function lancerTutoriel(aLaFin) {
  suite = aLaFin;
  etape = 0;
  ui.points.replaceChildren(...ETAPES.map(() => document.createElement('span')));
  ui.boite.hidden = false;
  afficher();
}

function afficher() {
  const { texte, touches, geste, fois } = ETAPES[etape];
  reste = fois;
  ui.texte.textContent = texte;
  ui.touches.replaceChildren(...touches.map((nom) => {
    const touche = document.createElement('kbd');
    touche.textContent = nom;
    return touche;
  }));
  ui.geste.dataset.geste = geste;
  ui.boite.classList.remove('reussi');
  [...ui.points.children].forEach((point, i) => point.classList.toggle('fait', i < etape));
}

export function signaler(action) {
  if (!tutorielActif() || reste === 0 || ETAPES[etape].action !== action) return;
  reste--;
  if (reste > 0) return;
  ui.texte.textContent = etape === ETAPES.length - 1 ? 'À toi de jouer !' : 'Bien joué !';
  ui.boite.classList.add('reussi');
  ui.points.children[etape].classList.add('fait');
  minuterie = setTimeout(() => {
    if (etape < ETAPES.length - 1) {
      etape++;
      afficher();
    } else terminer();
  }, PAUSE);
}

// Range le tutoriel sans rien lancer (retour au menu)
export function fermerTutoriel() {
  clearTimeout(minuterie);
  etape = -1;
  ui.boite.hidden = true;
}

export function terminer() {
  if (!tutorielActif()) return;
  fermerTutoriel();
  ecrire(CLE, 'vu');
  suite();
}

ui.passer.addEventListener('click', () => {
  ui.passer.blur();
  terminer();
});
