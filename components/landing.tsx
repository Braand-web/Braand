import Link from "next/link";
import {ArrowRight,Check,FileText,Globe,Image as ImageIcon,MessageCircle,ShieldCheck} from "lucide-react";
import {BrandLogo} from "@/components/brand";
import {GoogleIcon} from "@/components/email-sign-in";
import {PLAN_COPY,PLAN_IDS} from "@/components/billing-offers";
import {PLANS} from "@/lib/billing-core.mjs";
import {creditResultsLabel} from "@/lib/credit-results.mjs";
import {WELCOME_CREDITS,WELCOME_DAYS} from "@/lib/welcome-credits.mjs";
import {AGENCY_OFFER,agencyWhatsAppHref,signInHref} from "@/lib/guest-landing.mjs";
import styles from "./landing.module.css";

// B-02: visitor landing, shown by the studio when /api/workspace answers
// 401 on the plain root route. Everything promised here is already in the
// product: prices and credits come from the billing catalogue, credit
// results from the same estimator as the pricing screen, and sign-in goes
// through the existing Google flow. No capability is announced before it
// ships (no permanent computer, no intelligence comparison).

const number=(value:number)=>new Intl.NumberFormat("fr-FR").format(value);

const RESULTS=[
 {icon:Globe,image:"/onboarding/annonce-carre.webp",alt:"Exemple d’annonce créée avec Braand",title:"Une page qui présente votre activité",text:"Décrivez votre commerce ou votre service : Braand prépare une page claire, prête à partager à vos clients."},
 {icon:ImageIcon,image:"/onboarding/citation-portrait.webp",alt:"Exemple de visuel pour les réseaux sociaux créé avec Braand",title:"Des visuels et des textes pour vos réseaux",text:"Publications Facebook, Instagram ou WhatsApp : image et légende prêtes à poster, dans votre ton."},
 {icon:FileText,image:"/onboarding/ebook.webp",alt:"Exemple de document créé avec Braand",title:"Des documents professionnels",text:"Devis, lettres, tableaux, présentations : des fichiers propres, prêts à envoyer ou à imprimer."},
];

const STEPS=[
 {title:"Décrivez ce qu’il vous faut",text:"En français, avec vos mots, comme à un collaborateur. Joignez une photo ou un fichier si ça aide."},
 {title:"Validez le plafond",text:"Avant chaque création ou mission, Braand affiche le plafond de crédits à approuver. Rien ne dépasse le budget autorisé."},
 {title:"Récupérez le résultat",text:"Page en ligne, visuel, document : vous relisez, demandez un ajustement, puis partagez ou téléchargez."},
];

const FAQ=[
 {question:"Les crédits de bienvenue, c’est vraiment gratuit ?",answer:`Oui : ${WELCOME_CREDITS} crédits offerts à l’inscription, sans carte bancaire, valables ${WELCOME_DAYS} jours. ${creditResultsLabel(WELCOME_CREDITS)}`},
 {question:"Un crédit, ça sert à quoi concrètement ?",answer:"C’est le solde commun de Braand : conversation, créations, outils et missions l’utilisent. Les petites demandes consomment des fractions de crédit, les missions lourdes davantage. Le coût estimé est affiché avant, le coût réel après chaque tâche."},
 {question:"Comment je paie un forfait ?",answer:"Par Mobile Money, en FCFA, sans engagement : chaque forfait couvre 30 jours (ou 12 mois en annuel, avec 2 mois offerts) et se renouvelle seulement si vous le décidez."},
 {question:"Je ne suis pas technique, c’est pour moi ?",answer:"Oui. Vous écrivez ce que vous voulez obtenir, Braand s’occupe du reste et vous montre le résultat à valider. Les trois premiers pas guidés après l’inscription vous font produire un premier résultat en quelques minutes."},
 {question:"Mes données restent-elles privées ?",answer:"Votre espace est personnel : vos fichiers, vos pages et vos discussions ne sont visibles que par vous et les membres que vous invitez. Les actions sensibles demandent votre validation avant d’être exécutées."},
];

export default function Landing(){
 return <div className={styles.page}>
  <header className={styles.header}>
   <BrandLogo height={30}/>
   <nav className={styles.nav} aria-label="Navigation principale">
    <a href="#resultats">Résultats</a>
    <a href="#tarifs">Tarifs</a>
    <a href="#agence">Agence</a>
    <Link href="/aide">Aide</Link>
   </nav>
   <a className={styles.headerCta} href={signInHref("/")}>Se connecter</a>
  </header>

  <main>
   <section className={styles.hero}>
    <div className={styles.heroText}>
     <p className={styles.eyebrow}>Votre assistant de création et de croissance</p>
     <h1>Décrivez ce qu’il vous faut. Braand le prépare.</h1>
     <p className={styles.lead}>Pages de présentation, visuels pour vos réseaux, documents professionnels : vous décrivez le résultat en français, Braand le produit et vous le montre à valider. Pensé pour les entrepreneurs et commerçants qui paient en FCFA.</p>
     <div className={styles.heroActions}>
      <a className={styles.primaryCta} href={signInHref("/")}><GoogleIcon size={19}/>Commencer avec Google<ArrowRight size={17} aria-hidden="true"/></a>
      <a className={styles.secondaryCta} href="#tarifs">Voir les tarifs</a>
     </div>
     <p className={styles.welcome}><Check size={16} aria-hidden="true"/><span><strong>{WELCOME_CREDITS} crédits offerts</strong> à l’inscription, sans carte bancaire, valables {WELCOME_DAYS} jours. {creditResultsLabel(WELCOME_CREDITS)}</span></p>
    </div>
    <figure className={styles.heroMedia}>
     <video controls preload="none" poster="/onboarding/demo-poster.jpg" aria-label="Démonstration de Braand en vidéo">
      <source src="/onboarding/demo-1280.mp4" type="video/mp4"/>
     </video>
     <figcaption>La démonstration, en moins d’une minute.</figcaption>
    </figure>
   </section>

   <section id="resultats" className={styles.section} aria-labelledby="landing-results-title">
    <h2 id="landing-results-title">Trois résultats concrets, dès le premier jour</h2>
    <div className={styles.cards}>
     {RESULTS.map(result=>{const Icon=result.icon;return <article key={result.title} className={styles.card}>
      {/* Plain img: these are small static onboarding assets, no optimizer needed. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={result.image} alt={result.alt} loading="lazy"/>
      <h3><Icon size={18} aria-hidden="true"/>{result.title}</h3>
      <p>{result.text}</p>
     </article>;})}
    </div>
   </section>

   <section className={styles.section} aria-labelledby="landing-steps-title">
    <h2 id="landing-steps-title">Comment ça marche</h2>
    <ol className={styles.steps}>
     {STEPS.map((step,index)=><li key={step.title}><span aria-hidden="true">{index+1}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></li>)}
    </ol>
    <p className={styles.brains}><ShieldCheck size={18} aria-hidden="true"/><span>Un cerveau rapide pour le quotidien, un cerveau plus puissant mobilisé sur vos dossiers importants — et dans les deux cas, le plafond de crédits est affiché <strong>avant</strong> de lancer, le coût réel <strong>après</strong>.</span></p>
   </section>

   <section id="tarifs" className={styles.section} aria-labelledby="landing-pricing-title">
    <h2 id="landing-pricing-title">Des prix en FCFA, des crédits traduits en résultats</h2>
    <p className={styles.sectionLead}>Paiement par Mobile Money, sans engagement. Commencez avec vos {WELCOME_CREDITS} crédits offerts, puis choisissez le forfait qui correspond à votre rythme.</p>
    <div className={styles.plans}>
     {PLAN_IDS.map(id=>{const plan=PLANS[id],copy=PLAN_COPY[id];return <article key={id} className={styles.plan+(id==="pro"?" "+styles.planFeatured:"")}>
      <p className={styles.planAudience}>{copy.audience}</p>
      <h3>{plan.name}</h3>
      <p className={styles.planPrice}><strong>{number(plan.periodPrice)}</strong> FCFA<span> / 30 jours</span></p>
      <p className={styles.planAnnual}>ou {number(plan.annualPrice)} FCFA pour 12 mois (2 mois offerts)</p>
      <p>{copy.intro}</p>
      <p className={styles.planCredits}><strong>{number(plan.credits)} crédits</strong> par période. {creditResultsLabel(plan.credits)}</p>
      <ul>
       <li><Check size={15} aria-hidden="true"/>{plan.members===1?"1 utilisateur":`${number(plan.members)} membres`}</li>
       <li><Check size={15} aria-hidden="true"/>{number(plan.sites)} sites en ligne</li>
       <li><Check size={15} aria-hidden="true"/>{copy.autonomy}</li>
       <li><Check size={15} aria-hidden="true"/>{copy.support}</li>
      </ul>
      <a className={styles.planCta} href={signInHref("/?pricing=1")}>Choisir {plan.name}</a>
     </article>;})}
    </div>
    <p className={styles.pricingNote}>Les estimations de résultats sont des ordres de grandeur : le coût exact de chaque tâche est affiché avant et après. Les dépenses publicitaires éventuelles sont réglées directement à la plateforme concernée.</p>
   </section>

   <section id="agence" className={styles.agency} aria-labelledby="landing-agency-title">
    <div>
     <p className={styles.eyebrow}>Offre agence</p>
     <h2 id="landing-agency-title">On s’occupe de vos campagnes, vous gardez vos clients</h2>
     <p>Boost de publications et campagnes Facebook / Instagram gérés pour vous, à partir de <strong>{number(AGENCY_OFFER.fromPricePerDayXaf)} FCFA par jour</strong>. On définit l’objectif ensemble sur WhatsApp, vous validez avant chaque diffusion.</p>
    </div>
    <a className={styles.agencyCta} href={agencyWhatsAppHref()} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden="true"/>Discuter sur WhatsApp</a>
   </section>

   <section className={styles.section} aria-labelledby="landing-faq-title">
    <h2 id="landing-faq-title">Questions fréquentes</h2>
    <div className={styles.faq}>
     {FAQ.map(item=><details key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}
    </div>
    <div className={styles.finalCta}>
     <h2>Prêt à produire votre premier résultat ?</h2>
     <a className={styles.primaryCta} href={signInHref("/")}><GoogleIcon size={19}/>Commencer avec Google — {WELCOME_CREDITS} crédits offerts</a>
    </div>
   </section>
  </main>

  <footer className={styles.footer}>
   <BrandLogo height={24}/>
   <nav aria-label="Liens de pied de page">
    <Link href="/aide">Aide</Link>
    <Link href="/conditions-utilisation">Conditions d’utilisation</Link>
    <Link href="/confidentialite">Confidentialité</Link>
    <Link href="/mentions-legales">Mentions légales</Link>
   </nav>
  </footer>
 </div>;
}
