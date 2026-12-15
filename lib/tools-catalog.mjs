// Lot 7 — catalogue des 35 familles d'outils : source de vérité unique.
//
// Règle d'honnêteté (audit 2026-12-15, §9.1) : le nombre affiché au client
// = les familles réellement livrées. Un état ne monte jamais tout seul :
//  - `baseline` est l'état prouvé dans le code, revu à la main, avec la
//    preuve (`evidence`) qui le justifie. Le changer exige un commit qui
//    cite la nouvelle preuve (test, mesure production, ouverture gatée).
//  - les sondes runtime (`probes`) ne peuvent que DÉGRADER un état
//    (actif -> partiel quand un flag/provider est fermé), jamais promouvoir
//    un partiel ou un à-venir. Un flag ouvert ne complète pas une famille.
// États : 'actif' (utilisable par un client, parité atteinte), 'partiel'
// (brique présente mais incomplète, fermée ou non gouvernée), 'a_venir'
// (absent). `counted:false` = famille interne au produit de référence,
// mappée en équivalent utile mais jamais comptée avant livraison réelle.

export const TOOL_FAMILY_STATES = Object.freeze(['actif', 'partiel', 'a_venir']);
export const TOOL_FAMILY_STATE_LABELS = Object.freeze({
  actif: 'Actif', partiel: 'Partiel', a_venir: 'À venir',
});

// [id, nom, équivalent Braand, baseline, lot de parité, preuve, sonde?]
const F = (id, name, equivalent, baseline, lot, evidence, probe, counted = true) =>
  Object.freeze({id, name, equivalent, baseline, lot, evidence, probe: probe || null, counted});

export const TOOL_FAMILIES = Object.freeze([
  F('base-fichiers-terminal', 'Base : fichiers, terminal, processus', 'Ordinateur permanent, disque R2, shell confiné', 'partiel', 2, 'lib/code-sandbox.ts (durci lot 2, flag OFF)', 'sandbox'),
  F('recherche-web', 'Recherche web', 'Recherche multi-transports, extraction structurée, citations', 'partiel', 1, 'lib/research.ts, lib/native-research.ts (derrière flags)', 'research'),
  F('navigateur', 'Navigateur complet', 'Navigateur cloud connecté + reprise en direct', 'partiel', 5, 'lib/browser.ts browserReadiness (conditions non toutes prouvées)', 'browser'),
  F('documents-espaces-apps', 'Documents / espaces / apps', 'Bureau + documents complets ; espaces/apps hébergés à créer', 'partiel', 7, 'lib/document-delivery.ts, lib/sites.ts ; espaces/apps absents'),
  F('medias', 'Médias image / vidéo / audio', 'Génération fal.ai + montage, règlement terminal corrigé', 'partiel', 1, 'lib/providers.ts, lib/media-render.ts (clé + activation)', 'media'),
  F('identite-agent', 'Avatar / identité', "Identité de l'agent du workspace : nom, logo, voix", 'a_venir', 8, 'Aucune surface identité agent livrée'),
  F('discussions-annexes', 'Discussions annexes', 'Fils par sujet/projet avec contexte propre', 'a_venir', 8, 'lib/chat-sessions.ts = sessions, pas fils par sujet gouvernés'),
  F('messagerie-externe', 'Messagerie externe', 'WhatsApp, e-mail, Telegram via connecteurs officiels', 'partiel', 6, 'Connecteurs partiels, revues OAuth en attente'),
  F('entreprises-commerces', 'Entreprises / commerces', 'Prospection, fiches commerces, CRM léger, campagnes', 'partiel', 7, 'Campagnes/social présents, CRM absent'),
  F('coffre-identifiants', "Coffre d'identifiants", 'Coffre isolé existant, durci', 'partiel', 5, 'lib/browser-vault.ts (flag + binding requis)', 'credentials'),
  F('taches-planifiees', 'Tâches planifiées (cron)', 'Routines du client, pause en un clic', 'partiel', 4, 'lib/routines.ts routineReadiness (flags)', 'routines'),
  F('appareils-appaires', 'Appareils appairés', 'PWA + notifications d’abord ; appairage en phase ultérieure', 'a_venir', 8, 'Non compté avant livraison (audit §9.1)', null, false),
  F('feed', 'Feed', 'Idées et prochaines actions de la boucle nuit', 'a_venir', 8, 'Aucun feed livré'),
  F('oubli-memoire', 'Oubli / suppression mémoire', '« Oublie X » prouvé, effacement réel', 'a_venir', 3, 'Effacement prouvé non livré'),
  F('declencheurs-evenementiels', 'Déclencheurs événementiels (hooks)', 'Hooks connecteurs : e-mail, lead, paiement reçu', 'a_venir', 4, 'Aucun hook client livré'),
  F('idees', 'Idées', 'Suggestions issues de la mémoire', 'a_venir', 8, 'Board feedback ≠ idées mémoire'),
  F('cartes-lieux', 'Cartes / itinéraires / lieux', 'Connecteur lieux + cartes dans les livrables', 'a_venir', 7, 'Aucun connecteur lieux livré'),
  F('memoire-recherche', 'Mémoire / recherche', 'Mémoire typée + recherche plein texte', 'partiel', 3, 'lib/agent-memory.ts, lib/context-search.ts'),
  F('approbations-permissions', 'Approbations / permissions', 'Cartes exactes, étendues aux outils créés', 'actif', 5, 'Approbations exactes en production (sites, médias, publications)'),
  F('proactivite', 'Proactivité', 'Boucle nuit, rapports, relances bornées par budget', 'partiel', 3, 'lib/durable-missions.ts (activation en attente)', 'autonomy'),
  F('achats-produits', 'Achats / produits', 'Recherche produits/prix, achat seulement approuvé', 'a_venir', 7, 'Lecture page produit seule (lib/braand-tools.ts)'),
  F('reseaux-sociaux-recherche', 'Réseaux sociaux (recherche)', 'Veille via connecteurs officiels et navigateur approuvé', 'partiel', 6, 'Social derrière flags (lib/social-adapters.ts)', 'social'),
  F('sous-agents', 'Sous-agents', 'Sous-agents parallèles bornés par plan et budget', 'partiel', 4, 'Missions présentes, parallélisme borné non prouvé'),
  F('checklist-tache', 'Checklist de tâche', 'Plan visible, étapes cochées, reprise au checkpoint', 'partiel', 4, 'Missions/checkpoints partiels'),
  F('decouverte-outils', 'Découverte d’outils / skills / connecteurs', 'Registre cherchable + découverte progressive', 'partiel', 7, 'lib/platform-tools.ts découverte ; registre lot 7 flag OFF', 'toolsRegistry'),
  F('suivi-engagements', 'Suivi d’engagements', 'Promesses/relances suivies jusqu’à résolution', 'a_venir', 4, 'Aucun suivi livré'),
  F('corbeille-recuperable', 'Corbeille récupérable', 'Suppressions fichiers/sites/outils restaurables 30 jours', 'a_venir', 7, 'Aucune corbeille livrée'),
  F('voyages-hotels', 'Voyages / hôtels', 'Via connecteurs et skills créées, pas de moteur natif promis', 'a_venir', 7, 'Aucun connecteur voyage livré'),
  F('voyageurs-securises', 'Voyageurs (données sécurisées)', 'Profils voyageurs dans le coffre, jamais dans le prompt', 'a_venir', 7, 'Non compté avant livraison (audit §9.1)', null, false),
  F('interface-widgets-options', 'Interface (widgets / options / navigation)', 'Cartes ressources + options cliquables', 'partiel', 8, 'Cartes présentes, navigation pilotée absente'),
  F('objectifs', 'Objectifs', 'Objectifs suivis, bilan hebdomadaire', 'a_venir', 4, 'Aucun objectif client livré'),
  F('voix', 'Voix', 'Dictée, notes vocales transcrites, réponses vocales', 'partiel', 8, 'Audio média présent, voix conversationnelle absente'),
  F('portefeuille-paiements', 'Portefeuille / paiements', 'SasPay abonnement ; paiements client approuvés et plafonnés', 'partiel', 6, 'SasPay abonnement seul ; commandes sites préparées lot 7, flag OFF'),
  F('widgets-cartes-interactives', 'Widgets / cartes interactives', 'Widgets créables, état durable', 'a_venir', 7, 'Registre widgets lot 7 flag OFF, aucun rendu livré'),
  F('workflows-multi-agents', 'Workflows multi-agents', 'Workflows versionnés, réutilisables, journalisés', 'partiel', 4, 'Missions présentes ; workflows créables registre lot 7 flag OFF'),
]);

/**
 * État réel par famille. `probes` : {clé: boolean} — true = runtime prêt.
 * Une sonde fausse dégrade actif->partiel ; une sonde vraie ne promeut rien.
 * Une sonde absente ne change rien (état code seul).
 */
export function toolCatalog(probes = {}) {
  const families = TOOL_FAMILIES.map((family) => {
    let state = family.baseline;
    let reason = null;
    if (family.probe && Object.hasOwn(probes, family.probe) && probes[family.probe] !== true && state === 'actif') {
      state = 'partiel';
      reason = 'activation_pending';
    }
    return {...family, state, stateLabel: TOOL_FAMILY_STATE_LABELS[state], reason};
  });
  const counted = families.filter((family) => family.counted);
  const byState = {actif: 0, partiel: 0, a_venir: 0};
  for (const family of counted) byState[family.state]++;
  return {
    families,
    // Compteur honnête : seules les familles actives ET comptées.
    counter: {
      active: byState.actif,
      partial: byState.partiel,
      upcoming: byState.a_venir,
      countedTotal: counted.length,
      catalogTotal: families.length,
      label: `${byState.actif} famille${byState.actif > 1 ? 's' : ''} d’outils active${byState.actif > 1 ? 's' : ''} sur ${counted.length} comptées (${byState.partiel} partielles, ${byState.a_venir} à venir)`,
    },
    honesty: 'Le nombre affiché = familles réellement livrées. Un état ne monte que par revue du catalogue avec preuve ; les sondes runtime ne font que dégrader.',
  };
}
