// Anime Run — lecture et écriture dans le navigateur (localStorage).
//
// Les valeurs sont relues à chaque fois (le jeu peut être ouvert dans deux onglets). Si le
// navigateur refuse le stockage, « memoire » prend le relais jusqu'à la fermeture de la page.
const memoire = {};

export function lire(cle) {
  if (cle in memoire) return memoire[cle];
  try {
    return localStorage.getItem(cle) ?? '';
  } catch {
    return '';
  }
}

export function ecrire(cle, valeur) {
  try {
    localStorage.setItem(cle, valeur);
    delete memoire[cle];
  } catch {
    memoire[cle] = String(valeur);
  }
}
