---
name: whatsapp-connection
description: Connecter et vérifier WhatsApp dans le navigateur ou via une intégration officielle.
---
# Connexion WhatsApp
Ce skill permet de connecter WhatsApp ou WhatsApp Business dans le navigateur intégré, de vérifier l'accès réel et d'orienter vers une intégration officielle lorsque l'automatisation est nécessaire. Il ne donne pas mandat pour envoyer des messages ou gérer les conversations, et une connexion navigateur ne constitue pas une API exploitable par un bot.

## When to Use
- « Lance la connexion » après une demande d'accès à WhatsApp.
- « Connecte mon WhatsApp Business » ou « peux-tu accéder à mon WhatsApp ? ».
- « Mon WhatsApp est-il toujours connecté ? » ou « garde toujours connecté ».
- La personne fournit son numéro pour lancer une connexion par numéro plutôt que par QR code.
- La personne demande une autre méthode de connexion, une API WhatsApp ou l'automatisation d'un bot commercial.

## Procedure
1. Pour une connexion navigateur, ouvrir `https://web.whatsapp.com/` avec `agent_browser_open`, puis appeler `agent_browser_snapshot` avec `depth: 2` et `compact: true` pour constater l'état actuel. Pour une simple vérification, répondre directement si la liste des conversations s'affiche ; ne pas relancer l'authentification inutilement.
2. Si une authentification est nécessaire :
   - Vérifier l'option « Rester connecté » si elle est proposée et l'activer si la personne souhaite conserver la session. Ne pas affirmer qu'elle est activée sans l'avoir constaté.
   - Pour le QR code, appeler `request_sign_in` avec ce site et demander à la personne de scanner le QR code depuis **WhatsApp → Appareils connectés → Connecter un appareil**, puis de cliquer sur **Terminé**.
   - Si la personne choisit la connexion par numéro, prendre un snapshot courant, cliquer sur l'option correspondante avec `agent_browser_click`, puis reprendre un snapshot pour identifier le champ. Déterminer le numéro international à partir du contexte ou faire préciser l'indicatif, le saisir avec `agent_browser_fill`, puis cliquer sur le bouton de poursuite identifié dans le snapshot courant.
   - Pour la connexion par numéro, appeler `request_sign_in` et demander à la personne de saisir sur son téléphone le code affiché dans le navigateur intégré, puis de cliquer sur **Terminé**. Ne pas lui demander de transmettre ce code dans le chat.
3. Après son retour, appeler `agent_browser_snapshot` avec `depth: 2` et `compact: true` pour vérifier que la liste des conversations s'affiche.
4. Confirmer brièvement la connexion uniquement après cette vérification. Préciser si aucun message n'a été envoyé ; ne mentionner le compte connecté que si son identité est effectivement visible.
5. Si l'objectif est l'automatisation ou l'accès d'un bot, expliquer que WhatsApp Web sert à une session navigateur tandis que l'intégration durable passe par la **WhatsApp Business Platform**, notamment Cloud API ou un fournisseur officiel comme Respond.io, 360dialog ou Twilio. Pour conserver l'application WhatsApp Business sur le téléphone, vérifier l'éligibilité à la coexistence ; ne pas la garantir.
6. Séparer les besoins : Postiz peut centraliser la programmation de publications selon ses intégrations disponibles, mais ne remplace ni la WhatsApp Business Platform pour les conversations ni la Meta Marketing API pour les campagnes publicitaires. Vérifier les capacités et tarifs actuels du service avant de recommander une combinaison.

## Pitfalls
- Réessayer `agent_browser_open` après un échec ponctuel lorsque la personne demande de lancer la connexion, car un premier échec ne prouve pas une indisponibilité durable.
- Distinguer l'ouverture du site de l'authentification réussie, car seule l'interface connectée confirme l'accès.
- Vérifier la session à nouveau lorsqu'on demande si elle est toujours connectée, car une connexion antérieure ne prouve pas l'accès actuel.
- Conserver la session souhaitée sans promettre une connexion permanente, car l'option « Rester connecté » n'empêche pas toute expiration ou déconnexion.
- Reprendre un snapshot après une navigation ou un clic échoué et utiliser ses nouvelles références, car les références d'éléments précédentes peuvent devenir obsolètes.
- Laisser la personne effectuer elle-même l'authentification avec `request_sign_in`, sans demander de code de connexion dans le chat.
- Ne pas annoncer une reconnexion après la seule génération d'un code, car elle reste en attente de validation sur le téléphone et de vérification dans le navigateur.
- Ne pas envoyer de message lors d'une simple connexion, car connecter un compte n'autorise pas à contacter ses interlocuteurs.
- Ne pas présenter Postiz comme une solution WhatsApp ou comme un remplacement des autorisations Meta, car programmation sociale, conversations WhatsApp et publicité Meta reposent sur des interfaces distinctes.
- Présenter les fournisseurs tiers comme des options à vérifier et non comme une activation déjà disponible, car l'éligibilité, les frais et la coexistence dépendent du compte et du numéro.

## Verification
Un snapshot pris après l'authentification affiche la liste des conversations plutôt que l'écran de connexion. Pour une recommandation d'intégration, elle distingue clairement WhatsApp Web, WhatsApp Business Platform, Meta Marketing API et les capacités réelles de Postiz, avec les points d'éligibilité et de coût restant à vérifier.
