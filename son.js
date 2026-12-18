// Anime Run — sons et musique, entièrement synthétisés avec la Web Audio API
// (aucun fichier audio à charger).
//
// Les navigateurs n'autorisent le son qu'après une action du joueur :
// appeler activer() dans un gestionnaire de touche ou de clic. preparer() crée le
// contexte (en veille) dès le chargement, car son ouverture bloque la page ~0,1 s.

import { reglages, surReglage } from './reglages.js';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------
const VOLUME_GENERAL = 0.6;
const VOLUME_EFFETS = 0.95;
const VOLUME_MUSIQUE = 0.375;
const TEMPO = 150;                       // battements par minute
const CLE_MUET = 'animeRun.muet';
// Ces volumes sont ceux des curseurs au maximum (voir reglages.js)
const volumeEffets = () => VOLUME_EFFETS * (reglages.effets / 100) ** 1.5; // l'oreille n'est pas linéaire
const volumeMusique = () => VOLUME_MUSIQUE * (reglages.musique / 100) ** 1.5;

// ---------------------------------------------------------------------------
// Contexte audio et bus de mixage (créés au chargement, réveillés au premier geste)
// ---------------------------------------------------------------------------
let ctx = null;
let general = null;
let busEffets = null;
let busMusique = null;
let bruitBlanc = null;
let muet = lireMuet();

function lireMuet() {
  try {
    return localStorage.getItem(CLE_MUET) === '1';
  } catch {
    return false;
  }
}

export function preparer() {
  if (ctx) return;
  const Contexte = window.AudioContext || window.webkitAudioContext;
  if (!Contexte) return; // navigateur sans Web Audio : le jeu reste muet
  ctx = new Contexte();
  general = ctx.createGain();
  general.gain.value = muet ? 0 : VOLUME_GENERAL;
  // Un compresseur léger évite la saturation quand plusieurs sons se superposent
  const compresseur = ctx.createDynamicsCompressor();
  compresseur.threshold.value = -12;
  general.connect(compresseur).connect(ctx.destination);
  busEffets = ctx.createGain();
  busEffets.gain.value = volumeEffets();
  busEffets.connect(general);
  busMusique = ctx.createGain();
  busMusique.gain.value = 0;
  busMusique.connect(general);

  // Une seconde de bruit blanc, réutilisée pour les souffles et percussions
  bruitBlanc = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const donnees = bruitBlanc.getChannelData(0);
  for (let i = 0; i < donnees.length; i++) donnees[i] = Math.random() * 2 - 1;
}

export function activer() {
  preparer();
  if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume(); // « suspended », ou « interrupted » sur iPhone
}

export function basculerMuet() {
  muet = !muet;
  try {
    localStorage.setItem(CLE_MUET, muet ? '1' : '0');
  } catch {
    /* tant pis */
  }
  if (general) general.gain.setTargetAtTime(muet ? 0 : VOLUME_GENERAL, ctx.currentTime, 0.02);
  return muet;
}

export const estMuet = () => muet;

// ---------------------------------------------------------------------------
// Briques de base
// ---------------------------------------------------------------------------
const frequence = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Note simple avec enveloppe : attaque rapide puis décroissance exponentielle
function note({ type = 'square', f, fFin, debut = 0, duree = 0.15, volume = 0.3, bus = busEffets, attaque = 0.005 }) {
  if (!ctx) return;
  const t = ctx.currentTime + debut;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t);
  if (fFin) osc.frequency.exponentialRampToValueAtTime(fFin, t + duree);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + attaque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  osc.connect(g).connect(bus);
  osc.start(t);
  osc.stop(t + duree + 0.02);
}

// Souffle de bruit filtré (whoosh, poussière, percussions)
function souffle({ debut = 0, duree = 0.2, volume = 0.3, filtre = 'bandpass', f = 1000, fFin, q = 1, bus = busEffets }) {
  if (!ctx) return;
  const t = ctx.currentTime + debut;
  const src = ctx.createBufferSource();
  src.buffer = bruitBlanc;
  const filt = ctx.createBiquadFilter();
  filt.type = filtre;
  filt.Q.value = q;
  filt.frequency.setValueAtTime(f, t);
  if (fFin) filt.frequency.exponentialRampToValueAtTime(fFin, t + duree);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  src.connect(filt).connect(g).connect(bus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + duree + 0.02);
}

// ---------------------------------------------------------------------------
// Effets sonores du jeu
// ---------------------------------------------------------------------------
let dernierePiece = 0;
let combo = 0;

export const sons = {
  saut() {
    note({ type: 'square', f: 320, fFin: 760, duree: 0.16, volume: 0.18 });
    souffle({ duree: 0.12, volume: 0.08, filtre: 'highpass', f: 3000 });
  },

  atterrissage() {
    souffle({ duree: 0.12, volume: 0.25, filtre: 'lowpass', f: 600, fFin: 150 });
    note({ type: 'sine', f: 140, fFin: 60, duree: 0.1, volume: 0.3 });
  },

  couloir() {
    souffle({ duree: 0.1, volume: 0.09, filtre: 'bandpass', f: 1800, fFin: 4000, q: 2 });
  },

  // Les pièces prises à la suite montent d'un ton à chaque fois
  piece() {
    if (!ctx) return;
    const maintenant = ctx.currentTime;
    combo = maintenant - dernierePiece < 0.7 ? Math.min(combo + 1, 12) : 0;
    dernierePiece = maintenant;
    const base = 83 + combo; // si5 + combo demi-tons
    note({ type: 'square', f: frequence(base), duree: 0.07, volume: 0.12 });
    note({ type: 'square', f: frequence(base + 5), debut: 0.06, duree: 0.22, volume: 0.12 });
    note({ type: 'sine', f: frequence(base + 17), debut: 0.06, duree: 0.25, volume: 0.06 });
  },

  bonus() {
    [76, 81, 85, 88].forEach((m, i) => note({ type: 'square', f: frequence(m), debut: i * 0.05, duree: 0.14, volume: 0.12 }));
    note({ type: 'sine', f: frequence(93), debut: 0.2, duree: 0.35, volume: 0.12 });
  },

  bonusFini() {
    note({ type: 'triangle', f: frequence(76), duree: 0.12, volume: 0.15 });
    note({ type: 'triangle', f: frequence(69), debut: 0.1, duree: 0.2, volume: 0.15 });
  },

  bouclierCasse() {
    souffle({ duree: 0.3, volume: 0.4, filtre: 'highpass', f: 2500 });
    note({ type: 'sawtooth', f: 700, fFin: 120, duree: 0.25, volume: 0.18 });
  },

  dash() {
    souffle({ duree: 0.6, volume: 0.35, filtre: 'bandpass', f: 400, fFin: 5000, q: 1.5 });
    note({ type: 'sawtooth', f: 180, fFin: 900, duree: 0.45, volume: 0.1, attaque: 0.05 });
    note({ type: 'square', f: frequence(76), debut: 0.05, duree: 0.12, volume: 0.08 });
    note({ type: 'square', f: frequence(83), debut: 0.12, duree: 0.2, volume: 0.08 });
  },

  dashPret() {
    note({ type: 'triangle', f: frequence(88), duree: 0.12, volume: 0.15 });
    note({ type: 'triangle', f: frequence(93), debut: 0.08, duree: 0.25, volume: 0.15 });
  },

  depart() {
    [72, 76, 79, 84].forEach((m, i) => note({ type: 'square', f: frequence(m), debut: i * 0.07, duree: 0.18, volume: 0.12 }));
  },

  niveau() {
    [67, 72, 76, 79].forEach((m, i) => note({ type: 'square', f: frequence(m), debut: i * 0.06, duree: 0.14, volume: 0.11 }));
    [84, 88, 91].forEach((m) => note({ type: 'triangle', f: frequence(m), debut: 0.26, duree: 0.6, volume: 0.12 }));
  },

  mission() {
    [79, 84, 88, 91, 96].forEach((m, i) => note({ type: 'triangle', f: frequence(m), debut: i * 0.08, duree: 0.25, volume: 0.2 }));
  },

  // --- Mode Course ---
  decompte(partez) {
    note({ type: 'square', f: frequence(partez ? 84 : 72), duree: partez ? 0.5 : 0.18, volume: 0.16 });
  },

  trebuche() {
    souffle({ duree: 0.25, volume: 0.4, filtre: 'lowpass', f: 1800, fFin: 200 });
    note({ type: 'sawtooth', f: 420, fFin: 90, duree: 0.35, volume: 0.16 });
  },

  petales() {
    souffle({ duree: 0.35, volume: 0.25, filtre: 'bandpass', f: 900, fFin: 3500, q: 1.5 });
    note({ type: 'sine', f: 500, fFin: 1100, duree: 0.25, volume: 0.15 });
  },

  encre() {
    note({ type: 'sine', f: 320, fFin: 70, duree: 0.3, volume: 0.3 });
    souffle({ debut: 0.08, duree: 0.3, volume: 0.35, filtre: 'lowpass', f: 900, fFin: 180 });
  },

  tornade() {
    souffle({ duree: 0.8, volume: 0.35, filtre: 'bandpass', f: 300, fFin: 1600, q: 3 });
    souffle({ debut: 0.3, duree: 0.6, volume: 0.25, filtre: 'bandpass', f: 1600, fFin: 400, q: 3 });
  },

  arrivee() {
    [72, 76, 79, 84, 79, 84].forEach((m, i) =>
      note({ type: 'square', f: frequence(m), debut: i * 0.11, duree: i === 5 ? 0.6 : 0.16, volume: 0.13 }));
  },

  gameOver() {
    // Choc + petite mélodie descendante
    souffle({ duree: 0.35, volume: 0.45, filtre: 'lowpass', f: 2500, fFin: 200 });
    note({ type: 'sine', f: 180, fFin: 40, duree: 0.35, volume: 0.45 });
    [79, 75, 72, 67].forEach((m, i) =>
      note({ type: 'triangle', f: frequence(m), debut: 0.3 + i * 0.16, duree: i === 3 ? 0.6 : 0.2, volume: 0.22 }));
  },
};

// ---------------------------------------------------------------------------
// Musique : petite boucle pop façon anime (progression Fa – Sol – Mi m – La m)
// planifiée un peu à l'avance pour rester parfaitement en rythme.
// ---------------------------------------------------------------------------
const CROCHE = 60 / TEMPO / 2;
const MELODIE = [
  69, 72, 77, 76, 77, null, 72, 69,
  71, 74, 79, 77, 79, null, 74, 71,
  67, 71, 76, 74, 76, 79, 83, 79,
  81, null, 79, 76, 72, 76, 69, null,
];
const BASSES = [41, 43, 40, 45]; // fondamentales des 4 accords
const ACCORDS = [[65, 69, 72], [67, 71, 74], [64, 67, 71], [69, 72, 76]];

let minuteurMusique = null;
let prochainTemps = 0;
let pas = 0;

function planifierPas(t, i) {
  const mesure = Math.floor(i / 8) % 4;
  const debut = t - ctx.currentTime;
  // Mélodie
  const m = MELODIE[i % MELODIE.length];
  if (m) note({ type: 'square', f: frequence(m), debut, duree: CROCHE * 0.9, volume: 0.1, bus: busMusique });
  // Basse en croches, une octave sautée sur les temps faibles
  const basse = BASSES[mesure] + (i % 2 ? 12 : 0);
  note({ type: 'triangle', f: frequence(basse), debut, duree: CROCHE * 0.95, volume: 0.35, bus: busMusique });
  // Accord en arpège léger sur chaque début de temps
  if (i % 2 === 0) {
    const accord = ACCORDS[mesure];
    note({ type: 'sine', f: frequence(accord[(i / 2) % 3] + 12), debut, duree: CROCHE * 1.8, volume: 0.06, bus: busMusique });
  }
  // Percussions : grosse caisse sur 1 et 3, caisse claire sur 2 et 4, charleston partout
  if (i % 4 === 0) note({ type: 'sine', f: 150, fFin: 45, debut, duree: 0.14, volume: 0.6, bus: busMusique });
  if (i % 4 === 2) souffle({ debut, duree: 0.12, volume: 0.25, filtre: 'bandpass', f: 1800, bus: busMusique });
  souffle({ debut, duree: 0.03, volume: i % 2 ? 0.12 : 0.06, filtre: 'highpass', f: 8000, bus: busMusique });
}

export const musique = {
  demarrer() {
    if (!ctx) return;
    clearTimeout(finExtrait); // une partie commence pendant l'extrait des réglages
    finExtrait = null;
    busMusique.gain.cancelScheduledValues(ctx.currentTime);
    busMusique.gain.setTargetAtTime(volumeMusique(), ctx.currentTime, 0.1);
    if (minuteurMusique) return;
    pas = 0;
    prochainTemps = ctx.currentTime + 0.25; // laisse le jingle de départ se finir
    minuteurMusique = setInterval(() => {
      // On planifie tout ce qui tombe dans les 120 prochaines millisecondes
      while (prochainTemps < ctx.currentTime + 0.12) {
        planifierPas(prochainTemps, pas++);
        prochainTemps += CROCHE;
      }
    }, 25);
  },

  arreter() {
    if (!ctx || !minuteurMusique) return;
    clearInterval(minuteurMusique);
    minuteurMusique = null;
    busMusique.gain.cancelScheduledValues(ctx.currentTime);
    busMusique.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  },
};

// ---------------------------------------------------------------------------
// Curseurs de volume : on entend tout de suite le résultat
// ---------------------------------------------------------------------------
surReglage('effets', () => {
  if (!ctx) return;
  busEffets.gain.setTargetAtTime(volumeEffets(), ctx.currentTime, 0.02);
  sons.piece();
});

let finExtrait = null; // hors d'une partie, quelques secondes de musique pour juger du volume
surReglage('musique', () => {
  if (!ctx) return;
  if (minuteurMusique && !finExtrait) { // en pleine partie
    busMusique.gain.setTargetAtTime(volumeMusique(), ctx.currentTime, 0.05);
    return;
  }
  clearTimeout(finExtrait);
  musique.demarrer();
  finExtrait = setTimeout(musique.arreter, 2500);
});
