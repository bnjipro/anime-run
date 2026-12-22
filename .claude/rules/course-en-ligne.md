---
paths:
  - "multi.js"
  - "course.js"
  - "database.rules.json"
  - "firestore.rules"
---

# Course en ligne

- Course en ligne (`multi.js` + `course.js`, bouton « 🌐 En ligne ») : même `partie.etat === 'rivaux'`.
  - `multi.js` fait le réseau et appelle `course.lancerEnLigne(liens)` ; dans `course.js`, la variable
    `reseau` vaut `null` hors ligne et toutes les branches en ligne en dépendent.
  - Firebase Realtime Database (europe-west1, `ADRESSE_BASE`) : `salons/{CODE}/infos` (écrit par le
    créateur), `joueurs/{0..3}` (une fiche par place) et `evenements/{manche}` (objets lancés).
    Connexion anonyme, une par onglet (Authentication → Sign-in method → Anonyme).
  - La base ne garde ni `null` ni liste vide : `lireFiche` les remet à la réception.
  - Joueur déconnecté : le serveur écrit `absent: true` dans sa fiche (`onDisconnect`) ; sa place peut
    être reprise avant le départ s'il n'y en a plus de vide, et il peut revenir pendant la course. Celle du
    créateur est protégée (`rejoindre` et règles). Nos fiches refusées : `reprendrePlace`.
  - Créateur qui recharge en pleine course : en retapant son code (même onglet), il rouvre le salon ; les
    autres finissent leur course et ignorent une nouvelle manche tant que `enPartie()`.
  - Horloge remesurée à chaque reconnexion : `performance.now()` peut s'arrêter pendant la veille.
  - Ménage : chaque appareil retient les salons qu'il a créés (`animeRun.mesSalons`) et supprime ceux
    restés ouverts plus d'une heure (`supprimerVieuxSalons`). La règle `.read` de `salons` (lister les
    vieux salons) est refusée par le vrai serveur et ne sert donc à rien : à enlever un jour.
  - Chacun calcule son coureur et décide s'il est touché ; les autres sont `distant` : position
    prolongée avec la dernière vitesse reçue, puis rapprochée en douceur (`avancerDistant`).
  - Rivaux ordi : calculés par le joueur présent de plus petit numéro (`choisirPilote`), envoyés dans
    sa fiche. S'il part, le suivant reprend.
  - Même piste : `creerParcours(alea)` avec la graine du salon. Dans cette fonction et la grille de
    départ, ne jamais utiliser `Math.random`. `temps` vient de l'heure du serveur.
  - Impossible de mettre en pause : le panneau s'ouvre, la course continue.
  - Les clés et limites de `resumer()` et `prevenir()` (`course.js`) sont vérifiées par
    `database.rules.json` : modifier les deux, puis republier les règles.
  - Offre gratuite : 100 joueurs connectés en même temps et 10 Go reçus par mois une course à 4 pèse
    environ 1,5 Mo, soit plus de 100 courses par jour tous les jours.
  - La partie `salons` de `firestore.rules` servait à l'ancienne version du mode en ligne : inutile.
  - `?emulateur` (en local) : émulateur Firebase, Realtime Database 9000 et Auth 9099.
