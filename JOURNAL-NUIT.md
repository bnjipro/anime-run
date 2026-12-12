# Journal de la nuit (12 décembre 2026)

Tout est sur la branche `nuit`, poussée sur GitHub, avec un commit par amélioration. `master` n'a pas
bougé. Les 10 améliorations sont faites, aucune n'a dû être annulée.

## Tester la branche

```sh
cd ~/Projets/anime-run
git switch nuit
python3 -m http.server 8000
```

- Sur le Mac : http://localhost:8000
- Sur le téléphone (même Wi-Fi) : lance `ipconfig getifaddr en0` sur le Mac, puis ouvre
  `http://CETTE-ADRESSE:8000` sur le téléphone.
- Pour essayer les nouveaux looks sans économiser, dans la console du navigateur :
  `localStorage['animeRun.tirelire'] = 20000` puis recharge la page.
- Pour revoir le tutoriel : Réglages → « Revoir le tutoriel ».

Si tout te plaît : `git switch master`, `git merge nuit`, `git push`.

## Ce qui a été fait

1. **Difficulté de la Course** : Facile, Normal, Difficile. Équilibrée en simulant des centaines de
   courses avec un joueur-robot : un joueur moyen finit 1er environ 8 fois sur 10 en Facile, 1 fois sur
   2 en Normal, 1 fois sur 4 en Difficile. Le 1er gagne 30, 50 ou 90 pièces.
2. **3 pistes** : forêt de cerisiers, ville néon, plage au couchant. Chacune a son caractère : plus de
   blocs à contourner en ville, plus de barrières à sauter à la plage.
3. **Missions du jour** : 3 défis par jour (40 à 100 pièces), les mêmes pour tout le monde.
4. **Menu principal** : le héros est de face et te salue. On peut revenir au menu après une partie.
5. **Réglages** : musique, effets, sensibilité tactile, qualité graphique (automatique par défaut).
6. **Tutoriel** : la première fois, on essaie chaque geste sur une piste vide, puis la partie démarre.
7. **Optimisation** : 3 fois moins d'objets à dessiner, 2 fois moins de travail pour le processeur
   (mesuré juste après cette étape ; les animations de l'étape 9 en ont repris une partie), chargement
   environ 15 % plus court sur une connexion lente.
8. **Bugs corrigés** :
   - la partie et la musique continuaient quand on changeait d'application : pause automatique ;
   - impossible de quitter une partie en cours : bouton pause, Échap ou P ;
   - la touche M (son) ne marchait pas sur un clavier AZERTY ;
   - les raccourcis du navigateur (Cmd+D…) pilotaient le héros ;
   - « Le jeu n'a pas pu démarrer » s'affichait à tort sur une connexion lente ;
   - un doigt encore en action pouvait cliquer sur l'écran de fin dès son apparition.
9. **Animations** : coudes et genoux, saltos et vrilles, glissade au changement de couloir,
   trébuchement avec étoiles, chute au Game Over, podium en 3D avec une pose pour chaque place.
10. **6 looks** : Renard de Braise (800), Ninja de Minuit (1200), Cyber Éclair (1600), Capitaine Comète
    (2000), Mage Astral (2500), Dragon Solaire (3000).

## Comment ça a été testé

Chrome sans fenêtre, piloté par des scripts : clavier, gestes tactiles simulés, formats téléphone
(droit et couché), tablette et ordinateur. 60 images/s partout, même avec le processeur ralenti 6 fois.

## Ce qui reste

- **Essayer sur un vrai téléphone**, surtout un iPhone : Safari n'a pas pu être testé cette nuit.
- **Écouter le son** : les tests tournaient en muet. Les volumes de départ (musique 70 %, effets 80 %)
  reprennent ceux d’avant, mais à vérifier à l'oreille.
- **L'envoi de score en ligne n'a pas été testé**, pour ne pas mettre de faux scores dans le
  classement. Seul le stockage du pseudo a changé de fichier dans cette partie.
- **Jouer quelques vraies courses** : la difficulté est réglée sur un robot. Elle se change en haut de
  `course.js` (`NIVEAUX`, surtout `vitesse`).

## Choix faits à ta place

- Toucher le fond de l'écran au menu ne lance plus la partie : il faut choisir un bouton (Espace
  marche toujours).
- Le mode Infini reste dans la forêt de cerisiers ; les autres pistes sont pour la Course.
- Les looks restent purement décoratifs : aucun ne donne d'avantage.
