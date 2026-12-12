// Anime Run — classement en ligne (Firebase Firestore).
//
// Le SDK est chargé depuis le CDN de Google à la première utilisation seulement : sans
// internet, le jeu démarre et se joue normalement, et le classement affiche un message.
// Les règles de sécurité de la base sont dans firestore.rules (à coller dans la console).

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
// Ces valeurs sont publiques par nature : ce sont les règles qui protègent les données.
const firebaseConfig = {
  apiKey: 'COLLE_TA_CLE_ICI', // console Firebase → Paramètres du projet → Général → Vos applications
  authDomain: 'anime-run-d81fa.firebaseapp.com',
  projectId: 'anime-run-d81fa',
  storageBucket: 'anime-run-d81fa.firebasestorage.app',
  messagingSenderId: '54335510947',
  appId: '1:54335510947:web:a64543261d4e91abf56216',
};

const SDK = 'https://www.gstatic.com/firebasejs/12.7.0';
const COLLECTION = 'scores';
const TAILLE_CLASSEMENT = 10;
const DELAI_MAX = 8000;             // ms avant d'abandonner une opération
const PSEUDO_MIN = 3;               // mêmes limites que dans firestore.rules
const PSEUDO_MAX = 12;
const SCORE_MAX = 100000;
const CLE_PSEUDO = 'animeRun.pseudo';
const CLE_MES_SCORES = 'animeRun.mesScores'; // identifiants des scores envoyés d'ici
const NB_MES_SCORES = 50;

// ---------------------------------------------------------------------------
// Stockage dans le navigateur
// ---------------------------------------------------------------------------
function lire(cle) {
  try {
    return localStorage.getItem(cle) ?? '';
  } catch {
    return ''; // stockage indisponible
  }
}

function ecrire(cle, valeur) {
  try {
    localStorage.setItem(cle, valeur);
  } catch {
    /* tant pis */
  }
}

const mesScores = new Set(lire(CLE_MES_SCORES).split(',').filter(Boolean));

function retenirMonScore(id) {
  mesScores.add(id);
  ecrire(CLE_MES_SCORES, [...mesScores].slice(-NB_MES_SCORES).join(','));
}

// ---------------------------------------------------------------------------
// Accès à Firestore
// ---------------------------------------------------------------------------
let connexion = null;

// Version « lite » du SDK : plus légère, et hors ligne elle signale une erreur
// (la version complète attendrait le retour du réseau sans rien dire).
function connecter() {
  connexion ??= Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-firestore-lite.js`),
  ]).then(([{ initializeApp }, firestore]) => {
    const base = firestore.getFirestore(initializeApp(firebaseConfig));
    return { ...firestore, scores: firestore.collection(base, COLLECTION) };
  }).catch((erreur) => {
    connexion = null; // on pourra réessayer
    throw erreur;
  });
  return connexion;
}

function avecDelai(promesse) {
  let minuterie;
  const delai = new Promise((_, rejeter) => {
    minuterie = setTimeout(() => rejeter(new Error('Délai dépassé')), DELAI_MAX);
  });
  return Promise.race([promesse, delai]).finally(() => clearTimeout(minuterie));
}

async function lireClassement() {
  const { scores, query, orderBy, limit, getDocs } = await connecter();
  const resultat = await getDocs(query(scores, orderBy('score', 'desc'), limit(TAILLE_CLASSEMENT)));
  return resultat.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function enregistrer(envoi, pseudo) {
  const { scores, doc, setDoc, getDoc, serverTimestamp } = await connecter();
  // L'identifiant est choisi une seule fois par partie : si une réponse s'est perdue en
  // route, réessayer ne peut pas créer de doublon.
  envoi.ref ??= doc(scores);
  try {
    await setDoc(envoi.ref, {
      pseudo,
      score: envoi.score,
      pieces: envoi.pieces,
      date: serverTimestamp(),
    });
  } catch (erreur) {
    // Refusé : peut-être parce que l'essai précédent avait en fait réussi
    const dejaLa = erreur.code === 'permission-denied' && (await getDoc(envoi.ref)).exists();
    if (!dejaLa) throw erreur;
  }
}

function messageErreur(erreur, action) {
  console.warn('Classement :', erreur);
  return navigator.onLine
    ? `${action} Réessaie plus tard !`
    : `Pas d'internet. ${action}`;
}

// ---------------------------------------------------------------------------
// Envoi du score (écran Game Over)
// ---------------------------------------------------------------------------
const ui = {
  formulaire: document.getElementById('formulaireScore'),
  pseudo: document.getElementById('pseudo'),
  envoyer: document.getElementById('envoyerScore'),
  messageEnvoi: document.getElementById('messageEnvoi'),
  classement: document.getElementById('ecranClassement'),
  liste: document.getElementById('listeClassement'),
  messageClassement: document.getElementById('messageClassement'),
  fermer: document.getElementById('fermerClassement'),
};

let envoiActuel = null; // { score, pieces, ref } de la partie qui vient de finir

function afficherEnvoi(message, bloque) {
  ui.messageEnvoi.textContent = message;
  ui.pseudo.disabled = bloque;
  ui.envoyer.disabled = bloque;
}

// Appelé par jeu.js à chaque Game Over
export function preparerEnvoi({ score, pieces }) {
  envoiActuel = { score, pieces, ref: null };
  ui.pseudo.value = lire(CLE_PSEUDO);
  afficherEnvoi('', false);
}

ui.pseudo.addEventListener('input', () => { ui.messageEnvoi.textContent = ''; });
ui.formulaire.addEventListener('submit', async (e) => {
  e.preventDefault();
  const envoi = envoiActuel;
  if (!envoi || ui.envoyer.disabled) return;

  const pseudo = ui.pseudo.value.trim();
  if ([...pseudo].length < PSEUDO_MIN || pseudo.length > PSEUDO_MAX) {
    afficherEnvoi(`Ton pseudo doit faire de ${PSEUDO_MIN} à ${PSEUDO_MAX} caractères.`, false);
    ui.pseudo.focus();
    return;
  }
  if (envoi.score > SCORE_MAX) {
    afficherEnvoi('Score trop grand pour le classement !', true);
    return;
  }

  ecrire(CLE_PSEUDO, pseudo);
  ui.pseudo.value = pseudo;
  afficherEnvoi('Envoi…', true);
  let message;
  let reussi = false;
  try {
    await avecDelai(enregistrer(envoi, pseudo));
    retenirMonScore(envoi.ref.id);
    message = 'Score envoyé !';
    reussi = true;
  } catch (erreur) {
    message = messageErreur(erreur, "Ton score n'est pas parti.");
  }
  // Une nouvelle partie a pu se terminer entre-temps : ne pas toucher à son formulaire
  if (envoi === envoiActuel) afficherEnvoi(message, reussi);
});

// ---------------------------------------------------------------------------
// Panneau du classement
// ---------------------------------------------------------------------------
export function classementOuvert() {
  return ui.classement.open;
}

// textContent partout : les pseudos sont écrits par des inconnus
function creerLigne({ id, pseudo, score, pieces }, rang) {
  const ligne = document.createElement('li');
  if (mesScores.has(id)) {
    ligne.className = 'moi';
    ligne.setAttribute('aria-current', 'true');
  }
  for (const [classe, texte] of [
    ['rang', ['🥇', '🥈', '🥉'][rang] ?? rang + 1],
    ['nom', pseudo],
    ['pieces', pieces],
    ['points', score],
  ]) {
    const case_ = document.createElement('span');
    case_.className = classe;
    case_.textContent = texte;
    ligne.append(case_);
  }
  return ligne;
}

let derniereDemande = 0;

async function ouvrirClassement() {
  const demande = ++derniereDemande;
  ui.liste.replaceChildren();
  ui.messageClassement.textContent = 'Chargement…';
  if (!ui.classement.open) ui.classement.showModal();
  let lignes = [];
  let message;
  try {
    lignes = await avecDelai(lireClassement());
    message = lignes.length ? '' : 'Aucun score pour le moment. À toi de jouer !';
  } catch (erreur) {
    message = messageErreur(erreur, 'Classement indisponible.');
  }
  if (demande !== derniereDemande) return; // fermé puis rouvert pendant le chargement
  ui.liste.replaceChildren(...lignes.map(creerLigne));
  ui.messageClassement.textContent = message;
}

for (const bouton of document.querySelectorAll('.bouton-classement')) {
  bouton.addEventListener('click', ouvrirClassement);
}
ui.fermer.addEventListener('click', () => ui.classement.close());
// Le navigateur rend le focus au bouton « Classement » : on l'enlève pour qu'Espace et
// Entrée relancent la partie au lieu de rouvrir le panneau.
ui.classement.addEventListener('close', () => document.activeElement?.blur());
