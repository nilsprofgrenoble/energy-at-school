// ════════════════════════════════════════════════════════════════════════════
//  CLIENT DU SERVEUR (Supabase) d'Energy@School — mêmes comptes que la Paillasse virtuelle (même serveur),
//  copie du client de simulations-chimie/src/serveur.js. Connexion des élèves et des professeurs, lecture et écriture des données.
//  Aucune dépendance : on parle directement aux trois services de Supabase (connexion, base, fonction « comptes »).
//  La clé ci-dessous est la clé « publishable » : elle est faite pour être publique. Ce qu'un utilisateur peut lire
//  ou écrire est décidé par les règles d'accès de la base (supabase/01-base.sql de simulations-chimie), pas par cette clé.
//  La clé secrète n'est JAMAIS dans le site.
// ════════════════════════════════════════════════════════════════════════════
import { useSyncExternalStore } from 'react';

const URL_SB = (import.meta.env.VITE_SB_URL || 'https://pqgzlklnynbkgiwmbzdj.supabase.co').replace(/\/$/, '');
const CLE_PUBLIQUE = import.meta.env.VITE_SB_KEY || 'sb_publishable_i2K6w3cEgTNcgmLWhuYx8w_9gXT6-tB';
export const DOMAINE = 'eleves.example.com';       // adresses fictives des élèves (voir supabase/functions/comptes)
const CLE_STOCKAGE = 'es-sb-session-v1';       // clé propre à Energy@School (le site de la Paillasse a la sienne)

// ── Session : gardée dans l'onglet (sessionStorage), ou dans le navigateur si l'élève coche « rester connecté » ──
function stockage(persistant) { try { return persistant ? window.localStorage : window.sessionStorage; } catch { return null; } }
function lireSession() {
  for (const p of [false, true]) {
    try {
      const s = JSON.parse(stockage(p)?.getItem(CLE_STOCKAGE) || 'null');
      if (s && s.access_token && s.refresh_token) return { ...s, persistant: p };
    } catch { /* session illisible : on l'ignore */ }
  }
  return null;
}
let session = lireSession();
const abonnes = new Set();
function ecrireSession(s) {
  session = s;
  for (const p of [false, true]) {
    try {
      if (s && p === !!s.persistant) stockage(p)?.setItem(CLE_STOCKAGE, JSON.stringify(s));
      else stockage(p)?.removeItem(CLE_STOCKAGE);
    } catch { /* indisponible */ }
  }
  abonnes.forEach(f => f());
}
// Plusieurs onglets ouverts avec « rester connecté » partagent la même session. Quand l'un renouvelle le jeton,
// les autres doivent reprendre le nouveau : réutiliser l'ancien ferait croire à Supabase à un vol de jeton,
// et il fermerait la session partout. Même chose pour une déconnexion faite dans un autre onglet.
const jetonsDe = s => ({ access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at });
function relireAutresOnglets() {
  if (!session?.persistant) return;
  try {
    const s = JSON.parse(window.localStorage.getItem(CLE_STOCKAGE) || 'null');
    if (s?.refresh_token && s.refresh_token !== session.refresh_token) session = { ...session, ...jetonsDe(s) };
  } catch { /* indisponible */ }
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key !== CLE_STOCKAGE) return;
    try { if (e.storageArea !== window.localStorage) return; } catch { return; }
    let s = null;
    try { s = JSON.parse(e.newValue || 'null'); } catch { /* illisible */ }
    if (!s?.refresh_token) { if (session?.persistant) { session = null; abonnes.forEach(f => f()); } return; }
    session = session ? { ...session, ...jetonsDe(s), profil: s.profil || session.profil } : { ...s, persistant: true };
    abonnes.forEach(f => f());
  });
}
export const getSession = () => session;
const abonner = f => { abonnes.add(f); return () => abonnes.delete(f); };
export const surSession = abonner;      // abonnement aux changements de session (connexion, déconnexion, profil chargé)
export const useSession = () => useSyncExternalStore(abonner, getSession, getSession);
export const estEleve = s => s?.profil?.role === 'eleve';
export const estProf = s => s?.profil?.role === 'prof';

class ErreurServeur extends Error { constructor(message, statut) { super(message); this.statut = statut; } }
const messageDe = async r => {
  try { const j = await r.json(); return j.erreur || j.error_description || j.msg || j.message || j.error || `Erreur ${r.status}`; } catch { return `Erreur ${r.status}`; }
};

// ── Jeton d'accès : renouvelé automatiquement quand il approche de son expiration ──
let renouvellement = null;
async function renouveler(force = false) {
  if (renouvellement) return renouvellement;
  const avant = session?.refresh_token;
  relireAutresOnglets();
  // déjà renouvelé par un autre onglet, ou pas encore nécessaire (force : le serveur a refusé le jeton)
  if (session && (session.refresh_token !== avant || (!force && session.expires_at - Date.now() / 1000 >= 60))) return undefined;
  const s = session;
  if (!s) throw new ErreurServeur('Non connecté.', 401);
  renouvellement = (async () => {
    try {
      const r = await fetch(`${URL_SB}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST', headers: { apikey: CLE_PUBLIQUE, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) });
      if (!r.ok) { if (r.status >= 400 && r.status < 500) ecrireSession(null); throw new ErreurServeur('Session expirée : reconnectez-vous.', r.status); }
      const j = await r.json();
      if (session) ecrireSession({ ...session, access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600) });
    } finally { renouvellement = null; }
  })();
  return renouvellement;
}
async function jeton() {
  if (!session) throw new ErreurServeur('Non connecté.', 401);
  if (session.expires_at - Date.now() / 1000 < 60) await renouveler();
  return session.access_token;
}
async function appeler(url, { method = 'GET', corps, entetes = {}, keepalive = false } = {}) {
  const faire = async () => fetch(url, {
    method, keepalive,
    headers: { apikey: CLE_PUBLIQUE, Authorization: `Bearer ${await jeton()}`, 'Content-Type': 'application/json', ...entetes },
    body: corps === undefined ? undefined : JSON.stringify(corps) });
  let r = await faire();
  if (r.status === 401 && session) { try { await renouveler(true); r = await faire(); } catch { /* on traite la réponse d'origine */ } }
  if (!r.ok) throw new ErreurServeur(await messageDe(r), r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// ── Base de données (PostgREST) ──
export const rest = (chemin, options) => appeler(`${URL_SB}/rest/v1/${chemin}`, options);
// ── Fonctions de la base (RPC) ──
// Enseignant connecté : jeton envoyé. Élève sans compte (préparation de la conférence) : seule la clé publique est envoyée.
export const rpc = (nom, corps = {}) => appeler(`${URL_SB}/rest/v1/rpc/${nom}`, { method: 'POST', corps });
export async function rpcPublic(nom, corps = {}) {
  let r;
  try { r = await fetch(`${URL_SB}/rest/v1/rpc/${nom}`, { method: 'POST', headers: { apikey: CLE_PUBLIQUE, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }); }
  catch { throw new ErreurServeur('Serveur injoignable : vérifiez votre connexion internet.', 0); }
  if (!r.ok) throw new ErreurServeur(await messageDe(r), r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
// Signalement d'un problème (supabase/21-signalements.sql) : ouvert à tous, même sans compte, en écriture seule. Seule la clé publique est envoyée.
export async function envoyerSignalement(corps) {
  let r;
  try { r = await fetch(`${URL_SB}/rest/v1/signalements`, { method: 'POST', headers: { apikey: CLE_PUBLIQUE, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(corps) }); }
  catch { throw new ErreurServeur('Serveur injoignable : vérifiez votre connexion internet.', 0); }
  if (!r.ok) throw new ErreurServeur(await messageDe(r), r.status);
}
// Capture d'écran facultative (supabase/22-signalements-capture-etat.sql) : dépôt ouvert à tous (image JPEG légère), lecture et suppression réservées à l'administrateur.
export async function envoyerCapture(blob) {
  const chemin = `${crypto.randomUUID()}.jpg`;
  let r;
  try { r = await fetch(`${URL_SB}/storage/v1/object/signalements/${chemin}`, { method: 'POST', headers: { apikey: CLE_PUBLIQUE, 'Content-Type': 'image/jpeg' }, body: blob }); }
  catch { throw new ErreurServeur('Serveur injoignable : vérifiez votre connexion internet.', 0); }
  if (!r.ok) throw new ErreurServeur(await messageDe(r), r.status);
  return chemin;
}
// Classement DE CLASSE (supabase/01-classement-de-classe.sql de ce dépôt) : réservé aux élèves de la classe et à leurs professeurs (la base refuse les autres).
export const lireClassementClasse = classeId => rpc('energy_classement_classe', { c: classeId });
// Fichiers des documents enseignants (supabase/02-documents-enseignants.sql) : dossier privé, lu et écrit avec le jeton du compte connecté.
const urlFichier = nom => `${URL_SB}/storage/v1/object/energy-documents/${encodeURIComponent(nom)}`;
async function fichier(nom, options) {
  const r = await fetch(urlFichier(nom), { ...options, headers: { apikey: CLE_PUBLIQUE, Authorization: `Bearer ${await jeton()}`, ...options?.headers } });
  if (!r.ok) throw new ErreurServeur(await messageDe(r), r.status);
  return r;
}
export const lireFichierPrive = async nom => (await fichier(nom)).blob();
export const deposerFichierPrive = (nom, blob) => fichier(nom, { method: 'POST', headers: { 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true' }, body: blob });
// Lit toutes les lignes, par pages de 1000
export async function toutLire(chemin) {
  const lignes = [];
  for (let debut = 0; ; debut += 1000) {
    const page = await rest(chemin, { entetes: { Range: `${debut}-${debut + 999}`, 'Range-Unit': 'items' } });
    lignes.push(...page);
    if (page.length < 1000) return lignes;
  }
}

// ── Connexion ──
export const emailDe = identifiant => {
  const id = identifiant.replace(/\s+/g, '').toLowerCase();     // tolère espaces (« tstl1 - 07 ») et majuscules (clavier de téléphone)
  return id.includes('@') ? id : `${id}@${DOMAINE}`;       // un élève tape « tstl1-07 » ; un professeur, son adresse
};
async function chargerProfil() {
  // « acces_energy » (supabase/19-acces-energy.sql de la Paillasse) : accès à Energy@School accordé par l'administrateur, qui l'a toujours
  let prof, accesConnu = true;
  try { prof = await rest('professeurs?select=nom,admin,acces_energy'); }
  catch { prof = await rest('professeurs?select=nom'); accesConnu = false; }
  if (prof.length) return { role: 'prof', nom: prof[0].nom, admin: !!prof[0].admin, energy: accesConnu ? !!prof[0].admin || !!prof[0].acces_energy : null };
  let el;
  try { el = await rest('eleves?select=identifiant,classe_id,classes(nom,site)'); }
  catch { el = await rest('eleves?select=identifiant,classe_id,classes(nom)'); }     // script SQL 11 pas encore appliqué : pas de séparation des sites
  if (el.length && el[0].classes?.site === 'paillasse') throw new ErreurServeur('Ce compte est destiné à la Paillasse virtuelle, pas à Energy@School. Demandez à votre professeur.', 403);
  if (el.length) return { role: 'eleve', identifiant: el[0].identifiant, classe_id: el[0].classe_id, classe: el[0].classes?.nom || '' };
  return null;
}
export async function connexion(identifiant, motDePasse, persistant = false) {
  let r;
  try {
    r = await fetch(`${URL_SB}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: { apikey: CLE_PUBLIQUE, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailDe(identifiant), password: motDePasse }) });
  } catch { throw new ErreurServeur('Serveur injoignable : vérifiez votre connexion internet.', 0); }
  if (!r.ok) throw new ErreurServeur(r.status === 400 || r.status === 401 ? 'Identifiant ou mot de passe incorrect.' : await messageDe(r), r.status);
  const j = await r.json();
  ecrireSession({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
    user: { id: j.user?.id }, profil: null, persistant });
  try {
    const profil = await chargerProfil();
    if (!profil) { ecrireSession(null); throw new ErreurServeur('Ce compte n’est rattaché à aucune classe.', 403); }
    ecrireSession({ ...session, profil });
  } catch (e) { if (session) ecrireSession(null); throw e; }
}
export const avantDeconnexion = [];      // tâches à terminer pendant que l'élève est encore connecté (ex. envoyer sa progression)
export async function deconnexion() {
  const s = session;
  try { await Promise.race([Promise.allSettled(avantDeconnexion.map(f => f())), new Promise(r => setTimeout(r, 2000))]); } catch { /* sans importance */ }
  ecrireSession(null);
  if (s) { try { await fetch(`${URL_SB}/auth/v1/logout`, { method: 'POST', headers: { apikey: CLE_PUBLIQUE, Authorization: `Bearer ${s.access_token}` } }); } catch { /* sans importance */ } }
}
// Recharge le profil après un rechargement de la page (la session est restaurée sans profil à jour)
export async function restaurer() {
  if (!session) return;
  try { const profil = await chargerProfil(); if (profil) ecrireSession({ ...session, profil }); else ecrireSession(null); }
  catch (e) { if (e.statut === 401 || e.statut === 403) ecrireSession(null); }
}
export async function changerMotDePasse(nouveau) {
  await appeler(`${URL_SB}/auth/v1/user`, { method: 'PUT', corps: { password: nouveau } });
}
