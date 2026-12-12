// Anime Run — missions du jour : 3 petits défis qui remplissent la tirelire.
//
// Le tirage dépend seulement de la date : recharger la page ne change pas les missions, et tout
// le monde a les mêmes. Le jeu signale ce qui se passe avec progresser() et atteindre().
import { remplirTirelire } from './boutique.js';
import { lire, ecrire } from './stockage.js';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
// Chaque jour : une mission de chaque groupe. « type » : l'événement suivi ; « but » : le nombre à
// atteindre ; « prix » : pièces gagnées. « d'un coup » se compte sur une seule partie.
const GROUPES = [
  [
    { id: 'pieces100', type: 'pieces', but: 100, prix: 40, texte: 'Ramasse 100 pièces' },
    { id: 'pieces200', type: 'pieces', but: 200, prix: 80, texte: 'Ramasse 200 pièces' },
    { id: 'partie40', type: 'piecesPartie', but: 40, prix: 60, texte: "Ramasse 40 pièces d'un coup" },
    { id: 'bonus5', type: 'bonus', but: 5, prix: 50, texte: 'Attrape 5 bonus' },
  ],
  [
    { id: 'premier', type: 'victoire', but: 1, prix: 80, texte: 'Finis 1er en Course' },
    { id: 'podium2', type: 'podium', but: 2, prix: 60, texte: 'Monte 2 fois sur le podium' },
    { id: 'courses3', type: 'course', but: 3, prix: 60, texte: 'Termine 3 courses' },
    { id: 'objets5', type: 'objet', but: 5, prix: 50, texte: 'Utilise 5 objets en Course' },
    { id: 'ville', type: 'piste-ville', but: 1, prix: 40, texte: 'Termine une course en Ville néon' },
    { id: 'plage', type: 'piste-plage', but: 1, prix: 40, texte: 'Termine une course à la Plage' },
  ],
  [
    { id: 'score1500', type: 'score', but: 1500, prix: 60, texte: 'Fais 1500 points en Infini' },
    { id: 'score3000', type: 'score', but: 3000, prix: 100, texte: 'Fais 3000 points en Infini' },
    { id: 'metres5000', type: 'metres', but: 5000, prix: 70, texte: 'Cours 5000 m en Infini' },
    { id: 'sauts60', type: 'saut', but: 60, prix: 40, texte: 'Saute 60 fois' },
    { id: 'dash6', type: 'dash', but: 6, prix: 50, texte: 'Lance 6 Dash' },
  ],
];
const CLE = 'animeRun.missions';
const DUREE_ANNONCE = 3200; // ms

// ---------------------------------------------------------------------------
// Tirage et sauvegarde
// ---------------------------------------------------------------------------
function aujourdhui() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Petit hachage (FNV-1a) : des jours voisins donnent des tirages sans rapport
function hacher(texte) {
  let h = 2166136261;
  for (const c of texte) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

const tirer = (jour) => GROUPES.map((groupe, i) => groupe[hacher(`${jour}/${i}`) % groupe.length]);

let jour = '';
let missions = [];
let progres = {};                   // id → avancement ; plafonné au but
let aSauver = false;

// Reprend l'avancement enregistré, ou repart de zéro si la date a changé
function charger() {
  if (aSauver) sauver();
  jour = aujourdhui();
  missions = tirer(jour);
  progres = {};
  try {
    const garde = JSON.parse(lire(CLE) || '{}');
    if (garde?.jour === jour) {
      for (const { id, but } of missions) progres[id] = Math.min(but, Number(garde.progres?.[id]) || 0);
    }
  } catch {
    /* sauvegarde illisible : on repart de zéro */
  }
}

function sauver() {
  aSauver = false;
  ecrire(CLE, JSON.stringify({ jour, progres }));
}

// ---------------------------------------------------------------------------
// Suivi pendant le jeu
// ---------------------------------------------------------------------------
let sons = null;

function avancer(type, calcul) {
  for (const mission of missions) {
    const avant = progres[mission.id] ?? 0;
    if (mission.type !== type || avant >= mission.but) continue;
    const apres = Math.min(mission.but, calcul(avant));
    if (apres === avant) continue;
    progres[mission.id] = apres;
    aSauver = true; // écrit en fin de partie : pas à chaque pièce
    if (apres >= mission.but) reussir(mission);
  }
}

export const progresser = (type, nombre = 1) => avancer(type, (avant) => avant + nombre);
export const atteindre = (type, valeur) => avancer(type, (avant) => Math.max(avant, valeur));

function reussir(mission) {
  sauver();
  remplirTirelire(mission.prix);
  sons?.mission();
  annoncer(`✅ ${mission.texte} : +${mission.prix} pièces`);
}

// À chaque début et fin de partie : sauvegarde, et nouvelles missions si la date a changé
export function faireLePoint() {
  charger();
  afficher();
}

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------
const ui = {
  annonce: document.getElementById('annonce'),
  ecran: document.getElementById('ecranMissions'),
  liste: document.getElementById('listeMissions'),
  bouton: document.getElementById('boutonMissions'),
  compte: document.getElementById('compteMissions'),
  fermer: document.getElementById('fermerMissions'),
};

const aAnnoncer = [];
function annoncer(texte) {
  aAnnoncer.push(texte);
  if (aAnnoncer.length === 1) annonceSuivante();
}

function annonceSuivante() {
  ui.annonce.hidden = aAnnoncer.length === 0;
  if (!aAnnoncer.length) return;
  ui.annonce.textContent = aAnnoncer[0];
  ui.annonce.classList.remove('entre');
  void ui.annonce.offsetWidth; // relance l'animation
  ui.annonce.classList.add('entre');
  setTimeout(() => {
    aAnnoncer.shift();
    annonceSuivante();
  }, DUREE_ANNONCE);
}

function element(balise, classe, texte = '') {
  const e = document.createElement(balise);
  e.className = classe;
  e.textContent = texte;
  return e;
}

function afficher() {
  const faites = missions.filter(({ id, but }) => (progres[id] ?? 0) >= but).length;
  ui.compte.textContent = `${faites}/${missions.length}`;
  ui.bouton.classList.toggle('fini', faites === missions.length);
  ui.liste.replaceChildren(...missions.map(({ id, but, prix, texte }) => {
    const fait = Math.floor(progres[id] ?? 0);
    const ligne = element('li', fait >= but ? 'faite' : '');
    const jauge = element('span', 'jauge');
    const remplissage = element('span', '');
    remplissage.style.transform = `scaleX(${fait / but})`;
    jauge.append(remplissage);
    const gain = element('span', 'gain');
    gain.append(element('span', 'icone-piece'), element('b', '', fait >= but ? '✓' : `+${prix}`));
    const milieu = element('div', 'avancement');
    milieu.append(element('span', 'texte', texte), jauge);
    ligne.append(milieu, element('span', 'nombre', `${fait}/${but}`), gain);
    return ligne;
  }));
}

ui.bouton.addEventListener('click', () => {
  faireLePoint();
  ui.ecran.showModal();
});
ui.fermer.addEventListener('click', () => ui.ecran.close());
ui.ecran.addEventListener('close', () => document.activeElement?.blur());
// Page fermée ou mise de côté en pleine partie : ne rien perdre
document.addEventListener('visibilitychange', () => { if (document.hidden && aSauver) sauver(); });
window.addEventListener('pagehide', () => { if (aSauver) sauver(); });

export function installerMissions(effets) {
  sons = effets;
  faireLePoint();
}

// Accès pour le débogage dans la console : __jeu.missions
export const debogageMissions = { get jour() { return jour; }, get liste() { return missions; }, get progres() { return progres; }, tirer, progresser, atteindre };
