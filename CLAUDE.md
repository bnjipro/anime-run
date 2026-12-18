# Anime Run

Jeu de course en 3D, style anime, dans le navigateur : un mode infini, un mode Course contre 3 rivaux
et une course en ligne de 2 à 4 joueurs.

## Stack
- HTML + CSS + JavaScript (modules ES), **aucune installation, pas de npm**.
- Three.js 0.170.0 (version compressée) chargé depuis le CDN jsDelivr via une *import map* dans `index.html`
  (`import * as THREE from 'three'`).

## Fichiers
- `index.html` : page, import map, police Google Fonts (Bangers), score + jauge Dash (HUD),
  canevas des lignes de vitesse, flash, écrans de départ et de fin, message d'erreur.
- `style.css` : plein écran, interface style manga (bulles, écrans, jauge, flash).
- `jeu.js` : le moteur et le mode infini (scène, contrôles, caméra, boucle, pause, qualité auto).
- `heros.js` : modèle 3D du personnage, accessoires des looks (`DETAILS`) et animations (`POSES`).
- `decor.js` : ciel, horizon et bords des 3 pistes (`PISTES`).
- `fusion.js` : regroupe des maillages fixes en un ou deux objets (performance).
- `reglages.js` : écran Réglages (volumes, sensibilité, qualité) ; `stockage.js` : `localStorage`.
- `missions.js` : missions du jour ; `tutoriel.js` : tutoriel de la première partie.
- `favicon.svg`, `apple-touch-icon.png` (le même en 180 × 180) : icônes du site.
- `son.js` : effets sonores et musique, synthétisés avec la Web Audio API (aucun fichier audio).
- `classement.js` : classement en ligne (config Firebase, envoi du score, panneau top 10).
- `boutique.js` : tirelire, boutique de personnages (liste `LOOKS` : noms, prix, couleurs, accessoires), aperçu 3D.
- `course.js` : mode Course (choix piste/difficulté, rivaux, objets, parcours, podium 3D) ; réglages en haut du fichier.
- `multi.js` : course en ligne (connexion, salons, horloge commune, envois, écran « En ligne ») ; réglages en haut.
- `firestore.rules` (classement) et `database.rules.json` (course en ligne) : règles de sécurité des
  deux bases. Ces fichiers ne sont pas déployés tout seuls : après une modification, recoller le
  fichier dans la console Firebase (Firestore ou Realtime Database → Règles → Publier).

## Lancer le jeu
Le double-clic sur `index.html` ne marche pas : les navigateurs bloquent les modules ES
ouverts en `file://`. Il faut un petit serveur local :

```sh
cd ~/Projets/anime-run
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## État actuel (étape 4)
- Menu (`partie.etat === 'accueil'`, aussi écrit dans `<body data-etat>`) : le héros est de face,
  la caméra passe de la vue rapprochée à la vue de jeu avec `vue.menu` (1 → 0). Toucher le fond ne
  lance rien ; Espace lance le mode infini, ↑ / ↓ + Entrée parcourent les boutons.
- Pause (`mettreEnPause`) : Échap, P, bouton ⏸ ou page en arrière-plan ; « 3, 2, 1 » à la reprise.
  Quitter une partie infinie garde ses pièces (`encaisser`).
- Décors : chaque piste est construite à sa première utilisation, puis gardée. Chaque morceau de
  piste est fusionné : y ajouter des pièces ne coûte presque rien, mais elles doivent être opaques
  et sans texture. Le mode infini se joue toujours dans `cerisiers`.
- Qualité (`QUALITES`) : « auto » part de haute et descend d'un cran sous 48 images/s
  (`adapterQualite`) ; si baisser ne change rien, il remonte et n'y touche plus.
  Pendant une course, allumer/éteindre les ombres attend la fin (`ombresEnAttente`, appliqué dans
  `changerEtat`) : ça recompile tous les shaders et figeait le jeu sur iPhone.
- Les pièces de la piste sont de simples repères, dessinées en une fois par `dessinerPieces`.
- Animations : `animerCoureur(modele, p, dt, vitesse, nomPose, elan)` calcule l'angle voulu de chaque
  articulation puis s'en approche en douceur. Ajouter une pose = ajouter une fonction à `POSES`.
- Looks : `habiller(heros, look)` reconstruit tout le personnage. Ajouter un accessoire = ajouter une
  fonction à `DETAILS`, puis son nom dans `details` du look.
- Missions : une par groupe et par jour, tirées à partir de la date (`GROUPES`). Le jeu appelle
  `progresser(type, n)` ou `atteindre(type, valeur)`. Ne pas renommer les `id` (enregistrés).
- Tutoriel : pendant qu'il est actif, pas d'obstacles ni de score. Vu = `animeRun.tutoriel`.
- Piste à 3 couloirs faite de segments recyclés qui défilent vers la caméra (+z).
  Le héros reste en z = 0 et court vers -z, la caméra est derrière lui.
- Héros original en cubes et sphères (cheveux orange en pointes, écharpe rouge), par défaut en
  maillot de bain : lycra de surf, short de bain à pois, tongs (couleurs selon le look),
  lunettes de natation sur le front ;
  foulées plus rapides avec la vitesse, coudes et genoux articulés, saltos et vrilles en l'air.
- Contrôles : ← / → (ou A / D) pour changer de couloir (interpolation exponentielle),
  Espace / ↑ (ou W) pour sauter (vitesse verticale + gravité), Maj pour le Dash,
  M (ou le bouton 🔊 en bas à droite) pour couper le son.
- Tactile (doigt ou stylet, pas la souris) : glisser ← / → = couloir, glisser ↑ ou toucher =
  sauter, glisser ↓ = Dash. Dès que le doigt s'éloigne de `seuilGlisse()` pixels
  du point de départ, on agit et sa position devient le nouveau départ (`gestes`) : on enchaîne
  sans lever le doigt. Un geste vif = un seul couloir : `DELAI_COULOIR` ms minimum entre deux
  changements au doigt, puis la suite dans le même sens est ignorée tant que le doigt n'a pas
  ralenti (`VITESSE_GESTE_VIF`) ; un long glissé lent traverse encore plusieurs couloirs. Événements `touch*`
  avec `passive: false` + `preventDefault()`, pas `pointer*` (Safari iOS peut les annuler).
  Les textes d'aide changent selon l'appareil (classes CSS
  `clavier` / `tactile`).
- Son (`son.js`) : le contexte audio est créé en veille au chargement (`preparer()` : son
  ouverture bloque ~0,1 s) puis réveillé au premier geste du joueur (`activer()`, appelé
  dans les gestionnaires de touche/clic). Effets : saut, atterrissage, couloir,
  pièce (monte d'un ton à chaque pièce enchaînée), dash, dash prêt, départ, game over.
  Musique en boucle (progression Fa – Sol – Mi m – La m, 150 BPM) planifiée à l'avance,
  pendant la course seulement. Le choix « muet » est gardé (`animeRun.muet`).
- Dash : vitesse × `DASH_MULTIPLICATEUR` pendant `DASH_DUREE` s, puis `DASH_RECHARGE` s
  de recharge (commence à la fin du dash). `partie.boost` (0 → 1, lissé) pilote la
  vitesse effective (`vitesseEffective()`), le champ de vision et la traînée arc-en-ciel.
- Décor lointain (`decorLointain`, suit la caméra) : dôme de ciel en dégradé (petit shader), soleil ou
  lune, horizon et nuages qui défilent lentement. Pétales, pluie ou poussière dorée : un seul
  `InstancedMesh` (`flocons` dans `PISTES`).
- Effets : poussière à l'atterrissage et éclat doré des pièces (réserve de particules,
  `emettre`), lignes de vitesse sur un canevas 2D au-dessus de la 3D (au-delà de
  `SEUIL_LIGNES_VITESSE` ou pendant le dash), flash blanc CSS + tremblement au Game Over.
- Tout ce qui dépend du temps est en secondes (pas en images) : la traînée dépose un
  point toutes les `INTERVALLE_TRAINEE` s. `__jeu.ips` donne les images par seconde.
- Les shaders sont compilés au chargement (`rendu.compile`) : pas d'à-coup au premier dash.
- États de partie (`partie.etat`, changé par `changerEtat`) : `accueil` (menu) → `course` (infini) →
  `fin` (Game Over, « Rejouer » ou Entrée), ou `rivaux` (mode Course).
- Obstacles générés par rangées (`genererRangee`) : barrières basses (à sauter) et blocs
  hauts (à éviter). Une rangée s'écrit comme une chaîne de 3 caractères (gauche / milieu / droite :
  `.` vide, `o` pièces, `b` barrière, `^` barrière + arc de pièces, `B` bloc). Les rangées tirées
  au hasard (`rangeeAuHasard`) laissent toujours un couloir libre. L'espacement entre rangées est
  exprimé en secondes de course, donc s'adapte à la vitesse. Les rangées à venir attendent dans
  `fileRangees`.
- Niveaux du mode infini (`NIVEAUX` : distance de départ et difficulté de chacun, 9 niveaux, le dernier
  vers 3 min 30) : `partie.niveau`, `passerNiveau` (titre `#passageNiveau` + `sons.niveau`). La
  difficulté (`DIFFICULTE`, `difficulte()` de 0 à 1) monte d'un cran à chaque niveau : rangées plus
  serrées, plus d'obstacles, couloir libre qui change plus souvent, plus de séquences.
- Séquences dessinées (`SEQUENCES` : slalom, tunnel, haies…) : enchaînements écrits à la main, avec un
  niveau (0, 1, 2) débloqué par la difficulté, joués parfois en miroir. Une séquence peut bloquer les
  3 couloirs (`bbb` : il faut sauter). Chacune a été vérifiée avec la vraie physique du jeu : un joueur
  qui agit au plus toutes les 0,25 s passe, quel que soit son couloir de départ. Le Dash raccourcit les
  écarts (×1,6 de vitesse) : c'est voulu, c'est le risque du Dash.
- Pièces dorées qui tournent : en ligne dans un couloir, ou en arc au-dessus d'une barrière.
- Bonus (`bonus`, réglages `PROBA_BONUS`, `TYPES_BONUS`, `DUREE_BONUS`) : remplacent parfois une
  pièce d'un groupe. Aimant (`attirer`, anneaux au sol), bouclier (`casserBouclier`, bulle ;
  l'obstacle touché est détruit, puis court répit), pièces ×2 (étincelles ; chaque pièce compte
  double, donc aussi dans le score et la tirelire). Jauges dans `#bonusActifs`, sous le score.
- Obstacles et pièces sont réutilisés via une réserve (`reserve`, `placer`, `retirer`).
- Collisions par boîtes alignées, « balayées » en z (pas de traversée à grande vitesse).
- Score = distance + 10 × pièces ; meilleur score dans `localStorage` (`animeRun.meilleurScore`).
- Classement en ligne : projet Firebase `anime-run-d81fa`, collection Firestore `scores`
  (`pseudo`, `score`, `pieces`, `date`). SDK « lite » 12.7.0 chargé depuis gstatic par
  `import()` à la première utilisation : hors ligne ou en cas d'erreur, petit message et le jeu
  continue. Un envoi par partie (`preparerEnvoi`, appelé par `perdre`). Pseudo gardé dans
  `animeRun.pseudo` ; les identifiants de mes scores dans `animeRun.mesScores` (ligne
  surlignée). Les limites (pseudo, score) sont à garder identiques dans `classement.js` et
  `firestore.rules`. Les pseudos viennent d'inconnus : toujours `textContent`, jamais `innerHTML`.
- Boutique : les pièces de chaque partie vont dans la tirelire au Game Over
  (`remplirTirelire`). Un look ne change que l'allure du héros, jamais les
  règles du jeu. Clés `localStorage` : `animeRun.tirelire`, `animeRun.looksAchetes`,
  `animeRun.lookEquipe`. L'aperçu est un second rendu WebGL, créé à la première ouverture et
  animé seulement quand la boutique est ouverte.
- Mode Course (`course.js`, bouton « 🏁 Course », `partie.etat === 'rivaux'`) : 2000 m, 4 coureurs.
  - `jeu.js` prête ses outils via `course.installer()` et appelle `course.mettreAJour(dt)` à chaque
    image ; l'avancement interne est `phase` (decompte → course → arrivee → resultats).
    `deplacerCoureur` et `animerCoureur` (dans `jeu.js`) servent au héros et aux rivaux.
  - Tout est repéré par `d`, la distance depuis le départ. Le parcours entier est tiré au départ
    (`elements`), mais seuls les éléments proches ont un mesh. Les mêmes obstacles servent à tous.
  - Réglages : `NIVEAUX` (facile / normal / difficile : vitesse, erreurs, gains), `PARCOURS` (dosage
    des obstacles par piste), `LONGUEUR_COURSE`, `ECART_BOITES`, `CHANCES_OBJETS` (par place).
  - Équilibrage mesuré avec un joueur-robot « moyen » : 1er environ 8 fois sur 10 en facile, 1 sur 2
    en normal, 1 sur 4 en difficile.
  - Pas de Game Over, de pièces, de bonus ni de Dash : toucher un obstacle fait trébucher. Le turbo
    réutilise les effets du Dash (`partie.boost`). Un objet sans cible n'est pas consommé.
  - La touche Q est lue par sa lettre (`e.key`), pas son emplacement : sur AZERTY, le Q est à
    l'emplacement `KeyA` (qui sert à aller à gauche dans le mode infini).
  - `__jeu.course` (console) : coureurs, éléments, et `mettreAJour(dt)` pour accélérer une course.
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
- La vitesse monte de `VITESSE_DEPART` à `VITESSE_MAX` (`ACCELERATION` par seconde).
- Performance mesurée (Chrome, processeur ralenti 6 fois) : 60 images/s, 80 à 200 objets dessinés.
- Rendu toon : `MeshToonMaterial` avec un dégradé à 3 paliers (`gradientMap`) et
  des contours noirs par « coque inversée » (mesh BackSide agrandi).
- S'adapte à la fenêtre ; en mode portrait le champ de vision s'élargit.

## Conventions
- Code et commentaires en français.
- Les réglages (vitesse, gravité, largeur de couloir, couleurs) sont en haut de `jeu.js`.
- `window.__jeu` expose l'état du joueur et de la partie pour le débogage dans la console ;
  `__jeu.figer(true)` puis `__jeu.avancer(0.05)` déroulent le jeu image par image.
- Un nouveau fichier `.js` est à ajouter aux `modulepreload` de `index.html` (chargement plus rapide).

## Pistes pour la suite
Glissade sous des obstacles, choix de la piste en mode infini, musique différente par piste.
