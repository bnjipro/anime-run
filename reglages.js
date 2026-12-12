// Anime Run — réglages du joueur : volumes, sensibilité tactile, qualité graphique.
//
// Chaque réglage est gardé dans le navigateur. Les autres fichiers lisent « reglages » et
// s'abonnent avec surReglage() pour appliquer un changement tout de suite.
import { lire, ecrire } from './stockage.js';

// ---------------------------------------------------------------------------
// Réglages possibles
// ---------------------------------------------------------------------------
// densite : pixels réels par pixel CSS au plus ; ombres : finesse de l'ombre portée (0 = aucune) ;
// flocons : part des pétales affichés ; contours : traits noirs du décor (ceux des coureurs et des
// obstacles restent toujours)
export const QUALITES = {
  basse: { densite: 1, ombres: 0, flocons: 0.25, contours: false },
  moyenne: { densite: 1.5, ombres: 512, flocons: 0.6, contours: true },
  haute: { densite: 2, ombres: 1024, flocons: 1, contours: true },
};
// Pixels à parcourir pour déclencher une action, selon la sensibilité (1 = peu → 5 = très sensible)
const SEUILS_GLISSE = [75, 60, 45, 32, 22];

const nombre = (defaut, min, max) => ({
  defaut,
  relire: (texte) => {
    const n = Number(texte);
    return texte !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : defaut;
  },
});
const MODELES = {
  musique: nombre(70, 0, 100),
  effets: nombre(80, 0, 100),
  sensibilite: nombre(3, 1, 5),
  qualite: { defaut: 'auto', relire: (texte) => (texte === 'auto' || Object.hasOwn(QUALITES, texte) ? texte : 'auto') },
};
const cleDe = (nom) => `animeRun.reglage.${nom}`;

export const reglages = {};
for (const [nom, { relire }] of Object.entries(MODELES)) reglages[nom] = relire(lire(cleDe(nom)));

export const seuilGlisse = () => SEUILS_GLISSE[reglages.sensibilite - 1];

const abonnes = [];
export function surReglage(nom, action) {
  abonnes.push({ nom, action });
}

function changer(nom, valeur) {
  reglages[nom] = MODELES[nom].relire(String(valeur));
  ecrire(cleDe(nom), reglages[nom]);
  for (const abonne of abonnes) if (abonne.nom === nom) abonne.action(reglages[nom]);
  afficher();
}

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------
const ecran = document.getElementById('ecranReglages');
const curseurs = ecran.querySelectorAll('input[type="range"]');
const choixQualite = document.getElementById('choixQualite');
const SENSIBILITES = ['Très douce', 'Douce', 'Normale', 'Vive', 'Très vive'];

function afficher() {
  for (const curseur of curseurs) {
    const nom = curseur.name;
    const valeur = reglages[nom];
    curseur.value = valeur;
    const part = (valeur - curseur.min) / (curseur.max - curseur.min);
    curseur.style.setProperty('--rempli', `${part * 100}%`);
    const texte = nom === 'sensibilite' ? SENSIBILITES[valeur - 1] : valeur === 0 ? 'Coupé' : `${valeur} %`;
    curseur.setAttribute('aria-valuetext', texte);
    document.getElementById(`valeur-${nom}`).textContent = texte;
  }
  for (const bouton of choixQualite.children) {
    bouton.setAttribute('aria-pressed', String(bouton.dataset.choix === reglages.qualite));
  }
}

for (const curseur of curseurs) {
  curseur.addEventListener('input', () => changer(curseur.name, curseur.value));
}
for (const bouton of choixQualite.children) {
  bouton.addEventListener('click', () => changer('qualite', bouton.dataset.choix));
}
for (const bouton of document.querySelectorAll('.bouton-reglages')) {
  bouton.addEventListener('click', () => {
    afficher();
    ecran.showModal();
  });
}
document.getElementById('fermerReglages').addEventListener('click', () => ecran.close());
// Le focus ne doit pas rester sur un bouton : Espace et Entrée servent au jeu
ecran.addEventListener('close', () => document.activeElement?.blur());
