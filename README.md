# Claude Monster 📷✳️

Jeu de capture en **réalité augmentée**, en **PWA** : des Claude déguisés se cachent derrière les icônes Claude.
Pointe la caméra de ton téléphone vers une icône Claude sur un écran (onglet claude.ai, app Claude, logo…),
un Claude déguisé en surgit, lance-lui une **Prompt Ball** et complète ton **Claudédex**.

## Jouer

1. Ouvre l'app sur ton téléphone (HTTPS obligatoire pour la caméra) et touche **Partir en chasse**.
2. Vise une icône Claude et garde le téléphone stable environ ½ seconde : l'anneau blanc se remplit, puis un Claude déguisé apparaît au-dessus de l'icône.
3. **Glisse la Prompt Ball vers le haut** en visant le monstre. L'anneau coloré pulse : lancer quand il est petit donne « Super ! » ou « Excellent ! » et augmente les chances de capture.
4. La balle tremble jusqu'à 3 fois… capturé ! Ou il s'échappe, voire s'enfuit.

Pas d'icône sous la main ? Ouvre [`target.html`](target.html) sur un ordinateur : elle affiche une étincelle orange qui sert de cible.

- **🎯 Calibrer** : touche le bouton puis l'icône à l'écran ; la couleur cible s'adapte à ta caméra et à ton écran. Appui long (ou « Comment jouer ») pour réinitialiser.
- **👁 Vue détection** : montre le masque de couleur et la tache détectée, pratique pour comprendre ce qui se passe.
- **Mode démo** : `index.html?demo` simule une icône, pour tester sans caméra (sur ordinateur).
- Les Prompt Balls se rechargent à raison d'une par minute (max 20) ; chaque nouvelle entrée du Claudédex rapporte +3 balls.

## Le Claudédex

17 déguisements répartis en 5 raretés (Commun → Légendaire). Plus un Claude est rare, plus il est dur à capturer, plus il esquive et plus il a de chances de s'enfuir.
Certains sont saisonniers (le **Claude Père Noël** n'apparaît qu'en décembre 🎅).

Ajouter un déguisement : ajoute une entrée dans `MONSTERS` (`js/monsters.js`). Un costume est fait de calques SVG
(`back` derrière le corps, `under` sur le corps sous le visage, `front` par-dessus) dans le repère `viewBox="0 -50 200 260"`,
centre du corps en (100, 115), rayon 62. Options : `body`/`ray` (couleurs), `eyes` (`normal`, `square`, `determined`, `none`),
`mouth` (`smile`, `smirk`, `none`), `cheeks: false`, `months: [11]` (saisonnier, mois 0–11).

## Comment marche la détection

Pas de machine learning : `js/detector.js` réduit chaque image de la caméra à 160 px de large, garde les pixels dont la
teinte est proche de l'orange Claude (≈ #D97757, teinte ≈ 15°) avec assez de saturation et de luminosité, puis cherche la
plus grosse tache connexe (en y rattachant les petites taches voisines : les branches de l'étincelle). La tache doit avoir
une taille et une forme plausibles, et rester stable une douzaine d'images d'affilée pour qu'un monstre apparaisse.
C'est rapide, ça marche hors ligne, mais un objet de la même couleur (orange terre cuite) peut aussi déclencher une
apparition : c'est le prix de la simplicité (et une forme de bonus caché 😄).

## Lancer en local

Aucune dépendance ni build : ce sont des fichiers statiques.

```bash
python3 -m http.server 8080     # ou : npm start
# puis http://localhost:8080          (la caméra marche sur localhost)
# ou   http://localhost:8080/?demo    (sans caméra)
```

Pour tester sur téléphone, il faut du **HTTPS** : déploie sur GitHub Pages (ci-dessous) ou utilise un tunnel HTTPS
(par ex. `npx localtunnel --port 8080` ou `cloudflared tunnel --url http://localhost:8080`).

## Déployer sur GitHub Pages

Settings → Pages → *Deploy from a branch* → choisis la branche et le dossier `/ (root)`.
L'app sera servie en HTTPS et installable (« Ajouter à l'écran d'accueil »).
Pense à incrémenter `VERSION` dans `sw.js` à chaque mise en ligne pour que les joueurs reçoivent la mise à jour.

## Structure

```
index.html            écrans : accueil, chasse (AR), Claudédex
target.html           page cible à afficher sur un ordinateur
css/style.css
js/app.js             boucle de jeu, caméra, lancer, capture, interface
js/detector.js        détection de l'icône orange dans le flux vidéo
js/monsters.js        catalogue + dessin SVG procédural des Claude déguisés
js/store.js           sauvegarde locale (balls, Claudédex, calibration)
sw.js                 service worker (hors ligne)
manifest.webmanifest  manifeste PWA
scripts/gen-icons.mjs régénère les icônes PNG (Playwright)
```

---

Projet de fan, non officiel. Claude est une marque d'Anthropic.
