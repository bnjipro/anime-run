# Anime Run

Jeu de course en 3D, style anime, dans le navigateur : un mode infini et un mode Course contre 3 rivaux.

## Stack
- HTML + CSS + JavaScript (modules ES), **aucune installation, pas de npm**.
- Three.js 0.170.0 chargé depuis le CDN jsDelivr via une *import map* dans `index.html`
  (`import * as THREE from 'three'`).

## Fichiers
- `index.html` : page, import map, police Google Fonts (Bangers), score + jauge Dash (HUD),
  canevas des lignes de vitesse, flash, écrans de départ et de fin, message d'erreur.
- `style.css` : plein écran, interface style manga (bulles, écrans, jauge, flash).
- `jeu.js` : le moteur et le mode infini (scène, piste, héros, contrôles, boucle, redimensionnement).
- `favicon.svg`, `apple-touch-icon.png` (le même en 180 × 180) : icônes du site.
- `son.js` : effets sonores et musique, synthétisés avec la Web Audio API (aucun fichier audio).
- `classement.js` : classement en ligne (config Firebase, envoi du score, panneau top 10).
- `boutique.js` : tirelire, boutique de personnages (liste `LOOKS` : noms, prix, couleurs), aperçu 3D.
- `course.js` : mode Course (rivaux, objets, parcours, arrivée) ; réglages en haut du fichier.
- `firestore.rules` : règles de sécurité de la base. Ce fichier n'est pas déployé tout seul :
  après une modification, le recoller dans la console Firebase (Firestore → Règles → Publier).

## Lancer le jeu
Le double-clic sur `index.html` ne marche pas : les navigateurs bloquent les modules ES
ouverts en `file://`. Il faut un petit serveur local :

```sh
cd ~/Projets/anime-run
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## État actuel (étape 4)
- Piste à 3 couloirs faite de segments recyclés qui défilent vers la caméra (+z).
  Le héros reste en z = 0 et court vers -z, la caméra est derrière lui.
- Héros original en cubes et sphères (cheveux orange en pointes, écharpe rouge), en
  maillot de bain : lycra de surf, short de bain à pois, tongs (couleurs selon le look),
  lunettes de natation sur le front ;
  animation de course (foulées plus rapides avec la vitesse), pose de saut, pose d'attente.
- Contrôles : ← / → (ou A / D) pour changer de couloir (interpolation exponentielle),
  Espace / ↑ (ou W) pour sauter (vitesse verticale + gravité), Maj pour le Dash,
  M (ou le bouton 🔊 en bas à droite) pour couper le son.
- Tactile (doigt ou stylet, pas la souris) : glisser ← / → = couloir, glisser ↑ ou toucher =
  sauter, glisser ↓ = Dash. Dès que le doigt s'éloigne de `SEUIL_GLISSE` pixels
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
- Décor lointain (`decorLointain`, suit la caméra) : dôme de ciel en dégradé (petit
  shader), soleil couchant, deux chaînes de montagnes et des nuages qui défilent lentement
  sur le côté. Cerisiers roses le long de la piste, pétales (un seul `InstancedMesh`).
- Effets : poussière à l'atterrissage et éclat doré des pièces (réserve de particules,
  `emettre`), lignes de vitesse sur un canevas 2D au-dessus de la 3D (au-delà de
  `SEUIL_LIGNES_VITESSE` ou pendant le dash), flash blanc CSS + tremblement au Game Over.
- Tout ce qui dépend du temps est en secondes (pas en images) : la traînée dépose un
  point toutes les `INTERVALLE_TRAINEE` s. `__jeu.ips` donne les images par seconde.
- Les shaders sont compilés au chargement (`rendu.compile`) : pas d'à-coup au premier dash.
- États de partie (`partie.etat`) : `accueil` (écran « Appuie sur Espace pour courir »,
  clic/tap aussi) → `course` → `fin` (Game Over, bouton « Rejouer » ou Entrée).
- Obstacles générés par rangées (`genererRangee`) : barrières basses (à sauter) et blocs
  hauts (à éviter). Un couloir est toujours laissé libre. L'espacement entre rangées est
  exprimé en secondes de course, donc s'adapte à la vitesse.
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
  (`remplirTirelire`). Un look ne change que les couleurs du héros (`colorerHeros`), jamais les
  règles du jeu. Clés `localStorage` : `animeRun.tirelire`, `animeRun.looksAchetes`,
  `animeRun.lookEquipe`. L'aperçu est un second rendu WebGL, créé à la première ouverture et
  animé seulement quand la boutique est ouverte.
- Mode Course (`course.js`, bouton « 🏁 Course », `partie.etat === 'rivaux'`) : 2000 m, 4 coureurs.
  - `jeu.js` prête ses outils via `course.installer()` et appelle `course.mettreAJour(dt)` à chaque
    image ; l'avancement interne est `phase` (decompte → course → arrivee → resultats).
    `deplacerCoureur` et `animerCoureur` (dans `jeu.js`) servent au héros et aux rivaux.
  - Tout est repéré par `d`, la distance depuis le départ. Le parcours entier est tiré au départ
    (`elements`), mais seuls les éléments proches ont un mesh. Les mêmes obstacles servent à tous.
  - Réglages : `DIFFICULTE` (`facile` / `normal` / `difficile`, détail dans `NIVEAUX`),
    `LONGUEUR_COURSE`, `ECART_BOITES`, `CHANCES_OBJETS` (par place), `PIECES_GAGNEES`.
  - Pas de Game Over, de pièces, de bonus ni de Dash : toucher un obstacle fait trébucher. Le turbo
    réutilise les effets du Dash (`partie.boost`). Un objet sans cible n'est pas consommé.
  - La touche Q est lue par sa lettre (`e.key`), pas son emplacement : sur AZERTY, le Q est à
    l'emplacement `KeyA` (qui sert à aller à gauche dans le mode infini).
  - `__jeu.course` (console) : coureurs, éléments, et `mettreAJour(dt)` pour accélérer une course.
- La vitesse monte de `VITESSE_DEPART` à `VITESSE_MAX` (`ACCELERATION` par seconde).
- Performance mesurée (Chrome, Apple M5, sans limite d'images) : ~500 images/s.
- Rendu toon : `MeshToonMaterial` avec un dégradé à 3 paliers (`gradientMap`) et
  des contours noirs par « coque inversée » (mesh BackSide agrandi).
- S'adapte à la fenêtre ; en mode portrait le champ de vision s'élargit.

## Conventions
- Code et commentaires en français.
- Les réglages (vitesse, gravité, largeur de couloir, couleurs) sont en haut de `jeu.js`.
- `window.__jeu` expose l'état du joueur et de la partie pour le débogage dans la console.

## Pistes pour la suite
Glissade sous des obstacles, autres bonus (aimant, bouclier), variations de décor.
