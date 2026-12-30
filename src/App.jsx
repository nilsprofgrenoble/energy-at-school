import { useState, useEffect, lazy, Suspense } from "react";
import { EnergyAccueil } from "./ateliers/EnergyAccueil";
import { SimulationProduction1 } from "./ateliers/Production1";
import { SimulationProduction2 } from "./ateliers/Production2";
import { SimulationProduction3 } from "./ateliers/Production3";
import { SimulationTransport } from "./ateliers/Transport";
import { SimulationStockage } from "./ateliers/Stockage";
import { SimulationHydrogene } from "./ateliers/Hydrogene";
import { BoutonCompte, PageProfil, PageSuivi } from "./Compte";
import { PageAPropos } from "./APropos";
import { PageClassement } from "./Classement";
import { PageConference } from "./conference/Conference";
import { EspaceEnseignant } from "./EspaceEnseignant";
import { PageMesFiches } from "./fiches/Fiche";
import { ATELIERS, nbFichesDebloquees } from "./fiches/regles";
import { aFiche } from "./fiches/contenu";
import { useSuivi } from "./avancement";
import { restaurer, useSession, estProf } from "./serveur";
import { synchroniser } from "./avancement";
import { Emo, Pic, PictosSprite } from './Pictos';
import { Calculatrice } from './Calculatrice';
import { SignalerProbleme } from './SignalerProbleme';

const Refuge = lazy(() => import('./refuge/Refuge'));   // jeu chargé seulement quand on l'ouvre

// ============================================================
//  SITE ENERGY@SCHOOL
//  Pour ajouter ou renommer une page : modifiez la liste PAGES ci-dessous.
//  L'adresse d'une page est  <adresse du site>/?atelier=<slug>
// ============================================================

const PAGES = [
  { slug: 'presentation', nom: 'Présentation', groupe: null, icone: '🧭', couleur: '#ea580c', composant: EnergyAccueil },
  { slug: 'conference', nom: 'Préparer la conférence', groupe: null, icone: '📋', couleur: '#ea580c', composant: PageConference, description: "Avant la journée Energy@School : un sondage de 10 questions, sans correction, en classe ou à la maison, pour faire émerger les questions et les idées fausses de la classe avant la conférence introductive." },
  { slug: 'production-1', nom: 'Turbine Pelton', groupe: 'Produire', icone: '🌀', couleur: '#0284c7', composant: SimulationProduction1 },
  { slug: 'production-2', nom: 'Banc Pelton', groupe: 'Produire', icone: '⚙️', couleur: '#7c3aed', composant: SimulationProduction2 },
  { slug: 'production-3', nom: "Au fil de l'eau", groupe: 'Produire', icone: '🏞️', couleur: '#0891b2', composant: SimulationProduction3 },
  { slug: 'transport', nom: 'Réseau électrique', groupe: 'Transporter', icone: '🗼', couleur: '#7c3aed', composant: SimulationTransport },
  { slug: 'stockage', nom: 'Batteries', groupe: 'Stocker et restituer', icone: '🔋', couleur: '#2563eb', composant: SimulationStockage },
  { slug: 'hydrogene', nom: 'Hydrogène', groupe: 'Stocker et restituer', icone: '💧', couleur: '#16a34a', composant: SimulationHydrogene },
  { slug: 'refuge', nom: 'Le refuge', groupe: 'Jouer', icone: '🏔', couleur: '#c2410c', composant: Refuge, description: "Un jeu ouvert à tous : choisir les sources d'énergie d'un refuge de montagne, puis le garder éclairé pendant 48 heures." },
  // Pages de compte (hors de la barre d'onglets : on y accède par le bouton en haut à droite)
  { slug: 'profil', nom: 'Mon profil', groupe: null, icone: '👤', couleur: '#ea580c', composant: PageProfil, compte: true },
  { slug: 'enseignant', nom: 'Ma journée Energy@School', groupe: null, icone: '👩‍🏫', couleur: '#ea580c', composant: EspaceEnseignant, compte: true },
  { slug: 'suivi', nom: 'Suivi des classes', groupe: null, icone: '👩‍🏫', couleur: '#ea580c', composant: PageSuivi, compte: true },
  { slug: 'mes-fiches', nom: 'Mes fiches', groupe: null, icone: '📚', couleur: '#ea580c', composant: PageMesFiches, description: "Vos fiches de révision « À retenir » : définitions, équations, valeurs et schémas, à relire et à imprimer." },
  { slug: 'classement', nom: 'Classement', groupe: null, icone: '🏆', couleur: '#c2410c', composant: PageClassement, description: "Le classement de ta classe sur Energy@School : points, défis relevés et activité de la semaine, pour les élèves qui ont choisi d'apparaître. Réservé à la classe et à ses professeurs." },
  // Page d'information (hors de la barre d'ateliers : accessible depuis l'en-tête et le pied de page)
  { slug: 'a-propos', nom: 'À propos', groupe: null, icone: 'ℹ️', couleur: '#ea580c', composant: PageAPropos, description: "Qui a construit ce site, avec quelle aide, et comment vos données sont traitées : transparence sur Energy@School." },
];
const GROUPES = ['Produire', 'Transporter', 'Stocker et restituer', 'Jouer'];

const lirePage = () => {
  const slug = new URLSearchParams(window.location.search).get('atelier');
  return PAGES.find(p => p.slug === slug) ? slug : 'presentation';
};

export default function App() {
  const [slug, setSlug] = useState(lirePage);
  const [copie, setCopie] = useState(false);
  const suivi = useSuivi();
  const sessionSite = useSession();
  const modeEleveConf = slug === 'conference' && !estProf(sessionSite);   // un élève sur téléphone arrive pour taper un code : pas de menu qui occupe l'écran
  const nbFiches = nbFichesDebloquees(ATELIERS.filter(a => aFiche(a.page)).map(a => a.page), suivi);
  const page = PAGES.find(p => p.slug === slug);
  const Composant = page.composant;
  // Reprend la session enregistrée (si l'élève est resté connecté) puis resynchronise l'avancement
  useEffect(() => { restaurer().then(synchroniser).catch(() => {}); }, []);

  // Navigation sans recharger la page, en gardant les boutons Précédent / Suivant du navigateur
  useEffect(() => {
    const retour = () => setSlug(lirePage());
    window.addEventListener('popstate', retour);
    return () => window.removeEventListener('popstate', retour);
  }, []);
  useEffect(() => {
    document.title = page.slug === 'presentation' ? 'Energy@School · Simulations' : `${page.nom} · Energy@School`;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      if (!meta.dataset.defaut) meta.dataset.defaut = meta.content;
      meta.content = page.description || meta.dataset.defaut;
    }
    window.scrollTo(0, 0);
  }, [page]);
  function aller(s) {
    if (s === slug) return;
    window.history.pushState({}, '', s === 'presentation' ? window.location.pathname : `?atelier=${s}`);
    setSlug(s);
  }
  async function partager() {
    try { await navigator.clipboard.writeText(window.location.href); setCopie(true); setTimeout(() => setCopie(false), 2000); }
    catch { window.prompt('Copiez ce lien :', window.location.href); }
  }

  const onglet = p => (
    <button key={p.slug} onClick={() => aller(p.slug)} aria-current={p.slug === slug ? 'page' : undefined}
      className={`es-onglet${p.slug === slug ? ' es-actif' : ''}`} style={{ '--c': p.couleur }}>
      <Emo e={p.icone}/>{p.nom}
    </button>
  );

  if (slug === 'refuge') return <Suspense fallback={<div className="es-chargement" />}><Refuge aller={aller} /></Suspense>;   // plein écran, sans l'en-tête du site

  return (
    <div style={{ minHeight: '100vh', background: '#fffaf3', display: 'flex', flexDirection: 'column', fontFamily: "'Nunito', 'Segoe UI', system-ui, sans-serif" }}>
      <PictosSprite />
      <header className="no-print es-entete">
        <div className="es-entete-haut">
          <button onClick={() => aller('presentation')} aria-label="Energy@School, retour à la présentation" className="es-marque">
            <img src={`${import.meta.env.BASE_URL}energy-logo.png`} alt="Energy@School" width="174" height="72" style={{ height: 64, width: 'auto', display: 'block' }} />
            <span className="es-marque-texte">Dispositif CEA et Grenoble INP – Ense³, UGA · simulations pour préparer la journée et y revenir ensuite</span>
          </button>
          <div className="es-utils">
            <button onClick={() => aller('a-propos')} className="es-util" aria-current={slug === 'a-propos' ? 'page' : undefined}><Emo e="ℹ️"/> À propos</button>
            <a href="https://paillasse-virtuelle.fr/" target="_blank" rel="noopener noreferrer" title="Toutes les simulations de chimie et de physique" className="es-util es-util-logo">
              <img src={`${import.meta.env.BASE_URL}paillasse-logo.png`} alt="Paillasse virtuelle" height="28" style={{ height: 28, width: 'auto' }} />
            </a>
            {nbFiches > 0 && slug !== 'mes-fiches' && <button onClick={() => aller('mes-fiches')} className="es-util" title="Mes fiches de révision"><Emo e="📚"/> Mes fiches</button>}
            {slug === 'presentation' && <button onClick={partager} className="es-util">{copie ? <><Emo e="✅"/> Lien copié</> : <><Emo e="🔗"/> Partager</>}</button>}
            <BoutonCompte aller={aller} />
          </div>
        </div>
        <div className={`es-nav-bande${modeEleveConf ? ' es-nav-masque-mobile' : ''}`}>
          <nav aria-label="Ateliers" className="es-nav">
            <div className="es-groupe">
              <span className="es-groupe-titre">Avant la journée</span>
              <div className="es-groupe-liste">
                {onglet(PAGES[0])}
                {onglet(PAGES.find(p => p.slug === 'conference'))}
              </div>
            </div>
            {GROUPES.map(g => (
              <div key={g} className="es-groupe">
                <span className="es-groupe-titre">{g}</span>
                <div className="es-groupe-liste">{PAGES.filter(p => p.groupe === g).map(onglet)}</div>
              </div>
            ))}
          </nav>
        </div>
      </header>

      <main style={{ flex: 1, width: '100%', maxWidth: 1400, margin: '0 auto', padding: '16px 20px 24px', boxSizing: 'border-box' }}>
        {slug !== 'presentation' && (
          <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '4px 0 14px', flexWrap: 'wrap' }}>
            <span aria-hidden="true" style={{ color: page.couleur, display: 'flex', flexShrink: 0 }}><Emo e={page.icone} t={36}/></span>
            <h1 style={{ margin: 0, flex: 1, fontFamily: "'Outfit', sans-serif", fontWeight: 800, letterSpacing: '-0.02em', color: '#0c1a2e', fontSize: 'clamp(26px, 3.8vw, 40px)', lineHeight: 1.1, textWrap: 'balance' }}>{page.nom}</h1>
            {!page.compte && <button onClick={partager} className="es-util">{copie ? <><Emo e="✅"/> Lien copié</> : <><Emo e="🔗"/> Partager</>}</button>}
          </div>)}
        <Composant key={slug} aller={aller} />
      </main>

      <footer className="no-print" style={{ textAlign: 'center', fontSize: '0.82rem', color: '#3d4d63', padding: '18px 12px', borderTop: '1px solid #eadfd2', background: 'white' }}>
        © {new Date().getFullYear()} Nils Aronssohn — Lycée Argouges, Grenoble ·{' '}
        <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/deed.fr" target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>CC BY-NC-ND 4.0</a>
        {' '}· libre d'accès, reproduction et modification non autorisées ·{' '}
        <a href="https://paillasse-virtuelle.fr/" style={{ color: 'inherit', fontWeight: 700 }}>Paillasse virtuelle : toutes les autres simulations de chimie et de physique</a>
        {' '}·{' '}
        <a href="?atelier=a-propos" onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); aller('a-propos'); }} style={{ color: 'inherit', fontWeight: 700 }}>À propos</a>
      </footer>
      {slug !== 'conference' && !page.compte && <SignalerProbleme slug={slug} titre={page.nom} />}
      <Calculatrice visible={!page.compte && slug !== 'presentation' && slug !== 'a-propos' && slug !== 'classement' && slug !== 'mes-fiches' && slug !== 'conference'} />
    </div>
  );
}
