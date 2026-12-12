// Anime Run — course en ligne : salons de 2 à 4 joueurs (Firebase Firestore).
//
// Ce fichier s'occupe du réseau (connexion, salon, horloge commune, envois) et de l'écran
// « En ligne ». La course elle-même est dans course.js, qui reçoit nos « liens » (voir demarrer).
//   salons/{CODE}                 piste, graine, état ; écrit par le créateur seulement
//   salons/{CODE}/joueurs/{0..3}  une fiche par joueur, réécrite plusieurs fois par seconde
//   salons/{CODE}/evenements      objets lancés
// Les limites de tout ce qui est écrit sont vérifiées par firestore.rules : modifier les deux.
import { firebaseConfig, SDK, PSEUDO_MIN, PSEUDO_MAX, CLE_PSEUDO, avecDelai } from './classement.js';
import { lookEquipe, lookParId, creerPastille } from './boutique.js';
import * as course from './course.js';
import { lire, ecrire } from './stockage.js';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
// Quota gratuit de Firestore : 20 000 écritures et 50 000 lectures par jour. À 4 envois par seconde,
// une course coûte environ 380 écritures par joueur, et chacune est lue par tous les autres.
const ENVOIS_PAR_SECONDE = 4;       // 2 : deux fois plus de courses par jour, mais moins précis
const JOUEURS_MAX = 4;              // 2 à 4 ; les places vides vont aux rivaux ordi
const JOUEURS_MIN = 2;              // pour pouvoir lancer la course

const DELAI_DEPART = 5;             // secondes entre « Lancer » et le départ, le même pour tous
const SILENCE_MAX = 5;              // secondes sans nouvelles : la course continue sans ce joueur
const ATTENTE_ARRIVEE = 20;         // secondes laissées aux retardataires après le premier
const BATTEMENT = 10;               // secondes entre deux signes de vie dans la salle d'attente
const ABSENCE = 25;                 // secondes sans signe de vie : affiché comme absent
const DUREE_PLACE = 180;            // secondes avant qu'un autre puisse prendre la place d'un absent
const DUREE_SALON = 3600;           // secondes : au-delà, n'importe qui peut supprimer un vieux salon
const VIEUX_SALONS = 3;             // salons périmés supprimés à chaque ouverture de l'écran
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sans I ni O, trop proches de 1 et 0

// ---------------------------------------------------------------------------
// Connexion
// ---------------------------------------------------------------------------
// ?emulateur : base de test sur cet ordinateur (seulement en local)
const emulateur = location.hostname === 'localhost' && new URLSearchParams(location.search).has('emulateur');
let connexion = null;
let f = null;                       // { base, uid, ...fonctions de Firestore }

// SDK complet (classement.js se contente de la version « lite ») : il écoute en direct. Application
// séparée, pour ne rien changer au classement. La connexion anonyme est invisible pour le joueur :
// elle lui donne un identifiant que les règles peuvent vérifier. « Session » : un par onglet.
function connecter() {
  connexion ??= Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]).then(async ([{ initializeApp, getApps }, auth, firestore]) => {
    let app = getApps().find((a) => a.name === 'salons');
    if (!app) {
      app = initializeApp(firebaseConfig, 'salons');
      const compte = auth.initializeAuth(app, { persistence: auth.browserSessionPersistence });
      if (emulateur) {
        auth.connectAuthEmulator(compte, 'http://127.0.0.1:9099', { disableWarnings: true });
        firestore.connectFirestoreEmulator(firestore.getFirestore(app), '127.0.0.1', 8080);
      }
    }
    const { user } = await auth.signInAnonymously(auth.getAuth(app));
    f = { ...firestore, base: firestore.getFirestore(app), uid: user.uid };
  }).catch((erreur) => {
    connexion = null; // on pourra réessayer
    throw erreur;
  });
  return connexion;
}

const refSalon = (code) => f.doc(f.base, 'salons', code);
const refJoueur = (code, place) => f.doc(f.base, 'salons', code, 'joueurs', String(place));
const refEvenements = (code) => f.collection(f.base, 'salons', code, 'evenements');

// Erreur à montrer telle quelle au joueur
class Refus extends Error {}

function messageErreur(erreur) {
  if (erreur instanceof Refus) return erreur.message;
  console.warn('En ligne :', erreur);
  if (!navigator.onLine) return "Pas d'internet. Réessaie plus tard !";
  if (['auth/configuration-not-found', 'auth/operation-not-allowed', 'auth/admin-restricted-operation', 'permission-denied'].includes(erreur.code)) {
    return "Le mode en ligne n'est pas encore activé.";
  }
  if (erreur.code === 'resource-exhausted') return 'Trop de courses aujourd\'hui ! Reviens demain.';
  return 'Connexion impossible. Réessaie plus tard !';
}

// ---------------------------------------------------------------------------
// Salon
// ---------------------------------------------------------------------------
// { code, place, pseudo, look, donnees, fiches, manche, pret, enCourse… } ou null
let salon = null;
const maintenant = () => performance.now() / 1000;
const suisCreateur = () => salon?.donnees?.createur === f.uid;

const nouvelleFiche = (pseudo) => ({
  uid: f.uid, pseudo, look: lookEquipe().id, vu: f.serverTimestamp(), manche: 0, pret: true, etat: null, robots: [],
});

// Pas de transaction : les règles refusent déjà d'écrire sur le salon ou la place d'un autre. Si
// quelqu'un nous devance, on recommence.
const ESSAIS = 4;

async function creer(pseudo) {
  for (let essai = 1; ; essai++) {
    const code = Array.from({ length: 4 }, () => LETTRES[Math.floor(Math.random() * LETTRES.length)]).join('');
    try {
      await f.setDoc(refSalon(code), {
        createur: f.uid, actif: f.serverTimestamp(), etat: 'attente', manche: 0, graine: 0, piste: course.pisteChoisie(), places: [],
      });
    } catch (erreur) {
      if (erreur.code !== 'permission-denied' || essai === ESSAIS) throw erreur;
      continue; // code déjà pris
    }
    await f.setDoc(refJoueur(code, 0), nouvelleFiche(pseudo)); // après : les règles vérifient que le salon existe
    return { code, place: 0 };
  }
}

async function rejoindre(code, pseudo) {
  for (let essai = 1; ; essai++) {
    const [s, joueurs] = await Promise.all([
      f.getDocFromServer(refSalon(code)),
      f.getDocsFromServer(f.collection(f.base, 'salons', code, 'joueurs')),
    ]);
    if (!s.exists()) throw new Refus(`Aucun salon « ${code} ». Vérifie le code !`);
    if (s.data().etat !== 'attente') throw new Refus('La course est déjà partie. Réessaie à la fin !');
    const fiches = Object.fromEntries(joueurs.docs.map((d) => [d.id, d.data()]));
    const limite = Date.now() / 1000 - DUREE_PLACE;
    const places = Array.from({ length: JOUEURS_MAX }, (_, i) => i);
    const place = places.find((i) => fiches[i]?.uid === f.uid) // page rechargée : on retrouve sa place
      ?? places.find((i) => !fiches[i] || fiches[i].vu.seconds < limite);
    if (place === undefined) throw new Refus('Ce salon est complet.');
    try {
      await f.setDoc(refJoueur(code, place), nouvelleFiche(pseudo));
      return { code, place };
    } catch (erreur) {
      if (erreur.code !== 'permission-denied' || essai === ESSAIS) throw erreur;
    }
  }
}

// Entrée dans la salle d'attente : on écoute le salon et les fiches des autres. Pas la nôtre :
// chaque changement serait compté comme une lecture.
function entrer({ code, place }, pseudo) {
  const ici = {
    code, place, pseudo, look: lookEquipe(),
    donnees: null,
    fiches: {},                     // place → { ...fiche, recu: quand, par notre horloge }
    manche: 0, pret: true,
    partie: null,                   // course en cours ou podium : { depart, places, finie… }
    ferme: '',                      // pourquoi on ne pourra pas revenir dans la salle d'attente
    ecoutes: [], ecouteEvenements: null,
    enVol: false, envoye: -Infinity, aEnvoyer: false, refus: 0,
    ecartHorloge: 0, precision: Infinity,
  };
  salon = ici;
  const vivant = (action) => (...args) => { if (salon === ici) action(...args); };
  const panne = vivant((erreur) => fermer(messageErreur(erreur)));
  ici.ecoutes.push(f.onSnapshot(refSalon(code), vivant((d) => recevoirSalon(d)), panne));
  for (let i = 0; i < JOUEURS_MAX; i++) {
    if (i !== place) ici.ecoutes.push(f.onSnapshot(refJoueur(code, i), vivant((d) => recevoirFiche(i, d)), panne));
  }
  ici.aEnvoyer = true;              // règle l'horloge à la prochaine seconde
  afficher();
}

function recevoirSalon(document) {
  if (!document.exists()) {
    if (!document.metadata.fromCache) fermer('Le créateur a fermé le salon.');
    return;
  }
  const donnees = document.data();
  salon.donnees = donnees;
  // « actif » est l'heure du serveur au lancement : vide tant qu'il ne l'a pas confirmée
  if (donnees.etat === 'course' && donnees.actif && donnees.manche > salon.manche) {
    salon.manche = donnees.manche;
    if (donnees.places.includes(salon.place) && salon.pret) demarrer(donnees);
  }
  afficher();
}

function recevoirFiche(place, document) {
  const connu = salon.fiches[place];
  if (!document.exists()) {
    delete salon.fiches[place];
    if (connu && enPartie()) course.retirerJoueur(place);
    afficher();
    return;
  }
  const fiche = document.data();
  // Le premier message peut dater (joueur absent depuis longtemps) : on se fie à l'heure du serveur
  const age = connu || !fiche.vu ? 0 : Math.max(0, heureServeur() - fiche.vu.toMillis() / 1000);
  salon.fiches[place] = { ...fiche, recu: maintenant() - age };
  if (enPartie() && fiche.manche === salon.manche && fiche.etat && salon.partie.places.includes(place)) {
    course.recevoirEtat(place, fiche.etat, fiche.robots);
  }
  if (!enPartie()) afficher();
}

// Le salon n'est plus là. Une course commencée se termine quand même : on le dira après le podium.
function fermer(message) {
  if (salon.partie) salon.ferme = message;
  else sortir(message);
}

// Quitter le salon. Le créateur le ferme, sauf si une course est en cours chez les autres.
function sortir(message = '') {
  const ancien = salon;
  if (!ancien) return;
  salon = null;
  for (const arreter of ancien.ecoutes) arreter();
  ancien.ecouteEvenements?.();
  const ferme = ancien.donnees?.createur === f.uid && ancien.donnees.etat === 'attente';
  (ferme ? supprimerSalon(ancien.code) : f.deleteDoc(refJoueur(ancien.code, ancien.place)))
    .catch((erreur) => console.warn('En ligne :', erreur)); // sinon, le ménage s'en chargera
  afficher(message);
}

async function supprimerSalon(code) {
  const [joueurs, evenements] = await Promise.all([
    f.getDocs(f.collection(f.base, 'salons', code, 'joueurs')),
    f.getDocs(refEvenements(code)),
  ]);
  // Le salon en dernier : tant qu'il existe, on peut encore retrouver ce qu'il contient
  const refs = [...evenements.docs, ...joueurs.docs].map((d) => d.ref).concat(refSalon(code));
  while (refs.length) {
    const lot = f.writeBatch(f.base);
    for (const ref of refs.splice(0, 100)) lot.delete(ref);
    await lot.commit();
  }
}

async function supprimerVieuxSalons() {
  const limite = f.Timestamp.fromMillis(Date.now() - (DUREE_SALON + 60) * 1000); // marge : nos horloges diffèrent
  const vieux = await f.getDocs(f.query(f.collection(f.base, 'salons'), f.where('actif', '<', limite), f.limit(VIEUX_SALONS)));
  for (const d of vieux.docs) await supprimerSalon(d.id);
}

// ---------------------------------------------------------------------------
// Envois : toute notre fiche d'un coup. Jamais deux envois en même temps : après une coupure, on
// n'envoie que la situation actuelle, pas tout le retard.
// ---------------------------------------------------------------------------
async function envoyer() {
  const ici = salon;
  if (!ici || ici.enVol) return;
  const { partie } = ici;
  const etat = enPartie() ? course.monEtat() : partie?.dernierEtat;
  const avant = maintenant();
  ici.enVol = true;
  ici.envoye = avant;
  ici.aEnvoyer = false;
  try {
    await f.setDoc(refJoueur(ici.code, ici.place), {
      uid: f.uid, pseudo: ici.pseudo, look: ici.look.id, vu: f.serverTimestamp(),
      manche: ici.manche, pret: ici.pret, etat: etat?.moi ?? null, robots: etat?.robots ?? [],
    });
    ici.refus = 0;
    if (partie && etat?.fini) partie.finiEnvoye = true;
    if (!partie) await reglerHorloge(ici, avant, maintenant());
  } catch (erreur) {
    console.warn('En ligne : envoi', erreur);
    ici.aEnvoyer = true;
    // Refus répétés : absents si longtemps que la place a été reprise, ou le salon supprimé
    if (salon === ici && ++ici.refus >= 4 && !ici.partie) sortir('Tu as été absent trop longtemps.');
  } finally {
    ici.enVol = false;
  }
}

setInterval(() => {
  if (!salon || enPartie()) return; // pendant la course, voir chaqueImage
  if (salon.aEnvoyer || maintenant() - salon.envoye > BATTEMENT) envoyer();
  afficherJoueurs(); // quelqu'un a pu devenir absent
}, 1000);

// Horloge commune : on relit l'heure que le serveur vient d'écrire dans notre fiche. Plus l'aller-retour
// était court, plus la mesure est juste : on garde la meilleure.
async function reglerHorloge(ici, avant, apres) {
  if (apres - avant >= ici.precision) return;
  const { vu } = (await f.getDocFromServer(refJoueur(ici.code, ici.place))).data();
  ici.precision = apres - avant;
  ici.ecartHorloge = vu.toMillis() / 1000 - (avant + apres) / 2;
}
const heureServeur = () => (salon.precision < Infinity ? maintenant() + salon.ecartHorloge : Date.now() / 1000);

// ---------------------------------------------------------------------------
// Course
// ---------------------------------------------------------------------------
const enPartie = () => salon?.partie != null && !salon.partie.finie;
let lancerCourse = null;            // fourni par jeu.js

const estLa = (fiche) => maintenant() - fiche.recu < ABSENCE;

async function lancer() {
  const places = [salon.place, ...Object.keys(salon.fiches).map(Number)
    .filter((p) => salon.fiches[p].pret && estLa(salon.fiches[p]))].sort();
  if (!suisCreateur() || places.length < JOUEURS_MIN) return;
  ui.lancer.disabled = true;
  try {
    await avecDelai(f.updateDoc(refSalon(salon.code), {
      etat: 'course', manche: f.increment(1), graine: Math.floor(Math.random() * 2 ** 31), places, actif: f.serverTimestamp(),
    }));
  } catch (erreur) {
    afficher(messageErreur(erreur));
  }
}

function demarrer({ graine, piste, places, actif }) {
  const ici = salon;
  const depart = actif.toMillis() / 1000 + DELAI_DEPART;
  const partie = { depart, places, finie: false, debut: maintenant(), muets: new Set(), image: maintenant(), finiEnvoye: false, dernierEtat: null };
  ici.partie = partie;
  ici.pret = false;

  const evenements = f.query(refEvenements(ici.code), f.where('manche', '==', ici.manche));
  ici.ecouteEvenements = f.onSnapshot(evenements, (liste) => {
    for (const { type, doc } of liste.docChanges()) {
      if (type !== 'added') continue;
      const evenement = doc.data();
      if (salon === ici && enPartie() && evenement.par !== ici.place) course.recevoirEvenement(evenement);
    }
  }, (erreur) => console.warn('En ligne :', erreur));

  ui.ecran.close();
  lancerCourse({
    graine, piste,
    attenteArrivee: ATTENTE_ARRIVEE,
    joueurs: places.map((place) => {
      const moi = place === ici.place;
      const fiche = ici.fiches[place];
      return {
        place, moi,
        nom: moi ? ici.pseudo : fiche?.pseudo ?? `Joueur ${place + 1}`,
        look: moi ? ici.look : lookParId(fiche?.look),
      };
    }),
    temps: () => maintenant() + ici.ecartHorloge - depart,
    chaqueImage,
    emettre: (evenement) => {
      f.addDoc(refEvenements(ici.code), { ...evenement, par: ici.place, manche: ici.manche, date: f.serverTimestamp() })
        .catch((erreur) => console.warn('En ligne : objet perdu', erreur));
    },
    terminer: finirPartie,
    quitter: () => { finirPartie(); sortir(); },
    revenir,
  });
}

// Appelé par course.js à chaque image de la course
function chaqueImage() {
  if (!enPartie()) return;
  const { partie } = salon;
  const t = maintenant();
  // Onglet resté caché : on laisse aux messages des autres le temps d'arriver avant de les croire partis
  if (t - partie.image > 1) partie.debut = t;
  partie.image = t;
  // Avant le départ, ou une fois l'arrivée annoncée, un signe de vie par seconde suffit
  const calme = t + salon.ecartHorloge < partie.depart - 0.3 || (partie.finiEnvoye && course.monEtat().fini);
  if (t - salon.envoye >= (calme ? 1 : 1 / ENVOIS_PAR_SECONDE)) envoyer();

  // Envoi bloqué : c'est nous qui avons perdu internet, les autres n'ont pas quitté
  const coupe = salon.enVol && t - salon.envoye > 3;
  if (coupe) course.signalerCoupure();
  for (const place of partie.places) {
    if (place === salon.place) continue;
    const dernier = Math.max(salon.fiches[place]?.recu ?? 0, partie.debut);
    if (t - dernier < SILENCE_MAX) partie.muets.delete(place);
    else if (!partie.muets.has(place)) {
      partie.muets.add(place);
      course.retirerJoueur(place, coupe);
    }
  }
}

function finirPartie() {
  if (!salon?.partie) return;
  salon.partie.dernierEtat = course.monEtat(); // nos derniers temps d'arrivée, à envoyer encore une fois
  salon.partie.finie = true;
  salon.ecouteEvenements?.();
  salon.ecouteEvenements = null;
  salon.aEnvoyer = true;
}

// Après le podium : retour dans la salle d'attente. Le créateur rouvre le salon.
function revenir() {
  const { ferme } = salon;
  salon.partie = null;
  if (ferme) { // pendant qu'on courait
    sortir();
    ouvrir();
    afficher(ferme);
    return;
  }
  salon.pret = true;
  salon.look = lookEquipe();
  salon.aEnvoyer = true;
  if (suisCreateur()) rouvrir(salon.code);
  ouvrir();
}

function rouvrir(code) {
  f.updateDoc(refSalon(code), { etat: 'attente', places: [], actif: f.serverTimestamp() })
    .catch((erreur) => afficher(messageErreur(erreur)));
}

function choisirPiste(piste) {
  if (!suisCreateur() || salon.donnees.etat !== 'attente') return;
  f.updateDoc(refSalon(salon.code), { piste, actif: f.serverTimestamp() })
    .catch((erreur) => afficher(messageErreur(erreur)));
}

// ---------------------------------------------------------------------------
// Écran « En ligne »
// ---------------------------------------------------------------------------
const ui = Object.fromEntries(Object.entries({
  ecran: 'ecranEnLigne', bouton: 'boutonEnLigne', entree: 'entreeSalon', pseudo: 'pseudoEnLigne', creer: 'creerSalon',
  formulaire: 'formulaireCode', code: 'codeSalon', rejoindre: 'rejoindreSalon', message: 'messageEnLigne',
  attente: 'salleAttente', codeAffiche: 'codeAffiche', joueurs: 'joueursSalon', pistes: 'pisteSalon',
  lancer: 'lancerSalon', quitter: 'quitterSalon', fermer: 'fermerEnLigne',
}).map(([nom, id]) => [nom, document.getElementById(id)]));

let occupe = false;                 // connexion, création ou entrée en cours

function afficher(message = '') {
  ui.entree.hidden = salon !== null;
  ui.attente.hidden = salon === null;
  ui.creer.disabled = ui.rejoindre.disabled = ui.pseudo.disabled = ui.code.disabled = occupe;
  ui.message.textContent = message;
  ui.message.dataset.auto = message ? '' : 'oui'; // ne pas effacer une erreur avec les conseils
  if (!salon) return;
  ui.codeAffiche.textContent = salon.code;
  const { donnees } = salon;
  course.cocher(ui.pistes, donnees?.piste);
  for (const carte of ui.pistes.children) carte.disabled = !suisCreateur() || donnees.etat !== 'attente';
  afficherJoueurs();
}

function afficherJoueurs() {
  if (!ui.ecran.open || !salon) return;
  const moi = { pseudo: salon.pseudo, look: salon.look.id, pret: true, uid: f.uid, recu: maintenant() };
  const fiches = Array.from({ length: JOUEURS_MAX }, (_, i) => (i === salon.place ? moi : salon.fiches[i]));
  ui.joueurs.replaceChildren(...fiches.map((fiche) => creerLigne(fiche, fiche === moi)));

  const prets = fiches.filter((j) => j?.pret && estLa(j)).length;
  const { donnees } = salon;
  const enCours = donnees?.etat === 'course';
  ui.lancer.hidden = !suisCreateur();
  ui.lancer.disabled = enCours || prets < JOUEURS_MIN;
  if (!ui.message.dataset.auto) return;
  const createurLa = fiches.some((j) => j && j.uid === donnees?.createur && estLa(j));
  ui.message.textContent = !donnees ? '' : !createurLa ? 'Le créateur est parti. Crée un nouveau salon !'
    : suisCreateur() ? (prets < JOUEURS_MIN ? 'Donne ce code à tes amis !' : '')
      : enCours ? 'On attend que le créateur revienne…' : 'Le créateur va lancer la course…';
}

// textContent partout : les pseudos sont écrits par des inconnus
function creerLigne(fiche, estMoi) {
  const ligne = document.createElement('li');
  const nom = document.createElement('b');
  const detail = document.createElement('small');
  if (!fiche) {
    ligne.className = 'libre';
    const robot = document.createElement('span');
    robot.className = 'pastille';
    robot.textContent = '🤖';
    nom.textContent = 'Place libre';
    detail.textContent = 'ou rival ordi';
    ligne.append(robot, nom, detail);
    return ligne;
  }
  const look = lookParId(fiche.look);
  ligne.classList.toggle('moi', estMoi);
  ligne.classList.toggle('absent', !estLa(fiche));
  nom.textContent = fiche.pseudo;
  const couronne = fiche.uid === salon.donnees?.createur ? '👑 ' : '';
  detail.textContent = couronne + (!estLa(fiche) ? 'Absent' : fiche.pret ? look.nom : 'Encore en course');
  ligne.append(creerPastille(look), nom, detail);
  return ligne;
}

function ouvrir() {
  if (!salon) ui.pseudo.value = lire(CLE_PSEUDO);
  if (!ui.ecran.open) ui.ecran.showModal();
  if (salon) ui.ecran.focus(); // et non « Quitter » : Entrée ferait partir
  afficher();
}

// Créer ou rejoindre : mêmes vérifications, puis entrée dans la salle d'attente
async function tenter(action) {
  if (occupe) return;
  const pseudo = ui.pseudo.value.trim();
  if ([...pseudo].length < PSEUDO_MIN || pseudo.length > PSEUDO_MAX) {
    afficher(`Ton pseudo doit faire de ${PSEUDO_MIN} à ${PSEUDO_MAX} caractères.`);
    ui.pseudo.focus();
    return;
  }
  ecrire(CLE_PSEUDO, pseudo);
  occupe = true;
  afficher('Connexion…');
  let message = '';
  let abandon = false;
  const tentative = connecter().then(() => action(pseudo));
  // Réponse arrivée trop tard, ou écran fermé entre-temps : on rend la place
  tentative.then(({ code, place }) => { if (abandon) f.deleteDoc(refJoueur(code, place)).catch(() => {}); }, () => {});
  try {
    const place = await avecDelai(tentative);
    if (ui.ecran.open) entrer(place, pseudo);
    else f.deleteDoc(refJoueur(place.code, place.place)).catch(() => {});
    supprimerVieuxSalons().catch((erreur) => console.warn('En ligne : ménage', erreur));
  } catch (erreur) {
    abandon = true;
    message = messageErreur(erreur);
  }
  occupe = false;
  afficher(message);
}

// Appelé une fois par jeu.js, quand tout est prêt
export function installerMulti(outils) {
  lancerCourse = outils.demarrer;
  course.remplirCartesPistes(ui.pistes, choisirPiste);
  ui.bouton.addEventListener('click', ouvrir);
  ui.creer.addEventListener('click', () => tenter(creer));
  ui.formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = ui.code.value.trim().toUpperCase();
    if (new RegExp(`^[${LETTRES}]{4}$`).test(code)) tenter((pseudo) => rejoindre(code, pseudo));
    else afficher('Le code fait 4 lettres (jamais I ni O).');
  });
  ui.lancer.addEventListener('click', lancer);
  ui.quitter.addEventListener('click', () => sortir());
  ui.fermer.addEventListener('click', () => ui.ecran.close());
  // Échap ne doit pas faire quitter le salon par erreur
  ui.ecran.addEventListener('cancel', (e) => { if (salon) e.preventDefault(); });
  ui.ecran.addEventListener('close', () => {
    document.activeElement?.blur();
    if (salon && !enPartie()) sortir();
  });
}

// Accès pour le débogage dans la console : __jeu.multi
export const debogageMulti = {
  get salon() { return salon; },
  get uid() { return f?.uid; },
  supprimerVieuxSalons: () => supprimerVieuxSalons(),
};
