---
name: creasy-video-creation
description: Créer des vidéos de démonstration produit via Creasy.
---

# Création de vidéos produit avec Creasy

Cette skill couvre la création de bout en bout d'une vidéo de démonstration produit avec le serveur Creasy : obtenir une URL publique de la vraie photo, choisir le template, le personnage démonstrateur et la voix, valider le script et le plan de scènes, puis lancer la génération seulement après consentement explicite. Elle ne couvre ni les autres connecteurs (Higgsfield), ni la prospection commerciale, ni les demandes hors périmètre — déléguer celles-ci (ex. via `mcp__agents__coordinate_bots`).

## When to Use
- « crée une vidéo » / « cree une video » avec des photos produit jointes
- « continu avec la vidéo » / « lance » pour avancer ou autoriser la génération
- Toute demande de vidéo de démonstration produit passant par Creasy

## Procedure
1. Lire les photos jointes et la fiche produit ; identifier le produit, la marque, la société et le lieu (ex. BIOFORCE, STAGRI SARL, Douala – Cameroun).
2. Consulter les templates : `mcp__getcreasy__list_templates`, puis `mcp__getcreasy__get_template` pour le template démonstration produit avec voix off.
3. Publier la vraie photo produit sur le site officiel via `mcp__agents__publish_page`, puis obtenir une URL directe avec `mcp__agents__read_public_url`. Creasy a besoin d'une URL publique de la vraie image (fond retiré).
4. Créer le projet : `mcp__getcreasy__create_project`.
5. Choisir un personnage démonstrateur dans `mcp__getcreasy__list_characters`. Déléguer la lecture du catalogue complet à un sous-agent (outil Agent) pour ne pas surcharger le contexte principal ; retenir le profil démonstrateur (ex. Ousmane).
6. Choisir la voix : `mcp__getcreasy__list_voices` (ex. ElevenLabs).
7. Rédiger le script UNIQUEMENT à partir de la fiche — aucun prix ni chiffre inventé. Le faire valider par Creasy.
8. Rédiger le plan de scènes au format exact requis, puis le faire valider par Creasy.
9. Vérifier la durée totale calculée par rapport au temps disponible sur le compte. Si elle dépasse le plafond (ex. 38 s pour 30 s disponibles), raccourcir le script et resoumettre le plan.
10. Confirmer le devis (durée, format vertical 9:16, nombre de scènes/mini-plans, casting, plafond de coût).
11. Demander un accord explicite (« lance ») avant toute consommation de crédits ; ne pas lancer la génération sans cet accord.
12. Après le lancement, obtenir et vérifier la vidéo réelle ; renvoyer la vidéo finale avec son chemin de fichier.

## Pitfalls
- N'inventer aucun prix, chiffre ou allégation absent de la fiche — ancrer le script strictement dans la fiche fournie, car des données fabriquées décrédibilisent le produit.
- Toujours vérifier la durée calculée par rapport au temps disponible avant de finaliser — un plan trop long est rejeté, donc raccourcir le script pour rentrer dans le plafond.
- Obtenir un consentement explicite avant de consommer des crédits — la génération dépense des ressources, donc exiger la confirmation « lance ».
- N'annoncer la vidéo comme terminée qu'après l'avoir réellement obtenue et vérifiée — ne jamais promettre un chemin de fichier non produit.
- Déléguer la lecture des catalogues volumineux à un sous-agent — déverser le catalogue complet des personnages dans le contexte principal le gaspille.

## Verification
- Vérifier que le fichier vidéo final existe au chemin renvoyé et que sa durée et son format correspondent au devis validé.
