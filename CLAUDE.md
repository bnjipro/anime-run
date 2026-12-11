# Anime Run

Jeu de course sans fin en 3D, style anime, dans le navigateur.

## Stack
- HTML + CSS + JavaScript (modules ES), **aucune installation, pas de npm**.
- Three.js 0.170.0 chargé depuis le CDN jsDelivr via une *import map* dans `index.html`
  (`import * as THREE from 'three'`).

## Fichiers
- `index.html` : page, import map, score (HUD), écrans de départ et de fin, message d'erreur si le module ne démarre pas.
- `style.css` : plein écran, interface style manga (bulles, écrans).
- `jeu.js` : tout le jeu (scène, piste, héros, contrôles, boucle, redimensionnement).

## Lancer le jeu
Le double-clic sur `index.html` ne marche pas : les navigateurs bloquent les modules ES
ouverts en `file://`. Il faut un petit serveur local :

```sh
cd ~/Projets/anime-run
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## État actuel (étape 2)
- Piste à 3 couloirs faite de segments recyclés qui défilent vers la caméra (+z).
  Le héros reste en z = 0 et court vers -z, la caméra est derrière lui.
- Héros original en cubes et sphères (cheveux orange en pointes, écharpe rouge),
  animation de course (foulées plus rapides avec la vitesse), pose de saut, pose d'attente.
- Contrôles : ← / → (ou A / D) pour changer de couloir (interpolation exponentielle),
  Espace / ↑ (ou W) pour sauter (vitesse verticale + gravité).
- États de partie (`partie.etat`) : `accueil` (écran « Appuie sur Espace pour courir »,
  clic/tap aussi) → `course` → `fin` (Game Over, bouton « Rejouer » ou Entrée).
- Obstacles générés par rangées (`genererRangee`) : barrières basses (à sauter) et blocs
  hauts (à éviter). Un couloir est toujours laissé libre. L'espacement entre rangées est
  exprimé en secondes de course, donc s'adapte à la vitesse.
- Pièces dorées qui tournent : en ligne dans un couloir, ou en arc au-dessus d'une barrière.
- Obstacles et pièces sont réutilisés via une réserve (`reserve`, `placer`, `retirer`).
- Collisions par boîtes alignées, « balayées » en z (pas de traversée à grande vitesse).
- Score = distance + 10 × pièces ; meilleur score dans `localStorage` (`animeRun.meilleurScore`).
- La vitesse monte de `VITESSE_DEPART` à `VITESSE_MAX` (`ACCELERATION` par seconde).
- Rendu toon : `MeshToonMaterial` avec un dégradé à 3 paliers (`gradientMap`) et
  des contours noirs par « coque inversée » (mesh BackSide agrandi).
- S'adapte à la fenêtre ; en mode portrait le champ de vision s'élargit.

## Conventions
- Code et commentaires en français.
- Les réglages (vitesse, gravité, largeur de couloir, couleurs) sont en haut de `jeu.js`.
- `window.__jeu` expose l'état du joueur et de la partie pour le débogage dans la console.

## Pistes pour la suite
Sons, contrôles tactiles (glisser), glissade sous des obstacles, bonus (aimant, bouclier), décors variés.
