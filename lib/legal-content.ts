export type PublicSection = {id:string;title:string;paragraphs:string[];items?:string[];example?:string};
export type PublicPage = {path:string;label:string;title:string;description:string;heading:string;answer:string;sections:PublicSection[];questions:{q:string;a:string}[];related:string[];legal:true};
export const LEGAL_CONTENT: PublicPage[] = [
  {
    path:'/conditions-utilisation',label:'Conditions d’utilisation',legal:true,
    title:'Conditions d’utilisation de Braand',description:'Version provisoire des conditions d’utilisation de Braand : accès, contenus, actions des agents, crédits et contact. Informations de l’exploitant à compléter.',
    heading:'Conditions d’utilisation de Braand',
    answer:'Cette version décrit les règles de fonctionnement et d’usage de Braand. Elle reste provisoire : l’identité complète de l’exploitant, son établissement et les conditions commerciales applicables ne sont pas encore renseignés. Les fonctions et les paiements non activés ne sont pas proposés comme disponibles.',
    sections:[
      {id:'service',title:'Objet du service et disponibilité',paragraphs:[
        'Braand est un espace de conversation et de travail avec des agents IA. Il permet, selon les fonctions activées et les droits du compte, de préparer des contenus, des analyses, des ressources et des actions dans des outils connectés.',
        'La présence d’une interface ou d’un guide ne garantit pas l’accès à une fonction. Les connexions, les autorisations, les limites d’exécution et les fonctions expérimentales déterminent les opérations possibles. Une interruption ou une indisponibilité doit être distinguée d’un travail terminé.',
      ]},
      {id:'compte',title:'Compte, accès et usage autorisé',paragraphs:[
        'Utilisez uniquement un compte et des outils pour lesquels vous disposez des autorisations nécessaires. Protégez vos accès et ne communiquez pas de mot de passe, clé API ou code de connexion dans une conversation. Signalez un accès suspect au contact indiqué ci-dessous.',
        'Il n’est pas permis d’utiliser le service pour porter atteinte aux droits d’un tiers, mener une fraude, tenter d’accéder aux données d’un autre utilisateur, contourner les protections ou perturber le fonctionnement du service. Des restrictions techniques peuvent être appliquées pour protéger les comptes et l’infrastructure.',
      ]},
      {id:'ia',title:'Résultats générés et vérification',paragraphs:[
        'Les réponses de l’IA peuvent comporter des erreurs, des omissions ou des éléments inadaptés au contexte. Vérifiez les faits, les sources, les calculs et les droits nécessaires avant une utilisation professionnelle ou une diffusion. Une réponse ne remplace pas un avis professionnel lorsque la décision le requiert.',
        'Un brouillon, un plan ou une recommandation ne prouve pas une publication, un paiement ou une opération externe. Le statut annoncé doit correspondre aux outils effectivement utilisés et aux résultats observés. Les résultats partiels et les limites doivent rester identifiables.',
      ]},
      {id:'actions',title:'Actions, validations et budgets',paragraphs:[
        'Les opérations dans des applications connectées dépendent des permissions du compte et des validations prévues par le service. Une approbation est liée à son contenu et à son périmètre ; elle ne permet pas de modifier librement une destination, une dépense ou une opération.',
        'Les plafonds d’exécution et les crédits disponibles encadrent le travail. Si le résultat d’une opération externe est incertain, son statut doit être vérifié avant une nouvelle tentative. Une instruction provenant d’un document ou d’un outil ne peut pas accorder une nouvelle permission.',
      ]},
      {id:'contenus',title:'Contenus fournis et droits des tiers',paragraphs:[
        'Ne transmettez que des contenus que vous êtes autorisé à utiliser pour la tâche demandée. Respectez les droits d’auteur, les marques, le droit à l’image et les obligations de confidentialité applicables. Demander un contenu proche d’un exemple ne crée pas une autorisation de le reproduire.',
        'Les droits sur un résultat généré dépendent notamment des contenus fournis, des règles applicables et des conditions des services effectivement utilisés. Cette version ne promet ni exclusivité, ni originalité garantie, ni absence de droits de tiers sur tous les résultats.',
      ]},
      {id:'paiements',title:'Forfaits et conditions commerciales',paragraphs:[
        'Les offres et leurs limites se consultent dans Paramètres, puis Facturation. Un prix affiché ne signifie pas que le paiement est ouvert. Les règles applicables à un achat doivent être présentées avant sa confirmation, notamment le prix total, la durée, les taxes éventuelles et les conditions de renouvellement.',
        'Les règles de remboursement sont décrites sur la page Remboursement (/remboursement) : demande par ticket support dans l’application, décision sous 10 jours ouvrés après identification du paiement, aucun transfert d’argent automatique dans l’application. Cette version ne supprime aucun droit impératif du consommateur. [À COMPLÉTER PAR L’EXPLOITANT : régime de TVA/taxes affiché avant paiement]',
      ]},
      {id:'contact',title:'Questions et version du document',paragraphs:[
        'Pour une question sur l’accès, un résultat, un contenu ou une action, ouvrez un ticket dans Paramètres → Aide et raccourcis → Support (première réponse sous 1 jour ouvré pour un blocage de compte ou de paiement, 2 jours ouvrés sinon), ou écrivez à novacore629@gmail.com, contact actuel en attendant [À COMPLÉTER PAR L’EXPLOITANT : adresse e-mail au domaine braand.fun, à créer et tester]. Ne joignez jamais de secret.',
        'Exploitant : [À COMPLÉTER PAR L’EXPLOITANT : identité juridique complète (nom ou dénomination)], [À COMPLÉTER PAR L’EXPLOITANT : pays d’établissement et adresse professionnelle], [À COMPLÉTER PAR L’EXPLOITANT : statut et numéro d’immatriculation, si requis]. [À COMPLÉTER PAR L’EXPLOITANT : droit applicable et juridiction compétente] Aucune juridiction ou clause d’arbitrage n’est inventée dans cette version.',
      ]},
    ],questions:[],related:['/confidentialite','/mentions-legales','/remboursement'],
  },
  {
    path:'/confidentialite',label:'Politique de confidentialité',legal:true,
    title:'Politique de confidentialité de Braand',description:'Informations provisoires sur les données utilisées par Braand : compte, conversations, fichiers, connexions et demandes de confidentialité. Contact par e-mail.',
    heading:'Politique de confidentialité de Braand',
    answer:'Cette version explique les principales catégories de données liées au fonctionnement actuel de Braand. Elle est en cours de finalisation. L’identité du responsable, les bases juridiques, les durées précises et les informations détaillées sur les destinataires et transferts doivent être complétées avant de présenter cette politique comme exhaustive.',
    sections:[
      {id:'donnees',title:'Données liées au fonctionnement du service',paragraphs:[
        'Selon les fonctions utilisées, le service peut traiter l’adresse e-mail du compte, les identifiants de session et d’espace, les conversations, les fichiers transmis, les ressources enregistrées, les réglages et les autorisations données aux outils connectés.',
        'Des informations techniques sont également utilisées pour fournir et protéger le service : événements d’exécution, erreurs, consommation de crédits et éléments nécessaires à la limitation des demandes de connexion. Les informations de paiement et de facturation ne concernent que les parcours effectivement activés.',
      ]},
      {id:'finalites',title:'Pourquoi ces données sont utilisées',paragraphs:[
        'Les usages techniques comprennent la connexion au compte, la mise à disposition de l’espace, le traitement d’une demande, l’accès aux ressources autorisées, le suivi d’exécution et de consommation, ainsi que la protection contre les accès non autorisés.',
        'Cette description des fonctions ne suffit pas à déterminer toutes les bases juridiques applicables. Elles doivent être documentées par l’exploitant pour chaque finalité, selon sa situation et celle des utilisateurs. Aucune base de consentement globale n’est déduite de la seule utilisation du site.',
      ]},
      {id:'prestataires',title:'Services techniques et applications connectées',paragraphs:[
        'Le traitement d’une demande peut faire intervenir les services d’hébergement, de stockage, d’e-mail, d’IA ou d’intégration configurés pour Braand. Les données utiles peuvent aussi être échangées avec une application que vous autorisez à utiliser pour le travail demandé.',
        'L’identité et le rôle des destinataires, les lieux de traitement, les garanties de transfert et les conditions de réutilisation des données doivent être précisés dans la version finalisée et les accords applicables. Cette page ne promet pas une absence de transfert, de sous-traitance ou d’entraînement par tous les services techniques.',
      ]},
      {id:'stockage',title:'Cookies et stockage sur votre appareil',paragraphs:[
        'Le service utilise des mécanismes de session pour la connexion et du stockage local pour certains choix d’interface ou brouillons. Les informations nécessaires à la sécurité de la connexion ont un rôle différent de traceurs publicitaires.',
        'Cette optimisation du référencement n’ajoute ni pixel publicitaire ni outil tiers de suivi marketing. Si de nouvelles finalités de traçage sont introduites, leurs informations et mécanismes de choix devront être adaptés aux règles applicables. Les applications externes peuvent appliquer leurs propres politiques lorsque vous les utilisez.',
      ]},
      {id:'conservation',title:'Conservation et sécurité',paragraphs:[
        'Les accès à l’espace, aux conversations et aux fichiers sont soumis aux contrôles du serveur. Les pages publiques de présentation ne sont pas construites à partir de vos données privées. Une exclusion des moteurs de recherche n’est pas, à elle seule, une protection d’accès.',
        'Durées appliquées ou visées, à valider par l’exploitant [À COMPLÉTER PAR L’EXPLOITANT : durées de conservation validées par catégorie] : conversations et ressources jusqu’à suppression par l’utilisateur ou du compte ; fichiers supprimés purgés après 30 jours ; tickets support conservés 24 mois après fermeture ; sauvegardes chiffrées en rotation 7 quotidiennes + 4 hebdomadaires lorsque la rétention est activée ; pièces financières (factures, journal des crédits, règlements de remboursement) conservées sous forme anonymisée pour les obligations comptables. La suppression du compte efface l’espace personnel et les sessions ; elle ne promet ni suppression instantanée des sauvegardes déjà émises, qui expirent par rotation, ni certification de sécurité.',
      ]},
      {id:'demandes',title:'Exercer une demande de confidentialité',paragraphs:[
        'Vous pouvez exporter vos données (JSON) et supprimer votre compte directement dans Paramètres → Général → Vos données. L’export couvre votre espace personnel et les lignes à votre nom, sans les secrets ; le contenu binaire des fichiers se télécharge depuis l’espace Fichiers. La suppression demande de taper SUPPRIMER et de confirmer votre e-mail ; elle est bloquée tant qu’un abonnement actif, un paiement en vérification ou une opération sur crédits est en cours, et un reçu de suppression vous est remis. Pour toute autre demande, ouvrez un ticket support catégorie Confidentialité ou écrivez à novacore629@gmail.com, sans mot de passe ni clé secrète.',
        'Selon les règles qui vous sont applicables, vous pouvez disposer notamment de droits d’accès, de rectification, d’effacement, de limitation, d’opposition ou de portabilité. Responsable du traitement : [À COMPLÉTER PAR L’EXPLOITANT : responsable du traitement des données et contact confidentialité]. L’autorité compétente dépend de l’établissement de l’exploitant et sera précisée avec cette identité.',
      ]},
    ],questions:[],related:['/mentions-legales','/conditions-utilisation','/remboursement'],
  },
  {
    path:'/mentions-legales',label:'Mentions légales',legal:true,
    title:'Mentions légales de Braand',description:'Informations d’identification provisoires de Braand et contact de l’exploitant. Identité, adresse professionnelle et immatriculation restent à compléter.',
    heading:'Mentions légales de Braand',
    answer:'Braand est le nom du service accessible sur braand.fun. Ces mentions sont provisoires : le seul contact communiqué pour leur rédaction est novacore629@gmail.com. Les informations manquantes sont signalées explicitement et ne sont pas remplacées par des informations fictives.',
    sections:[
      {id:'edition',title:'Édition du service',paragraphs:[
        'Nom du service : Braand. Adresse du site : https://braand.fun. Contact : novacore629@gmail.com.',
        'Exploitant : [À COMPLÉTER PAR L’EXPLOITANT : identité juridique complète (nom ou dénomination)] — [À COMPLÉTER PAR L’EXPLOITANT : pays d’établissement et adresse professionnelle] — [À COMPLÉTER PAR L’EXPLOITANT : statut et numéro d’immatriculation, si requis]. Contact au domaine : [À COMPLÉTER PAR L’EXPLOITANT : adresse e-mail au domaine braand.fun, à créer et tester] (en attendant, le contact Gmail ci-dessus est le seul actif). La responsabilité de publication sera renseignée avec cette identité.',
      ]},
      {id:'hebergement',title:'Infrastructure technique',paragraphs:[
        'L’application utilise actuellement Cloudflare Workers, D1 et R2 pour son exécution, sa base et ses fichiers. Le domaine est enregistré auprès de Hostinger et sa gestion DNS utilise Cloudflare. L’enregistrement du domaine et l’hébergement applicatif sont deux services distincts.',
        'La dénomination et les coordonnées contractuelles exactes de l’entité d’hébergement compétente doivent être reprises depuis les contrats de l’exploitant dans la version finalisée. Les régions de traitement et les autres destinataires ne doivent pas être déduits du seul nom de ces produits.',
      ]},
      {id:'contenus',title:'Contenus et liens',paragraphs:[
        'La description du service précise que les fonctions dépendent des accès et des activations. Les textes générés par l’IA peuvent comporter des erreurs et doivent être vérifiés avant utilisation. Les exemples ne constituent pas des résultats commerciaux mesurés.',
        'Les références et liens vers des sites tiers sont fournis pour accéder aux informations concernées. Ils ne signifient pas que Braand est affilié à ces tiers ou garantit leur contenu. Les conditions de Muse ou de Meta ne sont pas les conditions de Braand et ne sont pas reprises dans ces documents.',
      ]},
      {id:'signalement',title:'Contact et signalement',paragraphs:[
        'Pour une erreur, un contenu contesté, une demande d’identification ou une question sur ces informations, écrivez à novacore629@gmail.com. Fournissez l’URL ou la référence utile et expliquez le problème, sans communiquer de données secrètes.',
        'Cette version ne constitue pas une validation de conformité ni une identification complète de l’exploitant. Elle doit être complétée avec les informations réelles avant de pouvoir tenir ce rôle.',
      ]},
    ],questions:[],related:['/confidentialite','/conditions-utilisation','/remboursement'],
  },
  {
    path:'/remboursement',label:'Remboursement',legal:true,
    title:'Politique de remboursement de Braand',description:'Comment demander un remboursement Braand : ticket support, délais annoncés, effet sur les crédits et l’abonnement, limites honnêtes.',
    heading:'Politique de remboursement de Braand',
    answer:'Un remboursement se demande par ticket support dans l’application (catégorie Remboursement). Première réponse sous 2 jours ouvrés, décision sous 10 jours ouvrés après identification du paiement. Aucun transfert d’argent n’est exécuté automatiquement dans l’application : un remboursement confirmé est effectué par le moyen de paiement d’origine lorsque c’est possible, puis enregistré avec sa référence.',
    sections:[
      {id:'demande',title:'Faire une demande',paragraphs:[
        'Ouvrez Paramètres → Aide et raccourcis → Support, catégorie Remboursement, en indiquant la date, le montant en FCFA et la référence de la transaction si vous l’avez. Ne joignez jamais un code secret, un mot de passe ou un code de validation : le support ne les demandera jamais.',
        'Si vous ne pouvez plus vous connecter, écrivez à novacore629@gmail.com depuis l’adresse du compte. [À COMPLÉTER PAR L’EXPLOITANT : adresse e-mail au domaine braand.fun, à créer et tester]',
      ]},
      {id:'delais',title:'Délais annoncés',paragraphs:[
        'Première réponse : 1 jour ouvré pour un blocage de compte ou de paiement, 2 jours ouvrés pour les autres demandes. Décision de remboursement : 10 jours ouvrés après identification du paiement. Ce sont des délais cibles en jours ouvrés (lundi au vendredi) ; si une vérification auprès du service de paiement prend plus longtemps, le ticket vous tient informé au lieu de rester sans réponse.',
        'Le délai de réception effective des fonds dépend ensuite du moyen de paiement (Mobile Money ou autre) et n’est pas maîtrisé par Braand.',
      ]},
      {id:'effets',title:'Effet sur les crédits et l’abonnement',paragraphs:[
        'Remboursement total d’un achat : les crédits encore disponibles issus de cet achat sont retirés et l’abonnement acheté est annulé. Remboursement partiel : les crédits encore disponibles sont retirés au prorata du montant remboursé, les dates d’abonnement sont conservées.',
        'Les crédits déjà consommés ou expirés ne peuvent pas être retirés : si le remboursement confirmé dépasse les crédits restants, cet écart vous est indiqué avant confirmation. Aucun solde négatif n’est créé.',
      ]},
      {id:'limites',title:'Limites et cas particuliers',paragraphs:[
        'Un paiement non identifié, déjà remboursé, ou contesté auprès du service de paiement doit d’abord être rapproché : la décision attend ce rapprochement. Un remboursement effectué directement par le service de paiement (contestation) entraîne le retrait des crédits correspondants après vérification.',
        'Cette page ne supprime aucun droit impératif du consommateur. Exploitant : [À COMPLÉTER PAR L’EXPLOITANT : identité juridique complète (nom ou dénomination)] — [À COMPLÉTER PAR L’EXPLOITANT : droit applicable et juridiction compétente] — [À COMPLÉTER PAR L’EXPLOITANT : régime de TVA/taxes affiché avant paiement]',
      ]},
    ],questions:[],related:['/conditions-utilisation','/confidentialite','/mentions-legales'],
  },
];
export const CONTENT_UPDATED='2026-12-15';
export function publicPage(path:string){return LEGAL_CONTENT.find(page=>page.path===path);}
