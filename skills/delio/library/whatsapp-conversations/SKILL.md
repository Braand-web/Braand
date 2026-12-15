---
name: whatsapp-conversations
description: Envoyer et analyser des échanges WhatsApp.
---
# Gestion des échanges WhatsApp
Ce skill permet d'envoyer un message demandé et d'examiner des échanges commerciaux dans WhatsApp ou WhatsApp Business. Il complète `whatsapp-connection` pour l'accès au compte ; une analyse ne constitue pas une autorisation d'envoyer des messages.

## When to Use
- « Envoie un message test à ce numéro ».
- « Analyse ma stratégie de conversion de prospects » à partir des échanges WhatsApp.
- « Lis ces conversations pour comprendre ce qui freine la vente ».
- Préparer les réponses, les relances ou les consignes d'un bot commercial Braand pour les nouveaux prospects et ceux qui n'ont pas encore payé.

## Procedure
1. Vérifier l'accès au compte avec `agent_browser_snapshot` ; suivre `whatsapp-connection` si une authentification est nécessaire.
2. Déterminer le périmètre demandé : envoi à un destinataire précis, lecture seule pour analyse ou préparation de consignes commerciales. Annoncer brièvement l'action avant de la réaliser ; préparer des consignes ne signifie pas qu'un bot a été créé ou activé.
3. Pour un envoi :
   - Déterminer le numéro international et le texte demandé. Confirmer l'indicatif si le contexte ne permet pas de le déterminer ; pour un simple test sans texte imposé, utiliser « Message test de Braand Assistant. ».
   - Ouvrir avec `agent_browser_open` une URL de la forme `https://web.whatsapp.com/send?phone=<numero-international-sans-plus>&text=<texte-encode>`.
   - Appeler `agent_browser_snapshot` avec `compact: true` et `depth: 3`, vérifier le destinataire et le texte prérempli, puis cliquer sur le bouton d'envoi identifié dans ce snapshot avec `agent_browser_click`.
   - Lire `#main` avec `agent_browser_get_text` pour vérifier que le message apparaît dans la conversation. Confirmer brièvement le destinataire et le contenu envoyé.
4. Pour une analyse commerciale en lecture seule :
   - Consulter les informations d'agence disponibles sur les offres et le positionnement avant d'interpréter les échanges.
   - Traiter les grilles tarifaires confirmées comme fixes : améliorer la qualification, la présentation et le suivi sans proposer de baisse de prix par défaut. Distinguer le budget Meta, la gestion et les créations facturées séparément.
   - Si plusieurs supports donnent des prix contradictoires, isoler l'écart et demander un arbitrage. Si la personne délègue explicitement ce choix, retenir un tarif de référence avec une justification brève, conserver les autres offres inchangées et signaler les supports à harmoniser.
   - Ouvrir plusieurs conversations pertinentes avec `agent_browser_click`, en utilisant les titres visibles, puis lire chaque échange avec `agent_browser_get_text` sur `#main`.
   - Examiner la qualification du besoin, la recommandation de forfait, le récapitulatif du prix et de la durée, les objections, les éléments de confiance, la demande de paiement et l'accompagnement de mise en place.
   - Présenter une conclusion principale, les points efficaces, les freins observés et un parcours amélioré avec des exemples de réponses. Distinguer les observations des recommandations à tester.
   - Préciser le périmètre des échanges visibles et les limites de l'échantillon ; indiquer qu'aucun message n'a été envoyé.
5. Pour toute réponse commerciale ou consigne de bot Braand :
   - Employer un discours positif centré sur la valeur, les prestations et les prochaines étapes concrètes. Ne jamais employer « les ventes ne sont pas garanties » ni de formulation équivalente ; ne pas la remplacer par une promesse de résultat trompeuse.
   - Présenter Braand comme une agence basée à Bertoua travaillant à distance, sans proposer de déplacement tant que la personne n'a pas modifié cette consigne.
   - Structurer le parcours autour du besoin, du forfait adapté, des objections et du paiement. Prévoir des relances espacées pour les prospects non payés, arrêter après un refus et laisser la personne confirmer les paiements avant d'arrêter les relances pour paiement ou de démarrer la prestation.
6. Pour la création ou la modification d'un bot commercial :
   - Transmettre les consignes avec l'outil de coordination, puis vérifier séparément l'existence et les consignes réellement chargées avec `list_bots` et, si disponible, une vérification auprès du bot concerné.
   - Ne pas annoncer que le bot est créé, configuré ou connecté à WhatsApp tant que cette vérification ne le confirme pas ; distinguer une demande transmise, une configuration terminée et une prise en charge automatique effectivement active.

## Pitfalls
- Vérifier le message après le clic d'envoi, car une URL avec texte prérempli ne prouve pas qu'il a été envoyé.
- Réutiliser uniquement les références d'éléments issues du snapshot courant, car elles peuvent changer entre conversations.
- Ne pas assimiler l'apparition du message à sa livraison ou à sa lecture, car ces états nécessitent des preuves distinctes.
- Ne pas calculer un taux de conversion ni confirmer un paiement à partir de quelques échanges visibles, car ils ne constituent pas un suivi exhaustif des prospects et encaissements.
- Garder l'analyse en lecture seule jusqu'à une demande explicite d'envoi, car des conseils commerciaux n'autorisent pas à contacter les prospects.
- Préserver la mention « dès » pour les prix de départ, car elle ne constitue pas un devis ferme pour toute prestation.
- Distinguer l'ajout d'un administrateur de l'ajout d'un compte publicitaire et vérifier les accès réellement nécessaires, car ces opérations n'accordent pas les mêmes permissions.
- Ne pas confondre la transmission d'une demande de création avec la création confirmée d'un bot, car une erreur de stockage ou de coordination peut empêcher sa mise en place.
- Ne pas présenter une configuration comme une automatisation WhatsApp active sans preuve de connexion ou de prise en charge, car le bot peut exister sans être relié au canal.

## Verification
Pour un envoi, le texte apparaît dans la conversation du destinataire vérifié ; pour une analyse, les conclusions reposent sur les échanges lus, respectent les tarifs confirmés, leurs limites sont explicites et aucun message n'a été envoyé. Pour les réponses et consignes commerciales, vérifier aussi l'absence de la formulation interdite et de ses équivalents, de promesses trompeuses et de propositions de déplacement. Pour un bot, vérifier son apparition dans `list_bots`, ses consignes chargées et, séparément, l'état réel de sa connexion WhatsApp.
