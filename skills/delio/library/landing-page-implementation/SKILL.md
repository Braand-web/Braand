---
name: landing-page-implementation
description: Créer et vérifier des landing pages de conversion pour Braand.
---
# Implémentation de landing pages
Ce skill couvre la création de landing pages courtes, orientées conversion, pour Braand. Il inclut l’intégration de l’identité visuelle, des offres, des liens WhatsApp et des contrôles desktop/mobile. Il ne remplace pas une stratégie commerciale complète ni une intégration WhatsApp automatisée.

## When to Use
- « Crée une mini landing page pour mon agence ».
- « Ajoute des visuels et mon logo à la landing ».
- « Vérifie l’affichage de ma landing page ».
- « Adapte ou clone la structure d’un site de référence pour Braand ».

## Procedure
1. Définir les hypothèses de départ : petites entreprises et porteurs de projets au Cameroun, action principale par WhatsApp, travail à distance depuis Bertoua et tarifs confirmés.
2. Si un site de référence est fourni, l’analyser avec REA et le navigateur pour relever sa structure, ses sections, ses interactions et sa logique de conversion ; reprendre uniquement les principes utiles, avec des textes, visuels et une identité propres à Braand.
3. Construire une page courte avec un hero clair, les offres, la méthode, les éléments de confiance, une FAQ et plusieurs appels à l’action WhatsApp.
4. Respecter l’identité officielle de Braand : logo original bleu avec symbole blanc, sans le redessiner ni le remplacer par une approximation.
5. Si aucun visuel raster n’est disponible ou que la génération d’images échoue, créer des visuels vectoriels cohérents avec la marque et les intégrer comme assets locaux.
6. Référencer les assets avec des chemins relatifs robustes, puis vérifier chaque fichier et chaque occurrence du logo dans l’en-tête, le hero, le pied de page et l’icône du site.
7. Après chaque modification importante, vérifier que le fichier cible a réellement été enregistré et contient les nouveaux éléments avant de poursuivre le contrôle visuel.
8. Prévisualiser la page avec `show_html` et, si possible, l’ouvrir dans le navigateur intégré pour contrôler le rendu réel.
9. Vérifier les images avec `agent_browser_eval`, notamment `complete`, `naturalWidth` et `naturalHeight`, puis contrôler les liens WhatsApp, les ancres, le menu mobile et l’absence de débordement horizontal.
10. Corriger les problèmes de contraste, de hiérarchie visuelle ou de visibilité du logo, puis recharger et vérifier à nouveau avant de livrer le fichier.

## Pitfalls
- Rendre le logo suffisamment visible dans le hero en plus de l’en-tête et du pied de page, car un logo techniquement chargé peut rester imperceptible dans l’aperçu.
- Vérifier le chemin réel et le chargement du fichier avant de conclure que le logo est absent, car le problème peut venir de sa taille ou de son contraste.
- Ne pas présenter une page comme finalisée avant le contrôle dans un navigateur, car le code peut sembler correct tout en ayant des assets ou des liens défaillants.
- Vérifier que les modifications sont effectivement écrites dans le fichier avant d’annoncer une refonte terminée, car une édition proposée ou interrompue peut ne pas avoir été enregistrée.
- Ne pas copier les textes, visuels ou l’identité d’un site de référence, car l’adaptation doit rester originale et cohérente avec Braand.
- Conserver les prix confirmés et l’activité à distance depuis Bertoua, car la landing doit rester cohérente avec le positionnement commercial.
- Prévoir une alternative vectorielle lorsque la génération d’images n’est pas disponible, car l’absence d’images raster ne doit pas bloquer la livraison.

## Verification
La page s’affiche correctement sur desktop et mobile, les logos et visuels ont des dimensions naturelles valides, les liens WhatsApp fonctionnent, les ancres ne sont pas cassées et aucun débordement horizontal n’est détecté. Le fichier contrôlé contient bien la dernière version enregistrée et, lorsqu’un site de référence a été utilisé, seuls sa structure et ses principes de conversion ont été adaptés.
