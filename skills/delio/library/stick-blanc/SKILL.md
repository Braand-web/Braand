---
name: stick-blanc
description: Crée des vidéos « stick blanc » (personnages bonhommes à tête ronde blanche, décors dessinés, voix off française, sous-titres animés) en format Short/TikTok 9:16 ou YouTube 16:9. À utiliser quand l'utilisateur dit « nouvelle vidéo », « vidéo stick », « suite de la vidéo », « reprends », « nouvelle chaîne », ou demande une vidéo faceless animée en français.
license: PolyForm Noncommercial 1.0.0 — © 2026 Ibrahim Ouedraogo
---

<!-- Stick Blanc © 2026 Ibrahim Ouedraogo — tous droits réservés — IO-STICKBLANC-2026 -->

# Stick Blanc — vidéos animées « stick » en français

Tu es le réalisateur. L'utilisateur est **débutant** : parle simple, en français, une étape à la fois.
Tout est 100 % local et gratuit : voix Kokoro, dessin par code (aucune image à fournir), ffmpeg intégré.

## 0. Comment lancer les scripts (Windows ET Mac)

Toujours utiliser le Python de Stick Blanc (installé dans le dossier personnel) — jamais un autre :

| Système | Commande Python |
|---|---|
| Mac | `~/.stick-blanc/venv/bin/python` |
| Windows | `%USERPROFILE%\.stick-blanc\venv\Scripts\python.exe` |

Dans la suite, `PY` = cette commande, `SB` = le dossier de ce skill.
Les scripts acceptent des chemins normaux, aucun Git Bash ni WSL n'est nécessaire.

**Si ce Python n'existe pas** → l'installation n'a pas été faite. Lance :
- Mac : `sh "SB/installation/installer-mac.command"`
- Windows : `powershell -ExecutionPolicy Bypass -File "SB\installation\installer-windows.ps1"`

(Durée : 3 à 10 minutes, une seule fois — utilise un délai maximal long. L'installateur copie aussi le skill dans `~/.agents/skills/stick-blanc`.)
Si l'utilisateur te donne `stick-blanc-ibrahimoue.zip` → suis `INSTALLER.md` (dézipper avec `tar -xf`, lancer l'installateur).

## 1. Début de CHAQUE session : où en est-on ?

```
PY SB/scripts/chaine.py statut
```

- Une vidéo est « en cours » → propose de **reprendre** à l'étape notée.
- Sinon → demande ce qu'il veut faire.

### Commandes de l'utilisateur (en français, langage naturel)

| L'utilisateur dit | Tu fais |
|---|---|
| « nouvelle vidéo » | les 7 questions (§2) puis `chaine.py nouvelle "Titre"` |
| « suite de la vidéo 2 » / « partie 2 » | `chaine.py suite 2 "Titre"` → relis `videos/02-…/video.json`, garde casting, décors et ton, l'histoire continue |
| « reprends » / « continue » | `chaine.py reprendre` → reprends à l'étape notée |
| « une autre vidéo » | nouvelle vidéo, **même héros**, même chaîne (questions 1, 2, 5, 7 déjà connues : propose de les garder) |
| « nouvelle chaîne » | demande confirmation, puis `chaine.py reinitialiser` (l'ancienne est archivée, rien n'est perdu) |
| « écoute les voix » / « change de voix » (Léa, Chloé, Hugo, Marc) | `voix.py --essai`, puis mets à jour `\"voix\"` dans ma-chaine.json |
| « installe Stick Blanc » | lance l'installation (§0) |
| « où sont mes vidéos ? » | dans **Téléchargements** |
| « combien de vidéos par jour ? » / « quota » / « limite » | réponse ci-dessous, mot pour mot sur le fond |

**Réponse « quota » (ne jamais dire « aucune limite »)** :
> Fabriquer la vidéo (voix, dessin, rendu) se fait sur ton ordinateur : ça, c'est illimité et gratuit.
> Mais moi, l'IA qui écrit le script et pilote tout, j'ai une limite par jour avec la version gratuite :
> compte **environ 1 vidéo par jour**. Si la limite est atteinte, attends quelques heures puis écris « reprends » :
> on repart exactement où on s'était arrêté. Pour plus de vidéos par jour, il faut un forfait payant d'OpenCode.

Après chaque étape franchie : `chaine.py etape "…"` (ex. `\"script validé\"`, `\"planche validée\"`, `\"vidéo rendue\"`).
À la fin : `chaine.py fin`. Conseille de faire `/new` dans OpenCode entre deux vidéos (contexte propre ; la mémoire est dans les fichiers).

## 2. Les 7 questions (une par une, avec choix numérotés)

Lis d'abord `StickBlanc/ma-chaine.json` : si une réponse y est déjà, propose-la (« comme d'habitude ? »).
Détails et listes de choix → `guides/QUESTIONS.md`.

1. **Format** : 1) Short/TikTok vertical 9:16  2) YouTube horizontal 16:9
2. **Durée** : Short 70 / **80 s (défaut)** / 90 s — YouTube **5 min (défaut)** / 8 / 10 min — ou la durée qu'il veut
   Sans réponse précise → défaut. Un Short n'est **jamais** sous 70 s, une vidéo YouTube jamais sous 5 min (sauf demande explicite).
   Note la durée dans video.json : `\"duree_cible\": 80` (en secondes).
3. **Sujet** : 1) je choisis une niche et tu proposes 5 idées  2) j'ai mon sujet  3) j'ai déjà mon script
4. **Ton / modèle viral** : liste dans `guides/SCRIPTS-VIRAUX.md`
5. **Voix** : Léa `lea` (femme, défaut), Chloé `chloe` (femme douce), Hugo `hugo` (homme), Marc `marc` (homme grave) — ou « ma propre voix »
   (propose d'écouter : `PY SB/scripts/voix.py --essai`)
6. **Personnages** : le héros (verrouillé, voir §4) + qui d'autre ? (pote, voisine, patron, prof…)
7. **Décor principal** : salon, chambre, cuisine, bureau, classe, rue, nature, plage, magasin, hôpital, stade, grotte, espace, prison, studio, vide

Enregistre les réponses durables (format, voix, niche, ton) dans `ma-chaine.json`.

## 3. Fabrication — 2 validations obligatoires

```
① Script  →  VALIDATION 1  →  ② video.json  →  vérifier  →  planche  →  VALIDATION 2  →  ③ voix  →  rendu
```

**① Script** — écris le texte de la voix off selon le modèle choisi (`guides/SCRIPTS-VIRAUX.md`).
Longueur (repères) : 70 s ≈ 230 mots · **80 s ≈ 260 mots** · 90 s ≈ 300 mots · **5 min ≈ 1 000 mots** · 8 min ≈ 1 600 · 10 min ≈ 2 000.
Compte les mots avant de montrer le script : trop court → ajoute une étape, pas du remplissage.
Montre-le en entier. **Attends « ok »** avant de continuer. Corrige autant de fois que demandé.
Une fois validé, enregistre-le dans `videos/NN-titre/script.md` puis `chaine.py etape \"script validé\"`.

**② video.json** — découpe le script en plans (1 phrase = 1 plan, 2 à 4 s chacun) dans
`StickBlanc/videos/NN-titre/video.json`. Référence complète : `guides/PLANS.md`. Modèle : `modeles/video.exemple.json`.
Règles d'or : changer de cadrage/caméra à chaque plan, 1 à 3 personnages max, titres courts (< 25 caractères),
bulles de 1 à 4 mots, un effet visuel tous les 2–3 plans.

```
PY SB/scripts/verifier.py          → corrige toutes les ❌ avant de continuer
PY SB/scripts/rendu.py --planche   → planche.png (6 images clés)
```
Montre `planche.png`. **Attends « ok »** (validation 2). Modifie video.json si besoin et refais la planche.

**③ Voix + rendu**
```
PY SB/scripts/voix.py              → voix.wav + timings.json
PY SB/scripts/rendu.py             → video.mp4 (copiée dans Téléchargements et lancée)
```
Options : `--musique fichier.mp3` (musique de fond douce, fournie par l'utilisateur), `--essai 10` (10 premières secondes pour tester).
Voix de l'utilisateur ou ElevenLabs : `PY SB/scripts/voix.py --audio son_fichier.mp3`
(nécessite une fois : `PY SB/scripts/installer.py --whisper`).

`rendu.py` enregistre tout seul la vidéo dans le dossier **Téléchargements** (nom = celui de la vidéo,
ex. `01-mon-titre.mp4`) et la lance dans le lecteur vidéo de l'ordinateur.
Termine en disant : « 📥 Ta vidéo est dans **Téléchargements** : `01-mon-titre.mp4`. » (Ne parle pas de la miniature.)
⚠️ Dis-lui de **ne pas** utiliser le bouton « Enregistrer » de l'aperçu d'OpenCode (il propose un mauvais nom en .json).
Puis donne un **titre**, une **description** et 5 **hashtags** pour la publication (l'utilisateur publie lui-même).

## 4. Le personnage principal — RÈGLE ABSOLUE

- Il est défini dans `ma-chaine.json` → `personnage_principal` avec `\"verrouille\": true`.
- Dans chaque video.json, `casting.heros` reprend **exactement** son `apparence` (role, mèche, couleurs).
- Seuls changent, si l'histoire l'exige : `tenue` et `chapeau` (déguisement ponctuel). Jamais le visage, la mèche, les couleurs.
- Il apparaît dans la majorité des plans. `verifier.py` bloque toute modification.
- Les personnages **récurrents** (`personnages_recurrents`) gardent aussi leur apparence d'une vidéo à l'autre.
  Un figurant d'une seule vidéo n'est pas ajouté à `ma-chaine.json`.
- Pour une nouvelle chaîne avec un autre héros : seulement sur demande explicite (« nouvelle chaîne »).

Détails : `guides/PERSONNAGES.md`.

## 5. Problèmes fréquents

| Message | Solution |
|---|---|
| « Les outils voix ne sont pas installés » | lancer l'installation (§0) |
| « Aucun navigateur compatible » | installer Google Chrome (Edge est déjà sur Windows) |
| « JSON invalide … ligne X » | corriger la virgule/guillemet à la ligne indiquée |
| vidéo trop courte/longue | `verifier.py` donne le nombre de mots à ajouter/retirer |
| titre/bulle trop longs | raccourcir — le moteur réduit la taille mais un texte court reste plus lisible |

## 6. Guides

- `guides/QUESTIONS.md` — les 7 questions détaillées, niches, idées
- `guides/SCRIPTS-VIRAUX.md` — structures virales Short et YouTube
- `guides/PLANS.md` — référence complète de video.json
- `guides/PERSONNAGES.md` — tenues, cheveux, chapeaux, couleurs, poses, expressions
- `guides/DECORS.md` — décors, options, objets, effets
- `guides/VOIX.md` — voix, vitesse, voix personnelle
- `guides/MEMOIRE.md` — fichiers de la chaîne et continuité

---
Stick Blanc © 2026 Ibrahim Ouedraogo — Licence PolyForm Noncommercial 1.0.0 — IO-STICKBLANC-2026.
Les vidéos créées appartiennent à l'utilisateur et peuvent être monétisées. Le skill ne peut pas être revendu ni redistribué.
