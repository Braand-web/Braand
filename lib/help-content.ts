export const HELP_CATEGORIES = [
  { id: "start", label: "Bien démarrer" },
  { id: "workspace", label: "Discussions et fichiers" },
  { id: "creation", label: "Création et campagnes" },
  { id: "connectors", label: "Connecteurs" },
  { id: "billing", label: "Crédits et facturation" },
  { id: "privacy", label: "Confidentialité" },
  { id: "support", label: "Support et compte" },
  { id: "shortcuts", label: "Raccourcis clavier" },
] as const;

export type HelpCategoryId = (typeof HELP_CATEGORIES)[number]["id"];
export type HelpDestination = "files" | "connectors" | "billing";

export interface HelpQuestion {
  id: string;
  question: string;
  answer: string;
  keywords?: string[];
}

export interface HelpSection {
  id: string;
  title: string;
  paragraphs: string[];
  steps?: string[];
  items?: string[];
}

export interface HelpArticle {
  slug: string;
  title: string;
  category: HelpCategoryId;
  summary: string;
  excerpt: string;
  keywords: string[];
  questions: HelpQuestion[];
  sections: HelpSection[];
  related: string[];
  action?: { label: string; href: string };
}

export const HELP_ARTICLES: readonly HelpArticle[] = [
  {
    slug: "bien-demarrer",
    title: "Bien démarrer avec Braand",
    category: "start",
    summary: "Formulez une demande claire et retrouvez les outils essentiels de votre espace.",
    excerpt: "Commencez une discussion, donnez le bon contexte et avancez étape par étape.",
    keywords: ["débuter", "premiers pas", "demande", "prompt", "espace", "projet"],
    questions: [
      { id: "start-chat", question: "Comment commencer une discussion ?", answer: "Ouvrez Discussion, décrivez votre objectif et envoyez votre demande. Vous pouvez préciser le public, le résultat attendu et les contraintes importantes.", keywords: ["nouveau chat", "message"] },
      { id: "start-context", question: "Que dois-je préciser dans ma demande ?", answer: "Indiquez ce que vous voulez obtenir, pour qui, dans quel contexte et sous quelles contraintes. Ajoutez un fichier si son contenu est nécessaire à la réponse.", keywords: ["contexte", "brief"] },
      { id: "start-tools", question: "Où retrouver les fonctions de Braand ?", answer: "Utilisez la barre latérale pour ouvrir vos discussions, créations, fichiers, pages, campagnes et paramètres.", keywords: ["navigation", "menu"] },
    ],
    sections: [
      { id: "une-demande-claire", title: "Faire une demande utile", paragraphs: ["Une demande précise aide Braand à proposer un résultat adapté. Vous pouvez commencer simplement, puis demander des ajustements dans la même discussion."], steps: ["Décrivez le résultat recherché.", "Ajoutez le public, l’offre ou le marché concerné.", "Précisez le format, le ton, le budget ou les limites utiles.", "Relisez la proposition et indiquez ce que vous souhaitez modifier."] },
      { id: "ajouter-contexte", title: "Ajouter du contexte", paragraphs: ["Les fichiers importés et les informations partagées dans une discussion peuvent apporter du contexte. Vérifiez que vous pouvez transmettre ces éléments avant de les ajouter."] },
    ],
    related: ["discussions-et-fichiers", "creer-avec-braand", "raccourcis-clavier"],
    action: { label: "Ouvrir une discussion", href: "/?view=chat" },
  },
  {
    slug: "discussions-et-fichiers",
    title: "Gérer les discussions et les fichiers",
    category: "workspace",
    summary: "Retrouvez vos échanges, organisez-les et ajoutez des fichiers utiles à votre travail.",
    excerpt: "Rechercher, renommer, épingler, archiver ou supprimer une discussion et gérer vos fichiers.",
    keywords: ["chat", "conversation", "historique", "archive", "supprimer", "importer", "télécharger", "fichier"],
    questions: [
      { id: "chat-actions", question: "Comment organiser une discussion ?", answer: "Ouvrez le menu de la discussion pour accéder aux actions disponibles, comme la renommer, l’épingler, l’archiver, la partager ou la supprimer.", keywords: ["renommer", "épingler", "archiver", "partager"] },
      { id: "chat-search", question: "Comment retrouver une discussion ?", answer: "Utilisez la recherche de l’espace avec ⌘ K sur Mac ou Ctrl K sur Windows, puis recherchez son titre.", keywords: ["rechercher", "historique"] },
      { id: "workspace-files", question: "Comment ajouter un fichier ?", answer: "Ouvrez Fichiers et choisissez l’action d’import. Vérifiez le nom et le contenu du fichier avant de le partager dans une demande.", keywords: ["joindre", "importer"] },
    ],
    sections: [
      { id: "organiser-discussions", title: "Organiser vos discussions", paragraphs: ["Les actions proposées dans le menu d’une discussion dépendent de son état. L’archivage la retire de la liste active ; la suppression est une action définitive et demande confirmation."], items: ["Recherchez un titre avec le raccourci clavier.", "Épinglez les discussions que vous souhaitez garder à portée de main.", "Partagez un lien seulement si son contenu peut être communiqué."] },
      { id: "fichiers-espace", title: "Travailler avec des fichiers", paragraphs: ["La vue Fichiers regroupe les éléments disponibles dans votre espace. Une discussion peut aussi recevoir les pièces jointes prises en charge par le sélecteur de fichiers."], steps: ["Ouvrez Fichiers ou le bouton d’ajout du composeur.", "Choisissez un fichier pris en charge et attendez la fin de l’import.", "Dans votre demande, expliquez ce que Braand doit examiner."] },
    ],
    related: ["bien-demarrer", "confidentialite", "raccourcis-clavier"],
    action: { label: "Ouvrir mes fichiers", href: "/?view=files" },
  },
  {
    slug: "creer-avec-braand",
    title: "Créer avec Braand",
    category: "creation",
    summary: "Préparer des contenus, des pages et des plans de campagne à partir de votre offre.",
    excerpt: "Comprendre les créations disponibles et ce qui doit être vérifié avant publication.",
    keywords: ["image", "vidéo", "page", "campagne", "publicité", "publication", "création"],
    questions: [
      { id: "create-types", question: "Quels contenus puis-je préparer ?", answer: "Braand peut vous aider à préparer des idées de créations, des textes, des pages et des plans de campagne selon les fonctions disponibles dans votre espace.", keywords: ["formats", "visuel"] },
      { id: "campaign-publish", question: "Une campagne est-elle publiée automatiquement ?", answer: "Non. Un plan enregistré dans Braand ne lance pas une campagne publicitaire et n’engage pas de dépense. Vérifiez la destination, le budget et le suivi avant toute action sur une plateforme.", keywords: ["diffusion", "budget", "publicité"] },
      { id: "create-review", question: "Puis-je modifier une proposition ?", answer: "Oui. Relisez la proposition et demandez les ajustements nécessaires dans la discussion avant de l’utiliser ou de la publier.", keywords: ["modifier", "ajuster"] },
    ],
    sections: [
      { id: "preparer-creation", title: "Préparer une création", paragraphs: ["Donnez le produit, le public, le canal et le résultat souhaité. Mentionnez les preuves vérifiables et les contraintes de format pour éviter les affirmations inventées."], steps: ["Choisissez une action comme créer un visuel, une vidéo ou une page.", "Décrivez votre offre et le public visé.", "Précisez le format et le ton.", "Vérifiez le résultat avant toute utilisation externe."] },
      { id: "plans-campagne", title: "Préparer une campagne", paragraphs: ["Les campagnes enregistrées dans Braand servent à préparer et examiner un plan. Les dépenses publicitaires restent distinctes des crédits Braand. Un plan n’est pas une preuve de diffusion ni de résultat."] },
    ],
    related: ["bien-demarrer", "connecteurs-et-autorisations", "credits-et-facturation"],
    action: { label: "Voir mes créations", href: "/?view=creations" },
  },
  {
    slug: "connecteurs-et-autorisations",
    title: "Connecteurs et autorisations",
    category: "connectors",
    summary: "Connecter une application et comprendre les autorisations demandées avant une action.",
    excerpt: "Gérer vos connexions et examiner les accès de lecture, d’écriture ou de suppression.",
    keywords: ["connexion", "application", "intégration", "permission", "autorisation", "accès"],
    questions: [
      { id: "connector-connect", question: "Où gérer mes connecteurs ?", answer: "Ouvrez Paramètres puis Connecteurs pour consulter les applications disponibles et celles déjà connectées.", keywords: ["application", "intégration"] },
      { id: "connector-permission", question: "Que signifie une autorisation ?", answer: "Elle décrit les accès demandés à l’application. Lisez leur portée avant d’autoriser une connexion ou une action.", keywords: ["lecture", "écriture", "suppression"] },
      { id: "connector-action", question: "Une modification externe est-elle automatique ?", answer: "Les actions qui modifient une application peuvent demander une validation. Vérifiez le détail et la destination avant de confirmer.", keywords: ["confirmer", "validation"] },
    ],
    sections: [
      { id: "connecter-app", title: "Connecter une application", paragraphs: ["Une connexion se gère dans Paramètres → Connecteurs. Vous devez suivre le parcours de consentement de l’application et examiner les accès affichés."], steps: ["Ouvrez Paramètres puis Connecteurs.", "Choisissez l’application souhaitée.", "Lisez les autorisations demandées.", "Confirmez uniquement si elles correspondent à votre besoin."] },
      { id: "examiner-action", title: "Vérifier une action", paragraphs: ["Avant une action externe, examinez l’application, l’opération et les données concernées. N’approuvez pas une proposition dont le résultat ou la portée vous paraît incertain."] },
    ],
    related: ["confidentialite", "creer-avec-braand", "bien-demarrer"],
    action: { label: "Ouvrir mes connecteurs", href: "/?settings=connections" },
  },
  {
    slug: "credits-et-facturation",
    title: "Crédits et facturation",
    category: "billing",
    summary: "Consulter vos crédits et comprendre les informations affichées dans Facturation.",
    excerpt: "Voir le solde, la consommation et la disponibilité des paiements.",
    keywords: ["solde", "crédit", "crédits", "paiement", "facture", "forfait", "recharge"],
    questions: [
      { id: "credits-view", question: "Où consulter mes crédits ?", answer: "Ouvrez Facturation pour consulter les crédits disponibles et les mouvements affichés dans votre espace.", keywords: ["solde", "historique"] },
      { id: "credits-reserved", question: "Quand mes crédits sont-ils déduits ?", answer: "Les nouvelles demandes ne bloquent pas de crédits à l’avance. Une ancienne opération peut encore être en cours de régularisation.", keywords: ["réservation", "consommation", "en cours"] },
      { id: "billing-status", question: "Un paiement affiché est-il forcément confirmé ?", answer: "Consultez son statut dans Facturation. Une redirection ou une demande en attente ne constitue pas à elle seule une confirmation de paiement.", keywords: ["transaction", "statut"] },
      { id: "billing-checkout", question: "Comment acheter des crédits ou un forfait ?", answer: "Dans Facturation, choisissez votre recharge ou votre forfait. La page de paiement s’ouvre pour confirmer le montant et le moyen de paiement. Vos crédits ou votre forfait deviennent disponibles après confirmation du paiement.", keywords: ["acheter", "recharger", "abonnement"] },
      { id: "billing-receipt", question: "Où retrouver mon reçu et comment renouveler ?", answer: "Les documents de paiement se téléchargent dans Facturation, rubrique Paiements. Le renouvellement est volontaire : choisissez une nouvelle période lorsque vous souhaitez poursuivre. Une conversion éventuelle est affichée sur la page de paiement avant de payer.", keywords: ["reçu", "conversion", "renouvellement"] },
    ],
    sections: [
      { id: "consulter-solde", title: "Consulter le solde", paragraphs: ["La page Facturation rassemble les informations de forfait, de crédits et d’opérations disponibles pour votre rôle. Les crédits Braand et les dépenses publicitaires sont deux éléments distincts."] },
      { id: "verifier-paiement", title: "Vérifier une opération", paragraphs: ["Le statut affiché dans Facturation fait foi dans l’application. Si une opération reste en attente ou nécessite une vérification, suivez l’action proposée avant de réessayer.", "Les options de paiement ne sont présentées que lorsqu’elles sont effectivement disponibles pour votre espace."] },
    ],
    related: ["creer-avec-braand", "bien-demarrer", "confidentialite"],
    action: { label: "Ouvrir la facturation", href: "/?settings=billing" },
  },
  {
    slug: "confidentialite",
    title: "Confidentialité et contrôle de vos données",
    category: "privacy",
    summary: "Retrouver les informations officielles et vérifier les données avant de les partager.",
    excerpt: "Comprendre les bons réflexes de confidentialité et consulter la politique de Braand.",
    keywords: ["données", "privé", "sécurité", "confidentiel", "politique", "protection"],
    questions: [
      { id: "privacy-policy", question: "Où consulter la politique de confidentialité ?", answer: "Consultez la page Confidentialité de Braand pour les informations officielles sur le traitement des données.", keywords: ["politique", "données personnelles"] },
      { id: "privacy-files", question: "Que vérifier avant de partager un fichier ?", answer: "Vérifiez son contenu, les informations personnelles qu’il contient et votre droit à le transmettre avant de l’ajouter à une discussion.", keywords: ["document", "données personnelles"] },
      { id: "privacy-connectors", question: "Comment limiter l’accès d’un connecteur ?", answer: "N’accordez que les autorisations nécessaires et déconnectez l’application depuis Paramètres lorsque vous ne souhaitez plus l’utiliser.", keywords: ["révoquer", "connecteur"] },
    ],
    sections: [
      { id: "bons-reflexes", title: "Garder le contrôle", paragraphs: ["Évitez de partager des informations dont Braand n’a pas besoin pour répondre. Vérifiez le contenu des fichiers, les autorisations des connecteurs et les destinataires avant toute action."], items: ["Ne partagez pas de mots de passe ou de codes de connexion dans une demande.", "Relisez les autorisations affichées avant de connecter une application.", "Consultez les pages légales pour les engagements officiels."] },
      { id: "documents-officiels", title: "Documents officiels", paragraphs: ["Les réponses de ce centre d’aide résument des usages pratiques. Pour les engagements officiels, consultez la politique de confidentialité et les conditions d’utilisation."] },
    ],
    related: ["connecteurs-et-autorisations", "discussions-et-fichiers", "credits-et-facturation"],
    action: { label: "Lire la politique de confidentialité", href: "/confidentialite" },
  },
  {
    slug: "support-et-delais",
    title: "Contacter le support et délais de réponse",
    category: "support",
    summary: "Ouvrir un ticket dans l’application et connaître les délais de première réponse annoncés.",
    excerpt: "Ticket support intégré, catégories, délais en jours ouvrés et informations à ne jamais joindre.",
    keywords: ["support", "ticket", "aide", "délai", "réponse", "problème", "contact"],
    questions: [
      { id: "support-open", question: "Comment ouvrir un ticket support ?", answer: "Dans l’application, ouvrez Paramètres puis Aide et raccourcis : le formulaire Support permet de choisir une catégorie, un sujet et un message. Vos tickets et leurs réponses restent visibles au même endroit.", keywords: ["ticket", "formulaire"] },
      { id: "support-delays", question: "Sous quel délai le support répond-il ?", answer: "Première réponse sous 1 jour ouvré pour un blocage de compte ou de paiement, 2 jours ouvrés pour les autres demandes. Une décision de remboursement est annoncée sous 10 jours ouvrés après identification du paiement. Ce sont des délais cibles en jours ouvrés, pas une garantie de résolution.", keywords: ["délai", "jours ouvrés"] },
      { id: "support-secrets", question: "Que ne faut-il jamais joindre à un ticket ?", answer: "Jamais un mot de passe, un code de validation, un code secret Mobile Money ou une clé d’accès. Le support ne les demandera jamais ; un ticket qui en contient est refusé.", keywords: ["mot de passe", "code secret"] },
    ],
    sections: [
      { id: "ouvrir-ticket", title: "Ouvrir et suivre un ticket", paragraphs: ["Choisissez la catégorie la plus proche (compte, paiement, remboursement, crédits, technique, confidentialité). Décrivez ce qui s’est passé, ce que vous attendiez et, pour un paiement, sa date, son montant et sa référence si vous l’avez."], steps: ["Ouvrez Paramètres → Aide et raccourcis.", "Choisissez une catégorie et un sujet clair.", "Décrivez le problème sans secret.", "Suivez la réponse dans la liste de vos tickets ; vous pouvez répondre ou fermer le ticket."] },
      { id: "delais-annonces", title: "Délais annoncés", paragraphs: ["Les délais sont en jours ouvrés (lundi au vendredi) : 1 jour pour un blocage de compte ou de paiement, 2 jours pour les autres demandes, 10 jours pour une décision de remboursement après identification du paiement. Si une vérification externe prend plus longtemps, le ticket vous tient informé."] },
    ],
    related: ["credits-et-facturation", "remboursements", "vos-donnees"],
  },
  {
    slug: "remboursements",
    title: "Demander un remboursement",
    category: "support",
    summary: "La démarche de remboursement, ses délais et son effet sur vos crédits et votre abonnement.",
    excerpt: "Ticket catégorie Remboursement, décision sous 10 jours ouvrés, crédits retirés au prorata.",
    keywords: ["remboursement", "rembourser", "paiement", "mobile money", "annulation"],
    questions: [
      { id: "refund-how", question: "Comment demander un remboursement ?", answer: "Ouvrez un ticket support catégorie Remboursement avec la date, le montant en FCFA et la référence de transaction si vous l’avez. Ne joignez jamais de code secret.", keywords: ["demande", "ticket"] },
      { id: "refund-credits", question: "Que deviennent mes crédits si je suis remboursé ?", answer: "Remboursement total : les crédits encore disponibles de cet achat sont retirés et l’abonnement acheté est annulé. Remboursement partiel : retrait au prorata, dates d’abonnement conservées. Les crédits déjà consommés ne peuvent pas être retirés ; l’écart éventuel vous est indiqué avant confirmation.", keywords: ["crédits", "abonnement"] },
      { id: "refund-auto", question: "Le remboursement est-il automatique ?", answer: "Non. Aucun transfert d’argent n’est exécuté automatiquement dans l’application : après décision, le remboursement confirmé est effectué par le moyen de paiement d’origine lorsque c’est possible, puis enregistré avec sa référence. Le délai de réception dépend ensuite du moyen de paiement.", keywords: ["automatique", "délai"] },
    ],
    sections: [
      { id: "demarche", title: "La démarche", paragraphs: ["La page Remboursement du site décrit les règles complètes. En résumé : demande par ticket, première réponse sous 2 jours ouvrés, décision sous 10 jours ouvrés après identification du paiement. Un paiement non identifié ou déjà contesté doit d’abord être rapproché."] },
    ],
    related: ["support-et-delais", "credits-et-facturation"],
    action: { label: "Lire la politique de remboursement", href: "/remboursement" },
  },
  {
    slug: "vos-donnees",
    title: "Exporter ou supprimer votre compte",
    category: "support",
    summary: "Télécharger vos données en JSON et supprimer définitivement votre compte, avec les limites honnêtes.",
    excerpt: "Export JSON de l’espace personnel, suppression confirmée, pièces financières anonymisées conservées.",
    keywords: ["export", "supprimer compte", "données", "effacement", "télécharger"],
    questions: [
      { id: "data-export", question: "Comment exporter mes données ?", answer: "Paramètres → Général → Vos données → Exporter mes données. Vous téléchargez un fichier JSON de votre espace personnel et des lignes à votre nom. Les secrets n’y figurent jamais et le contenu binaire des fichiers se télécharge depuis l’espace Fichiers.", keywords: ["json", "télécharger"] },
      { id: "data-delete", question: "Comment supprimer mon compte ?", answer: "Paramètres → Général → Vos données → Supprimer mon compte, puis tapez SUPPRIMER et confirmez votre e-mail. La suppression efface votre espace personnel, vos conversations, vos fichiers et vos sessions, et vous remet un reçu de suppression.", keywords: ["suppression", "définitif"] },
      { id: "data-delete-blocked", question: "Pourquoi la suppression peut-elle être bloquée ?", answer: "Tant qu’un abonnement est actif, un paiement en vérification ou une opération sur crédits en cours, la suppression attend leur règlement. L’écran vous dit exactement ce qui bloque. Les crédits restants sont perdus : exportez et téléchargez vos fichiers avant.", keywords: ["bloqué", "abonnement"] },
      { id: "data-retained", question: "Que reste-t-il après la suppression ?", answer: "Les pièces financières (factures, journal des crédits, règlements de remboursement) sont conservées sous forme anonymisée pour les obligations comptables, et les sauvegardes déjà émises expirent par rotation. Le reçu de suppression liste ce qui est conservé, sans votre identité.", keywords: ["conservation", "factures"] },
    ],
    sections: [
      { id: "avant-suppression", title: "Avant de supprimer", paragraphs: ["Exportez vos données, téléchargez vos fichiers importants et vérifiez qu’aucun abonnement actif ni paiement en cours ne bloque. La suppression est définitive : l’espace personnel ne peut pas être restauré ensuite."], steps: ["Exportez le JSON de vos données.", "Téléchargez vos fichiers depuis l’espace Fichiers.", "Vérifiez les blocages affichés dans Vos données.", "Confirmez avec SUPPRIMER et votre e-mail, conservez le reçu."] },
    ],
    related: ["confidentialite", "support-et-delais"],
  },
  {
    slug: "capacites-reelles",
    title: "Ce que Braand peut et ne peut pas faire",
    category: "start",
    summary: "Les capacités réelles de l’assistant, ses validations obligatoires et ses limites, sans promesse exagérée.",
    excerpt: "Actions validées, fonctions selon activation, résultats à vérifier, aucun gain garanti.",
    keywords: ["capacités", "limites", "validation", "automatique", "publication", "promesse"],
    questions: [
      { id: "cap-validation", question: "Braand agit-il tout seul dans mes applications ?", answer: "Non. Une action qui modifie une application connectée, publie, envoie ou dépense demande votre validation explicite sur son contenu exact avant exécution. Un brouillon ou un plan ne prouve jamais qu’une action externe a eu lieu.", keywords: ["validation", "automatique"] },
      { id: "cap-activation", question: "Pourquoi une fonction visible n’est-elle pas disponible ?", answer: "Certaines fonctions dépendent de votre forfait, de vos connexions et d’activations progressives. L’interface indique leur état réel ; une fonction annoncée comme indisponible ne doit pas être présentée comme utilisable.", keywords: ["indisponible", "forfait"] },
      { id: "cap-errors", question: "Les réponses sont-elles toujours justes ?", answer: "Non. L’IA peut se tromper : vérifiez faits, calculs, sources et droits avant une utilisation professionnelle ou une diffusion. Braand doit signaler ses incertitudes et ses résultats partiels au lieu de les masquer.", keywords: ["erreur", "vérifier"] },
      { id: "cap-gains", question: "Braand garantit-il des ventes ou des gains ?", answer: "Non, jamais. Il aide à préparer, analyser et exécuter avec validation, mais aucun résultat commercial, publicitaire ou financier n’est garanti.", keywords: ["garantie", "ventes"] },
    ],
    sections: [
      { id: "regles", title: "Les règles du jeu", paragraphs: ["Discussions, documents, analyses et créations se préparent dans votre espace. Les crédits mesurent le travail consommé et sont visibles dans Facturation. Toute action externe sensible passe par une validation, et son statut annoncé doit correspondre au résultat réellement observé."] },
    ],
    related: ["bien-demarrer", "connecteurs-et-autorisations", "credits-et-facturation"],
  },
  {
    slug: "raccourcis-clavier",
    title: "Raccourcis clavier",
    category: "shortcuts",
    summary: "Retrouver les commandes clavier disponibles dans l’application.",
    excerpt: "Recherche, ouverture de l’aide, envoi d’une demande, nouvelle ligne et fermeture.",
    keywords: ["clavier", "raccourci", "entrée", "escape", "commande", "rechercher"],
    questions: [
      { id: "shortcut-search", question: "Quel raccourci ouvre la recherche ?", answer: "Utilisez ⌘ K sur Mac ou Ctrl K sur Windows pour ouvrir la recherche de votre espace." },
      { id: "shortcut-help", question: "Quel raccourci ouvre cette aide ?", answer: "Utilisez ⌘ / sur Mac ou Ctrl / sur Windows pour ouvrir Aide et raccourcis." },
      { id: "shortcut-compose", question: "Comment envoyer ou continuer sur une nouvelle ligne ?", answer: "Dans le composeur, Entrée envoie la demande et Maj + Entrée ajoute une nouvelle ligne." },
      { id: "shortcut-close", question: "Comment fermer une fenêtre ?", answer: "Appuyez sur Échap pour fermer le dialogue ou le menu actif." },
    ],
    sections: [
      { id: "raccourcis-principaux", title: "Commandes principales", paragraphs: ["Les raccourcis de recherche et d’aide fonctionnent depuis l’application. Dans le composeur, Entrée envoie le texte et Maj + Entrée insère un saut de ligne."], items: ["Rechercher : ⌘ K sur Mac · Ctrl K sur Windows", "Ouvrir Aide et raccourcis : ⌘ / sur Mac · Ctrl / sur Windows", "Envoyer : Entrée", "Ajouter une ligne : Maj + Entrée", "Fermer un dialogue ou un menu : Échap"] },
    ],
    related: ["bien-demarrer", "discussions-et-fichiers"],
  },
] as const satisfies readonly HelpArticle[];

export const HELP_FAQS = HELP_ARTICLES.flatMap((article) =>
  article.questions.map((question) => ({
    ...question,
    articleSlug: article.slug,
    articleTitle: article.title,
    category: article.category,
  })),
);

export function helpCategoryLabel(id: HelpCategoryId): string {
  return HELP_CATEGORIES.find((category) => category.id === id)?.label ?? "Aide";
}

export function getHelpArticle(slug: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((article) => article.slug === slug);
}

function normalizeSearchText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
}

export function searchHelpArticles(query: string, category: HelpCategoryId | "all" = "all"): readonly HelpArticle[] {
  const terms = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);
  return HELP_ARTICLES.filter((article) => {
    if (category !== "all" && article.category !== category) return false;
    const searchable = normalizeSearchText([
      article.title,
      article.summary,
      article.excerpt,
      ...article.keywords,
      ...article.questions.flatMap((question) => [question.question, question.answer, ...(question.keywords ?? [])]),
      ...article.sections.flatMap((section) => [section.title, ...section.paragraphs, ...(section.steps ?? []), ...(section.items ?? [])]),
    ].join(" "));
    return terms.every((term) => searchable.includes(term));
  });
}
