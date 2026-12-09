# Claude Monster 📷✳️

Mini-jeu de capture en **réalité augmentée**, en **PWA** (pensé pour un calendrier de l'avent) :

- des **Claude sauvages** déguisés se cachent derrière les icônes Claude des écrans (claude.ai, Claude Code, l'app…) ;
- chaque joueur crée **son propre Claude** et l'affiche en **QR code** sur son téléphone : ses amis le scannent pour en capturer une **copie**.

Tout tourne dans le navigateur, **sans serveur** : la sauvegarde est locale et le QR code contient toute la description du Claude.

## Jouer

1. Ouvre l'app sur ton téléphone (HTTPS obligatoire pour la caméra) et touche **Partir en chasse**.
2. Vise une icône Claude (ou le QR code d'un ami) et garde le téléphone stable : un Claude en 3D en sort.
3. **Glisse la Prompt Ball vers le haut** en visant. L'anneau coloré pulse : lancer quand il est petit donne « Super ! » ou « Excellent ! » et augmente les chances de capture.
4. La balle tremble jusqu'à 3 fois… capturé ! Ou il s'échappe, voire s'enfuit (jamais pour le Claude d'un ami).

**Mon Claude** : choisis le nom, ton pseudo, la couleur, le chapeau, l'accessoire de visage, l'accessoire, les yeux et la bouche
(9 × 18 × 10 × 6 × 5 × 4 = plus de 190 000 combinaisons), puis **Montrer mon QR code**. L'écran reste allumé pendant
qu'on le montre. Un ami ne peut capturer ton Claude qu'une fois, et tu ne peux pas capturer le tien.
Si quelqu'un scanne le QR avec l'appareil photo de son téléphone (hors du jeu), l'app s'ouvre et lui explique comment l'attraper.

Pas d'icône sous la main ? Ouvre [`target.html`](target.html) sur un ordinateur : elle affiche une étincelle orange qui sert de cible.

- **🎯 Calibrer** : touche le bouton puis l'icône à l'écran ; la couleur cible s'adapte à ta caméra et à ton écran. Appui long (ou « Comment jouer ») pour réinitialiser.
- **👁 Vue détection** : montre le masque de couleur et la tache détectée.
- **Mode démo** : `index.html?demo` simule une icône, pour tester sans caméra.
- Les Prompt Balls se rechargent à raison d'une par minute (max 20). Nouvelle entrée du Claudédex : +3 ; Claude d'un ami : +2.

## Le Claudédex

- **Sauvages** : 17 déguisements en 5 raretés (Commun → Légendaire). Plus un Claude est rare, plus il est dur à capturer, plus il esquive et plus il risque de s'enfuir. Le **Claude Père Noël** n'apparaît qu'en décembre 🎅.
- **Amis** : les copies des Claude de tes amis, avec le pseudo de leur dresseur.

## Le Claude en 3D

`js/claude3d.js` construit le personnage avec three.js à partir de formes simples : un cœur aplati et 12 branches
effilées de longueurs irrégulières (inspirées de l'étincelle), un visage, puis des pièces de costume.
Un Claude est décrit par un **génome** de 6 indices `{ c, h, f, x, e, m }` (couleur, chapeau, visage, accessoire, yeux, bouche).
Les Claude sauvages (`js/monsters.js`) sont des génomes fixes ; ajouter un déguisement = ajouter une entrée avec ses pièces.
Ajouter une pièce = ajouter un élément dans `HATS`, `FACES`, `EXTRAS`… (repère : cœur de rayon 0,85 centré à l'origine, visage vers +z).
Attention : l'ordre des listes fait partie du format des QR codes, **ajoute toujours les nouvelles pièces à la fin**.

Les images (Claudédex, cartes, QR) sont des rendus 3D faits à la volée.

## La détection

- **Icône Claude** (`js/detector.js`) : pas de machine learning. Chaque image est réduite à 160 px de large ; on garde les pixels proches de l'orange Claude (≈ #D97757, teinte ≈ 15°), on cherche la plus grosse tache (en y rattachant les petites taches voisines : les branches de l'étincelle), de taille et de forme plausibles, stable une douzaine d'images d'affilée. Un objet de la même couleur peut aussi déclencher une apparition.
- **QR code** (`js/scanner.js`) : `BarcodeDetector` natif quand il existe (Chrome Android), sinon [jsQR](https://github.com/cozmo/jsQR). Avant de faire apparaître un sauvage, le jeu vérifie que l'orange vu n'est pas le QR code d'un ami.
- **Format du QR** (`js/social.js`) : `https://…/claude-monster/#c=CM1~<génome>~<id>~<nom>~<pseudo>`.

## Lancer en local

Aucun build : ce sont des fichiers statiques (les bibliothèques sont déjà dans `js/vendor/`).

```bash
python3 -m http.server 8080     # ou : npm start
# puis http://localhost:8080          (la caméra marche sur localhost)
# ou   http://localhost:8080/?demo    (sans caméra)
```

Pour tester sur téléphone, il faut du **HTTPS** : GitHub Pages (ci-dessous) ou un tunnel HTTPS
(par ex. `npx localtunnel --port 8080` ou `cloudflared tunnel --url http://localhost:8080`).

## Déployer sur GitHub Pages

Settings → Pages → *Deploy from a branch* → choisis la branche et le dossier `/ (root)`.
Pense à incrémenter `VERSION` dans `sw.js` à chaque mise en ligne pour que les joueurs reçoivent la mise à jour.

## Structure

```
index.html            écrans : accueil, chasse, Claudédex, Mon Claude, QR code
target.html           page cible à afficher sur un ordinateur
css/style.css
js/app.js             boucle de jeu, caméra, lancer, capture, interface
js/claude3d.js        modèle 3D, pièces de costume, vignettes, scène AR
js/monsters.js        catalogue des Claude sauvages et raretés
js/detector.js        détection de l'icône orange dans le flux vidéo
js/scanner.js         lecture des QR codes
js/social.js          encodage / décodage / dessin du QR code d'un Claude
js/store.js           sauvegarde locale
js/vendor/            three.js, jsQR, qrcode-generator (voir LICENSES.md)
sw.js                 service worker (hors ligne)
scripts/              régénération des icônes et des bibliothèques
```

## Droits

Projet de fan, non officiel. Claude est une marque d'Anthropic. Le personnage est un dessin original *inspiré* de
l'étincelle (cœur, visage, branches irrégulières), pas une reproduction du logo ; le jeu ne contient pas le logo
lui-même, il détecte les vraies icônes affichées sur les écrans.
