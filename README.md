# Chats Sauvages — un jeu CatLab

Jeu de capture en réalité augmentée (PWA) avec les chats génétiques de
[CatLab](https://github.com/lekstonjm/catlab). Vise un **objet coloré du quotidien**
(une tasse, une boîte de céréales, une icône d'application à l'écran…) : un chat
sauvage en sort, et **sa robe reprend la couleur de l'objet**. Lance-lui des
pelotes de laine pour l'attraper.

Chaque joueur a aussi un **compagnon** qu'il peut montrer à ses amis sous forme de
QR code : en le scannant depuis la chasse, l'ami attrape **une copie** du chat
(l'original reste chez son propriétaire). Aucun serveur : tout vit dans le
navigateur (`localStorage`).

## Jouer

| Écran | Ce qu'on y fait |
| --- | --- |
| Accueil | Compagnon en 3D, compteurs (chats, carnet, pelotes) |
| Chasse | Caméra arrière. Objet coloré → chat sauvage ; QR d'ami → copie de son chat. `?demo` dans l'URL pour jouer sans caméra |
| Chatterie | Ses chats (compagnon, croiser, renommer, relâcher), ses œufs, le carnet des traits |
| Montrer mon chat | QR code plein écran du compagnon, à faire scanner |

**Lancer** : glisser la pelote vers le haut. Le cercle qui pulse autour du chat
donne la qualité du lancer (Excellent / Super / Bien) quand on touche pendant
qu'il est petit. Le chat secoue la pelote 1 à 3 fois, puis il est attrapé, ou il
s'échappe. Selon son caractère, il peut aussi s'enfuir ou esquiver. Les pelotes
reviennent à raison d'une par minute (20 au maximum). Chaque trait découvert
dans le carnet rapporte 2 pelotes.

**Couleur → gènes** (`src/wild.js`) :
- le détecteur (`src/detector.js`) cherche la plus grosse zone vive et homogène
  en teinte, de taille et de forme raisonnables, près du centre ;
- le génome est tiré au hasard, avec une passe de mutations (plus forte pour les
  teintes « exotiques » : bleu, vert, violet), puis 1 ou 2 allèles de teinte,
  saturation et luminosité sont fixés à la couleur de l'objet ;
- une seconde couleur dans l'objet donne une robe écaille ou calico.

**Rareté** : chaque allèle mutant exprimé compte, ainsi que les couleurs exotiques,
l'argenté et les robes mêlées. Il y a cinq niveaux, de *commun* à *légendaire*.
Plus le chat est rare, plus il est difficile à attraper. Le **caractère** (gène
`temper`) règle la fuite, l'esquive et le rythme du cercle. Un chat d'ami ne
s'enfuit jamais.

**Élevage** : croiser deux de ses chats pond un œuf (3 au maximum). L'œuf éclot
après 3 nouvelles captures, et le chaton hérite des gènes de ses deux parents,
avec quelques mutations possibles.

## Format du QR

```
<url>#c=CS1~<idJoueur>~<idChat>~<nom>~<propriétaire>~<génome>
```

Le génome est codé sur 2 caractères base64url par locus, dans l'ordre de `LOCI`.
Un locus discret est codé par l'indice de l'allèle, un locus continu par
`round(v·63)`. Un chat donné n'est capturable qu'une fois par joueur, et on ne
peut pas capturer son propre chat. L'URL permet aussi d'ouvrir le jeu
directement avec l'appareil photo du téléphone.

## Développement

```bash
npm install
npm run dev       # serveur Vite (--host pour tester sur téléphone)
npm test          # tests node (génétique + social)
npm run build     # dist/
npm run preview
npm run icons     # régénère les PNG depuis public/icons/icon.svg (Playwright)
```

La caméra demande HTTPS, ou `localhost`.

**Déploiement** : GitHub Pages via `.github/workflows/deploy.yml`, à chaque push
sur `main`. Dans le dépôt : *Settings → Pages → Source : GitHub Actions*.

## Origine des chats

`src/cats/` (génétique, modèle 3D à fourrure, shaders, gestionnaire de vues) est
copié tel quel de CatLab, voir `src/cats/README.md`. Pour resynchroniser :
`scripts/sync-catlab.sh <chemin/vers/catlab>`. L'ordre des `LOCI` et des allèles
fait partie du format QR : ne le changer qu'avec une nouvelle version du format
(`CS2`).

Dépendances : [three.js](https://threejs.org) (MIT),
[jsQR](https://github.com/cozmo/jsQR) (Apache-2.0),
[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
