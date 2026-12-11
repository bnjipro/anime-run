# Anime Run

Jeu de course sans fin en 3D, style anime, dans le navigateur.

## Stack
- HTML + CSS + JavaScript (modules ES), **aucune installation, pas de npm**.
- Three.js 0.170.0 chargé depuis le CDN jsDelivr via une *import map* dans `index.html`
  (`import * as THREE from 'three'`).

## Fichiers
- `index.html` : page, import map, bulles d'aide, message d'erreur si le module ne démarre pas.
- `style.css` : plein écran, interface (bulles d'aide style manga).
- `jeu.js` : tout le jeu (scène, piste, héros, contrôles, boucle, redimensionnement).

## Lancer le jeu
Le double-clic sur `index.html` ne marche pas : les navigateurs bloquent les modules ES
ouverts en `file://`. Il faut un petit serveur local :

```sh
cd ~/Projets/anime-run
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## État actuel (étape 1)
- Piste à 3 couloirs faite de segments recyclés qui défilent vers la caméra (+z).
  Le héros reste en z = 0 et court vers -z, la caméra est derrière lui.
- Héros original en cubes et sphères (cheveux orange en pointes, écharpe rouge),
  animation de course et pose de saut.
- Contrôles : ← / → (ou A / D) pour changer de couloir (interpolation exponentielle),
  Espace / ↑ (ou W) pour sauter (vitesse verticale + gravité).
- Rendu toon : `MeshToonMaterial` avec un dégradé à 3 paliers (`gradientMap`) et
  des contours noirs par « coque inversée » (mesh BackSide agrandi).
- S'adapte à la fenêtre ; en mode portrait le champ de vision s'élargit.

## Conventions
- Code et commentaires en français.
- Les réglages (vitesse, gravité, largeur de couloir, couleurs) sont en haut de `jeu.js`.
- `window.__jeu` expose l'état du joueur pour le débogage dans la console.

## Pistes pour la suite
Obstacles, pièces, score, collisions, accélération progressive, écran de game over.
