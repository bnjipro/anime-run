// Anime Run — course en ligne : salons de 2 à 4 joueurs (Firebase Realtime Database).
//
// Ce fichier s'occupe du réseau (connexion, salon, horloge commune, envois) et de l'écran
// « En ligne ». La course elle-même est dans course.js, qui reçoit nos « liens » (voir demarrer).
//   salons/{CODE}/infos                    piste, graine, état ; écrit par le créateur seulement
//   salons/{CODE}/joueurs/{0..3}           une fiche par joueur, réécrite plusieurs fois par seconde
//   salons/{CODE}/evenements/{manche}/{id} objets lancés
// Les limites de tout ce qui est écrit sont vérifiées par database.rules.json : modifier les deux.
// Cette base ne garde ni null ni liste vide : une clé absente veut dire « rien » (voir lireFiche).
import { firebaseConfig, SDK, PSEUDO_MIN, PSEUDO_MAX, CLE_PSEUDO, avecDelai } from './classement.js';
import { lookEquipe, lookParId, creerPastille } from './boutique.js';
import * as course from './course.js';
import { lire, ecrire } from './stockage.js';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
// Adresse de la base, affichée en haut de la page Realtime Database dans la console Firebase
const ADRESSE_BASE = 'https://anime-run-d81fa-default-rtdb.europe-west1.firebasedatabase.app';
// Offre gratuite : 10 Go reçus par mois et 100 joueurs connectés en même temps. Ici on paie le poids
// des messages, pas leur nombre.
const ENVOIS_PAR_SECONDE = 6;
const JOUEURS_MAX = 4;              // 2 à 4 ; les places vides vont aux rivaux ordi
const JOUEURS_MIN = 2;              // pour pouvoir lancer la course

const DELAI_DEPART = 5;             // secondes entre « Lancer » et le départ, le même pour tous
const SILENCE_MAX = 5;              // secondes sans nouvelles : la course continue sans ce joueur
const ATTENTE_ARRIVEE = 20;         // secondes laissées aux retardataires après le premier
const BATTEMENT = 10;               // secondes entre deux signes de vie dans la salle d'attente
const ABSENCE = 25;                 // secondes sans signe de vie : affiché comme absent
const DUREE_PLACE = 180;            // secondes avant qu'un autre puisse prendre la place d'un absent
const DUREE_SALON = 3600;           // secondes : au-delà, n'importe qui peut supprimer un vieux salon
const CLE_SALONS = 'animeRun.mesSalons'; // codes des salons créés ici et pas encore supprimés
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sans I ni O, trop proches de 1 et 0

// ---------------------------------------------------------------------------
// Connexion
// ---------------------------------------------------------------------------
// ?emulateur : base de test sur cet ordinateur (seulement en local)
const emulateur = location.hostname === 'localhost' && new URLSearchParams(location.search).has('emulateur');
let connexion = null;
let f = null;                       // { base, uid, ...fonctions de la base }

// Le classement reste sur Firestore, avec sa propre application : rien ne change pour lui. La
// connexion anonyme est invisible pour le joueur : elle lui donne un identifiant que les règles
// peuvent vérifier. « Session » : un par onglet.
function connecter() {
  connexion ??= Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-database.js`),
  ]).then(async ([{ initializeApp, getApps }, auth, database]) => {
    let app = getApps().find((a) => a.name === 'salons');
    if (!app) {
      app = initializeApp(firebaseConfig, 'salons');
      const compte = auth.initializeAuth(app, { persistence: auth.browserSessionPersistence });
      if (emulateur) {
        auth.connectAuthEmulator(compte, 'http://127.0.0.1:9099', { disableWarnings: true });
        database.connectDatabaseEmulator(database.getDatabase(app, ADRESSE_BASE), '127.0.0.1', 9000);
      }
    }
    const { user } = await auth.signInAnonymously(auth.getAuth(app));
    f = { ...database, base: database.getDatabase(app, ADRESSE_BASE), uid: user.uid };
  }).catch((erreur) => {
    connexion = null; // on pourra réessayer
    throw erreur;
  });
  return connexion;
}

const refSalon = (code) => f.ref(f.base, `salons/${code}`);
const refInfos = (code) => f.ref(f.base, `salons/${code}/infos`);
const refJoueur = (code, place) => f.ref(f.base, `salons/${code}/joueurs/${place}`);
const refEvenements = (code) => f.ref(f.base, `salons/${code}/evenements`);

const refuse = (erreur) => /permission.denied/i.test(`${erreur.code} ${erreur.message}`);

// Remet ce que la base n'a pas gardé : course.js attend toujours les mêmes clés
const lireCoureur = (c) => ({ ...c, a: c.a ?? null });
const lireFiche = (fiche) => ({
  ...fiche,
  etat: fiche.etat ? lireCoureur(fiche.etat) : null,
  robots: Object.values(fiche.robots ?? {}).map(lireCoureur),
});

// Erreur à montrer telle quelle au joueur
class Refus extends Error {}

function messageErreur(erreur) {
  if (erreur instanceof Refus) return erreur.message;
  console.warn('En ligne :', erreur);
  if (!navigator.onLine) return "Pas d'internet. Réessaie plus tard !";
  if (refuse(erreur) || ['auth/configuration-not-found', 'auth/operation-not-allowed', 'auth/admin-restricted-operation'].includes(erreur.code)) {
    return "Le mode en ligne n'est pas encore activé.";
  }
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
  uid: f.uid, pseudo, look: lookEquipe().id, vu: f.serverTimestamp(), manche: 0, pret: true,
});

// Pas de transaction : les règles refusent déjà d'écrire sur le salon ou la place d'un autre. Si
// quelqu'un nous devance, on recommence.
const ESSAIS = 4;

async function creer(pseudo) {
  for (let essai = 1; ; essai++) {
    const code = Array.from({ length: 4 }, () => LETTRES[Math.floor(Math.random() * LETTRES.length)]).join('');
    try {
      await f.set(refInfos(code), {
        createur: f.uid, actif: f.serverTimestamp(), etat: 'attente', manche: 0, graine: 0, piste: course.pisteChoisie(), places: '',
      });
    } catch (erreur) {
      if (!refuse(erreur) || essai === ESSAIS) throw erreur;
      await supprimerSiPerime(code).catch(() => {}); // code déjà pris, peut-être par un vieux salon
      continue;
    }
    retenirSalon(code);
    await f.set(refJoueur(code, 0), nouvelleFiche(pseudo)); // après : les règles vérifient que le salon existe
    return { code, place: 0 };
  }
}

async function rejoindre(code, pseudo) {
  for (let essai = 1; ; essai++) {
    const [s, joueurs] = await Promise.all([
      f.get(refInfos(code)),
      f.get(f.ref(f.base, `salons/${code}/joueurs`)),
    ]);
    if (!s.exists()) throw new Refus(`Aucun salon « ${code} ». Vérifie le code !`);
    const infos = s.val();
    if (infos.etat !== 'attente') {
      if (infos.createur !== f.uid) throw new Refus('La course est déjà partie. Réessaie à la fin !');
      // Le créateur a rechargé la page en pleine course : lui seul peut rouvrir le salon. Les autres
      // finissent leur course, puis le retrouvent dans la salle d'attente.
      await f.set(refInfos(code), { ...infos, etat: 'attente', places: '', actif: f.serverTimestamp() });
    }
    const fiches = joueurs.val() ?? {};
    const limite = Date.now() - DUREE_PLACE * 1000;
    const places = Array.from({ length: JOUEURS_MAX }, (_, i) => i);
    const place = places.find((i) => fiches[i]?.uid === f.uid) // page rechargée : on retrouve sa place
      ?? places.find((i) => !fiches[i])
      // Jamais celle du créateur : il est souvent absent un moment, le temps d'envoyer le code
      ?? places.find((i) => fiches[i].uid !== infos.createur && (fiches[i].absent || fiches[i].vu < limite));
    if (place === undefined) throw new Refus('Ce salon est complet.');
    try {
      await f.set(refJoueur(code, place), nouvelleFiche(pseudo));
      return { code, place };
    } catch (erreur) {
      if (!refuse(erreur) || essai === ESSAIS) throw erreur;
    }
  }
}

// Rend une place obtenue trop tard, sauf si on l'occupe de nouveau après un autre essai
async function rendrePlace({ code, place }) {
  if (salon?.code !== code) await f.remove(refJoueur(code, place));
}

// Nos fiches sont refusées : absents un moment, un autre a pris notre place. On en reprend une.
async function reprendrePlace(ici) {
  let nouvelle;
  try {
    nouvelle = await rejoindre(ici.code, ici.pseudo);
  } catch (erreur) {
    if (salon !== ici) return;
    if (erreur instanceof Refus) sortir(erreur.message);
    else if (refuse(erreur)) sortir('Tu as été absent trop longtemps.');
    return;                         // connexion coupée : on réessaiera au prochain envoi
  }
  if (salon !== ici) {              // parti entre-temps
    await rendrePlace(nouvelle).catch(() => {});
    deconnecter();
    return;
  }
  for (const arreter of ici.ecoutes) arreter();
  f.onDisconnect(f.child(refJoueur(ici.code, ici.place), 'absent')).cancel().catch(() => {});
  entrer(nouvelle, ici.pseudo);
}

// Entrée dans la salle d'attente : on écoute le salon et les fiches des autres, pas la nôtre
function entrer({ code, place }, pseudo) {
  const ici = {
    code, place, pseudo, look: lookEquipe(),
    donnees: null,
    fiches: {},                     // place → { ...fiche, recu: quand, par notre horloge }
    manche: 0, pret: true,
    partie: null,                   // course en cours ou podium : { depart, places, finie… }
    ferme: '',                      // pourquoi on ne pourra pas revenir dans la salle d'attente
    ecoutes: [], ecouteEvenements: null,
    enVol: false, envoye: -Infinity, confirme: -Infinity, aEnvoyer: false, refus: 0,
    ecritures: 0,                   // changements du salon pas encore confirmés par le serveur
    ecartHorloge: Date.now() / 1000 - maintenant(), precision: Infinity,
    decalage: 0,                    // ms entre l'heure de l'appareil et celle du serveur, estimé par Firebase
    connexions: 0,                  // une mesure de l'horloge à cheval sur deux connexions ne vaut rien
  };
  salon = ici;
  const vivant = (action) => (...args) => { if (salon === ici) action(...args); };
  const panne = vivant((erreur) => fermer(messageErreur(erreur)));
  ici.ecoutes.push(f.onValue(refInfos(code), vivant((d) => recevoirSalon(d.val())), panne));
  for (let i = 0; i < JOUEURS_MAX; i++) {
    if (i !== place) ici.ecoutes.push(f.onValue(refJoueur(code, i), vivant((d) => recevoirFiche(i, d.val())), panne));
  }
  // Première estimation de l'heure du serveur, en attendant notre propre mesure (voir reglerHorloge)
  const estimerHorloge = () => { ici.ecartHorloge = (Date.now() + ici.decalage) / 1000 - maintenant(); };
  ici.ecoutes.push(f.onValue(f.ref(f.base, '.info/serverTimeOffset'), vivant((d) => {
    ici.decalage = d.val() ?? 0;
    if (ici.precision === Infinity) estimerHorloge();
  })));
  // À chaque (re)connexion, on demande au serveur de nous marquer absents si elle se coupe : onglet
  // fermé, téléphone en veille… Notre prochaine fiche efface cette marque.
  ici.ecoutes.push(f.onValue(f.ref(f.base, '.info/connected'), vivant((d) => {
    if (!d.val()) return;
    f.onDisconnect(f.child(refJoueur(code, place), 'absent')).set(true).catch((erreur) => console.warn('En ligne :', erreur));
    // maintenant() a pu s'arrêter pendant la veille du téléphone : on remesure l'horloge
    ici.connexions++;
    ici.precision = Infinity;
    estimerHorloge();
    ici.aEnvoyer = true;
  })));
  ici.aEnvoyer = true;              // règle l'horloge à la prochaine seconde
  afficher();
}

function recevoirSalon(donnees) {
  if (!donnees) {
    fermer('Le créateur a fermé le salon.');
    return;
  }
  salon.donnees = donnees;
  // Chez le créateur, « actif » est d'abord une estimation : on attend l'heure exacte du serveur,
  // la même pour tous
  // Encore en course alors que le créateur a rouvert le salon et relancé : on finit la nôtre
  if (donnees.etat === 'course' && !salon.ecritures && donnees.manche > salon.manche && !enPartie()) {
    salon.manche = donnees.manche;
    const places = [...donnees.places].map(Number);
    if (places.includes(salon.place) && salon.pret) demarrer({ ...donnees, places });
  }
  afficher();
}

// Réservé au créateur : change les infos du salon, en gardant les autres
async function modifierSalon(changements) {
  const ici = salon;
  ici.ecritures++;
  try {
    await f.set(refInfos(ici.code), { ...ici.donnees, ...changements, actif: f.serverTimestamp() });
  } finally {
    ici.ecritures--;
    if (salon === ici) recevoirSalon(ici.donnees); // confirmé : l'heure est maintenant exacte
  }
}

function recevoirFiche(place, donnees) {
  const connu = salon.fiches[place];
  if (!donnees) {
    delete salon.fiches[place];
    if (connu && enPartie()) course.retirerJoueur(place);
    afficher();
    return;
  }
  const fiche = lireFiche(donnees);
  // Le premier message peut dater (joueur absent depuis longtemps) : on se fie à l'heure du serveur
  const age = connu ? 0 : Math.max(0, heureServeur() - fiche.vu / 1000);
  salon.fiches[place] = { ...fiche, recu: maintenant() - age };
  if (enPartie() && fiche.manche === salon.manche && fiche.etat && !fiche.absent && salon.partie.places.includes(place)) {
    salon.partie.vus[place] = maintenant();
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
  f.remove(ferme ? refSalon(ancien.code) : refJoueur(ancien.code, ancien.place))
    .then(() => { if (ferme) oublierSalon(ancien.code); })
    .catch((erreur) => console.warn('En ligne :', erreur)) // sinon, le ménage s'en chargera
    .then(deconnecter);
  afficher(message);
}

// Libère une des 100 connexions de l'offre gratuite, si on n'en a plus besoin
function deconnecter() {
  if (f && !salon && !occupe) f.goOffline(f.base);
}

// Ménage. Un salon resté ouvert (onglet fermé d'un coup, batterie vide…) ne peut être supprimé par un
// autre onglet qu'après une heure : on retient donc ceux créés sur cet appareil, pour y revenir plus tard.
const mesSalons = () => lire(CLE_SALONS).split(',').filter(Boolean);
const retenirSalon = (code) => ecrire(CLE_SALONS, [...new Set([...mesSalons(), code])].join(','));
const oublierSalon = (code) => ecrire(CLE_SALONS, mesSalons().filter((c) => c !== code).join(','));

async function supprimerSiPerime(code) {
  const infos = (await f.get(refInfos(code))).val();
  const limite = Date.now() - (DUREE_SALON + 60) * 1000; // marge : nos horloges diffèrent
  if (infos && infos.actif >= limite) return;
  if (infos) await f.remove(refSalon(code));
  oublierSalon(code);
}

const supprimerVieuxSalons = () => Promise.all(mesSalons().filter((c) => c !== salon?.code).map(supprimerSiPerime));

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
  const { connexions } = ici;
  ici.enVol = true;
  ici.envoye = avant;
  ici.aEnvoyer = false;
  try {
    await f.set(refJoueur(ici.code, ici.place), {
      uid: f.uid, pseudo: ici.pseudo, look: ici.look.id, vu: f.serverTimestamp(),
      manche: ici.manche, pret: ici.pret, etat: etat?.moi ?? null, robots: etat?.robots ?? [],
    });
    ici.refus = 0;
    if (partie && etat?.fini) partie.finiEnvoye = true;
    // En pleine course, seulement si on vient de se reconnecter
    if (!partie || ici.precision === Infinity || maintenant() + ici.ecartHorloge < partie.depart - 1) {
      await reglerHorloge(ici, avant, maintenant(), connexions);
    }
  } catch (erreur) {
    console.warn('En ligne : envoi', erreur);
    ici.aEnvoyer = true;
    // Deux refus de suite : notre place a été prise. Pendant une course, on attend d'en être sorti.
    if (refuse(erreur)) ici.refus++;
    if (salon === ici && ici.refus >= 2 && !ici.partie) await reprendrePlace(ici);
  } finally {
    ici.enVol = false;
    ici.confirme = maintenant();
  }
}

setInterval(() => {
  if (!salon || enPartie()) return; // pendant la course, voir chaqueImage
  if (salon.aEnvoyer || maintenant() - salon.envoye > BATTEMENT) envoyer();
  afficherJoueurs(); // quelqu'un a pu devenir absent
}, 1000);

// Horloge commune : on relit l'heure que le serveur vient d'écrire dans notre fiche. Plus l'aller-retour
// était court, plus la mesure est juste : on garde la meilleure.
async function reglerHorloge(ici, avant, apres, connexions) {
  if (apres - avant >= ici.precision) return;
  const vu = (await f.get(f.child(refJoueur(ici.code, ici.place), 'vu'))).val();
  if (!vu || connexions !== ici.connexions) return; // reconnectés pendant la mesure : on la refera
  ici.precision = apres - avant;
  ici.ecartHorloge = vu / 1000 - (avant + apres) / 2;
}
const heureServeur = () => maintenant() + salon.ecartHorloge;

// ---------------------------------------------------------------------------
// Course
// ---------------------------------------------------------------------------
const enPartie = () => salon?.partie != null && !salon.partie.finie;
let lancerCourse = null;            // fourni par jeu.js

const estLa = (fiche) => !fiche.absent && maintenant() - fiche.recu < ABSENCE;

async function lancer() {
  const places = [salon.place, ...Object.keys(salon.fiches).map(Number)
    .filter((p) => salon.fiches[p].pret && estLa(salon.fiches[p]))].sort();
  if (!suisCreateur() || places.length < JOUEURS_MIN) return;
  ui.lancer.disabled = true;
  try {
    await avecDelai(modifierSalon({
      etat: 'course', manche: salon.donnees.manche + 1, graine: Math.floor(Math.random() * 2 ** 31), places: places.join(''),
    }));
  } catch (erreur) {
    afficher(messageErreur(erreur));
  }
}

function demarrer({ graine, piste, places, actif }) {
  const ici = salon;
  const depart = actif / 1000 + DELAI_DEPART;
  const partie = { depart, places, finie: false, debut: maintenant(), vus: {}, muets: new Set(), image: maintenant(), finiEnvoye: false, dernierEtat: null };
  ici.partie = partie;
  ici.pret = false;

  const refManche = f.child(refEvenements(ici.code), String(ici.manche));
  ici.ecouteEvenements = f.onChildAdded(refManche, (d) => {
    const evenement = d.val();
    const par = Number(evenement.par);
    if (salon === ici && enPartie() && par !== ici.place) {
      course.recevoirEvenement({ ...evenement, par, cibles: Object.values(evenement.cibles ?? {}) });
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
      f.set(f.push(refManche), { ...evenement, par: String(ici.place) })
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
  // Petite pause après chaque confirmation : les règles refusent deux fiches en moins de 50 ms
  if (t - salon.envoye >= (calme ? 1 : 1 / ENVOIS_PAR_SECONDE) && t - salon.confirme > 0.06) envoyer();

  // Envoi bloqué : c'est nous qui avons perdu internet, les autres n'ont pas quitté
  const coupe = salon.enVol && t - salon.envoye > 3;
  if (coupe) course.signalerCoupure();
  for (const place of partie.places) {
    if (place === salon.place) continue;
    // Seules comptent les fiches de cette course : un joueur revenu dans la salle d'attente en envoie aussi
    const dernier = Math.max(partie.vus[place] ?? 0, partie.debut);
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
  if (suisCreateur()) {
    f.remove(refEvenements(salon.code)).catch((erreur) => console.warn('En ligne :', erreur));
    changerSalon({ etat: 'attente', places: '' });
  }
  ouvrir();
}

function changerSalon(changements) {
  modifierSalon(changements).catch((erreur) => afficher(messageErreur(erreur)));
}

function choisirPiste(piste) {
  if (suisCreateur() && salon.donnees.etat === 'attente') changerSalon({ piste });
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
  let entre = false;
  const tentative = connecter().then(() => {
    f.goOnline(f.base);
    return action(pseudo);
  });
  try {
    const place = await avecDelai(tentative);
    if (ui.ecran.open) {
      entrer(place, pseudo);
      entre = true;
    }
    supprimerVieuxSalons().catch((erreur) => console.warn('En ligne : ménage', erreur));
  } catch (erreur) {
    message = messageErreur(erreur);
  }
  occupe = false;
  afficher(message);
  // Code erroné, salon complet, réponse trop tardive ou écran fermé. On attend la fin de la tentative :
  // coupée en route, son écriture repartirait à la prochaine connexion.
  if (!entre) tentative.then(rendrePlace).catch(() => {}).then(deconnecter);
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
