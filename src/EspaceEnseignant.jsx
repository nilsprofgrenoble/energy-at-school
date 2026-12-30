// ═══════════════════════════════════════════════════════════════════════════
//  ESPACE ENSEIGNANT D'ENERGY@SCHOOL : « Ma journée Energy@School »
//  Une seule page pour le professeur connecté : la date de sa journée, un compte à rebours,
//  trois étapes cochées toutes seules d'après ce qui est vraiment fait (sondage, classe, élèves au travail),
//  l'avancement de ses élèves en un coup d'œil, un message prêt à envoyer aux élèves, et le pont vers la Paillasse.
//  Aucune table nouvelle : tout est lu dans ce qui existe déjà (classes, élèves, energy_progres, conférence).
//  La date de la journée reste sur l'appareil du professeur (localStorage).
// ═══════════════════════════════════════════════════════════════════════════
import { useState, useEffect, useCallback } from 'react';
import { useSession, estProf, rest, rpc, toutLire } from './serveur';
import { TOUS_PARCOURS, DEFIS, termine, bilan } from './avancement';
import { seDeconnecter } from './Compte';
import { Emo, Pic } from './Pictos';
import { DocumentsJournee } from './Documents';

export const MAIL_NILS = 'nils.aronssohn@ac-grenoble.fr';
const SITE = 'https://energy.paillasse-virtuelle.fr/';
const PAILLASSE = 'https://paillasse-virtuelle.fr/';
export const LIEN_CREER_CLASSE = `${PAILLASSE}?sim=40&energy=classe`;   // « Mes classes » de la Paillasse, formulaire de création ouvert sur « Les deux sites »

export const mailAcces = () => `mailto:${MAIL_NILS}?subject=${encodeURIComponent('Energy@School : accès enseignant')}&body=${encodeURIComponent(
  `Bonjour Nils,\n\nJe participe à une journée Energy@School avec ma classe. Peux-tu m'ouvrir (ou me renvoyer) un accès enseignant ?\n\nNom :\nÉtablissement :\nAdresse académique :\nDate de la journée (si je la connais) :\n\nMerci !`)}`;

// ── Date de la journée : gardée sur l'appareil, par compte ──
const cleDate = id => `es-journee-${id || 'prof'}`;
const lireDate = id => { try { return window.localStorage.getItem(cleDate(id)) || ''; } catch { return ''; } };
const ecrireDate = (id, v) => { try { if (v) window.localStorage.setItem(cleDate(id), v); else window.localStorage.removeItem(cleDate(id)); } catch { /* indisponible */ } };
const JOUR = 86400e3;
export function joursAvant(dateIso, maintenant = new Date()) {
  if (!dateIso) return null;
  const [a, m, j] = dateIso.split('-').map(Number);
  if (!a || !m || !j) return null;
  const cible = Date.UTC(a, m - 1, j), auj = Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  return Math.round((cible - auj) / JOUR);
}
const dateLongue = iso => { try { const [a, m, j] = iso.split('-').map(Number); return new Date(a, m - 1, j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); } catch { return iso; } };
const dateMoins = (iso, n) => { const [a, m, j] = iso.split('-').map(Number); return new Date(a, m - 1, j - n).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); };

// ── Lecture de tout ce qui décide des coches ──
function useDonnees(actif) {
  const [d, setD] = useState(null);
  const charger = useCallback(async () => {
    const r = { classes: [], eleves: [], progres: [], seance: null, maison: [], bilans: [], erreur: '' };
    try { r.classes = await rest('classes?select=id,nom,site&site=in.(energy,deux)&order=cree_le'); } catch { r.erreur = 'lecture'; }
    if (r.classes.length) {
      try {
        r.eleves = await toutLire(`eleves?select=user_id,classe_id&classe_id=in.(${r.classes.map(c => c.id).join(',')})`);
        if (r.eleves.length) r.progres = await toutLire(`energy_progres?select=user_id,cle,etape,total,reussies&user_id=in.(${r.eleves.map(e => e.user_id).join(',')})`);
      } catch { /* sans avancement lisible : les coches restent prudentes */ }
    }
    try { r.seance = await rpc('conf_en_cours'); } catch { r.seance = null; }
    try { r.maison = (await rpc('conf_maison_liste')) || []; } catch { r.maison = []; }
    try { r.bilans = await rest('conf_bilans?select=id,classe,cree_le,nb_eleves&order=cree_le.desc'); } catch { r.bilans = []; }
    setD(r);
  }, []);
  useEffect(() => { if (actif) charger(); }, [actif, charger]);
  return [d, charger];
}

// Avancement des élèves, toutes classes Energy@School confondues (ou une classe)
export function resumeEleves(eleves, progres) {
  const parEleve = new Map(eleves.map(e => [e.user_id, {}]));
  progres.forEach(l => { const s = parEleve.get(l.user_id); if (s) s[l.cle] = l; });
  let actifs = 0, unParcours = 0, parcours = 0, defis = 0, meilleur = null;
  parEleve.forEach(suivi => {
    const n = Object.keys(suivi).length, b = bilan(suivi);
    if (n) actifs++;
    const p = TOUS_PARCOURS.filter(x => termine(suivi[x.cle])).length;
    if (p) unParcours++;
    parcours += p; defis += DEFIS.filter(x => termine(suivi[x.cle])).length;
    if (!meilleur || b.points > meilleur.points) meilleur = b;
  });
  return { total: eleves.length, actifs, unParcours, parcours, defis, meilleur: meilleur && meilleur.points > 0 ? meilleur : null };
}

// ── Pièces de la page ──
function Anneau({ fait, total }) {
  const r = 26, c = 2 * Math.PI * r, part = total ? fait / total : 0;
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" role="img" aria-label={`${fait} étape${fait > 1 ? 's' : ''} sur ${total}`} style={{ flex: 'none' }}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="#fde2c8" strokeWidth="7" />
      <circle cx="32" cy="32" r={r} fill="none" stroke={part >= 1 ? '#16a34a' : '#ea580c'} strokeWidth="7" strokeLinecap="round"
        strokeDasharray={`${c * part} ${c}`} transform="rotate(-90 32 32)" style={{ transition: 'stroke-dasharray .6s' }} />
      <text x="32" y="34" textAnchor="middle" fontSize="16" fontWeight="900" fill="#0c1a2e" fontFamily="Outfit, sans-serif">{fait}/{total}</text>
      <text x="32" y="45" textAnchor="middle" fontSize="8" fontWeight="700" fill="#3d4d63" fontFamily="Nunito, sans-serif">étapes</text>
    </svg>);
}

const ETATS = {
  fait: { texte: 'Fait', classe: 'ee-pastille-fait', icone: '✅' },
  encours: { texte: 'En cours', classe: 'ee-pastille-encours', icone: '⏳' },
  afaire: { texte: 'À faire', classe: 'ee-pastille-afaire', icone: null },
  bloque: { texte: 'Accès à ouvrir', classe: 'ee-pastille-bloque', icone: '🔒' },
};
function Etape({ n, titre, etat, quand, children, actions }) {
  const e = ETATS[etat];
  return (
    <li className={`ee-etape ee-etape-${etat}`}>
      <div className="ee-num" aria-hidden="true">{etat === 'fait' ? <Pic n="check" t={22}/> : n}</div>
      <div className="ee-etape-corps">
        <div className="ee-etape-tete">
          <h3>{titre}</h3>
          <span className={`ee-pastille ${e.classe}`}>{e.icone && <Emo e={e.icone}/>} {e.texte}</span>
          {quand && <span className="ee-quand"><Pic n="stopwatch"/> {quand}</span>}
        </div>
        <div className="ee-etape-texte">{children}</div>
        {actions && <div className="ee-actions">{actions}</div>}
      </div>
    </li>);
}

function MessageEleves({ date }) {
  const [copie, setCopie] = useState(false);
  const texte = `Bonjour à toutes et à tous,\n\n${date ? `Notre journée Energy@School a lieu le ${dateLongue(date)}.` : 'Notre journée Energy@School approche.'} Pour la préparer, allez sur ${SITE}\n\n1. Cliquez sur « Se connecter » (en haut à droite) et tapez l'identifiant et le mot de passe que je vous ai donnés.\n2. Faites le parcours guidé de vos deux ateliers : on avance étape par étape, comme pendant le TP.\n3. Ensuite, si vous voulez, relevez les défis : chaque parcours terminé et chaque défi relevé vous font monter de niveau.\n\nÀ bientôt !`;
  const copier = async () => {
    try { await navigator.clipboard.writeText(texte); setCopie(true); setTimeout(() => setCopie(false), 2500); }
    catch { window.prompt('Copiez ce message :', texte); }
  };
  return (
    <details className="ee-replie">
      <summary><Pic n="mail"/> Message prêt à envoyer à vos élèves (ENT, Pronote…)</summary>
      <pre className="ee-message">{texte}</pre>
      <button onClick={copier} className="ee-btn ee-btn-clair">{copie ? <><Emo e="✅"/> Copié</> : <><Pic n="clipboard"/> Copier le message</>}</button>
    </details>);
}

// ── Page ──
export function EspaceEnseignant({ aller }) {
  const s = useSession();
  const prof = estProf(s);
  const uid = s?.user?.id;
  const [date, setDate] = useState(() => lireDate(uid));
  useEffect(() => { setDate(lireDate(uid)); }, [uid]);
  const [d] = useDonnees(prof);
  if (!prof) return <div className="ee-carte">Cette page est réservée aux enseignant·es connecté·es. <button onClick={() => aller('presentation')} className="ee-btn ee-btn-clair">Retour</button></div>;

  const acces = s.profil.energy;              // null : inconnu (serveur ancien) → on ne bloque rien
  const sansAcces = acces === false;
  const va = page => e => { e.preventDefault(); aller(page); };
  const j = joursAvant(date);
  const changerDate = v => { setDate(v); ecrireDate(uid, v); };

  const conf = !d ? 'afaire' : d.bilans.length ? 'fait' : d.seance || d.maison.length ? 'encours' : 'afaire';
  const classe = sansAcces ? 'bloque' : !d ? 'afaire' : d.classes.length ? 'fait' : 'afaire';
  const res = d ? resumeEleves(d.eleves, d.progres) : null;
  const ateliers = !d || !res?.total ? 'afaire' : res.unParcours >= Math.max(1, Math.ceil(res.total / 2)) ? 'fait' : res.actifs ? 'encours' : 'afaire';
  const apres = j !== null && j < 0;
  const faits = [conf, classe, ateliers].filter(x => x === 'fait').length;
  const quand = n => (date && j !== null && j > n ? `avant le ${dateMoins(date, n)}` : null);

  const prochaine = conf !== 'fait' ? 1 : classe !== 'fait' ? 2 : ateliers !== 'fait' ? 3 : 0;
  const encouragement = faits === 3 ? 'Votre classe est prête pour la journée. Bravo !'
    : prochaine === 1 ? 'Suggestion : commencer par le sondage de la conférence (10 minutes, vos élèves n’ont pas besoin de compte).'
    : prochaine === 2 ? 'Suggestion : créer votre classe, pour que vos élèves gardent leur avancement.'
    : 'Suggestion : lancer vos élèves sur le parcours guidé de leurs ateliers.';

  return (
    <div className="ee">
      {/* En-tête : bonjour, date de la journée, compte à rebours, avancement */}
      <section className="ee-tete">
        <div className="ee-tete-texte">
          <span className="ee-etiquette">Mon espace enseignant</span>
          <h2>Bonjour {s.profil.nom} <Emo e="👋"/></h2>
          <p>{encouragement}{faits < 3 && <span className="ee-ordre"> Les trois étapes se font dans l'ordre que vous voulez.</span>}</p>
          <label className="ee-date">
            <span>Date de ma journée Energy@School</span>
            <input type="date" value={date} onChange={e => changerDate(e.target.value)} />
          </label>
        </div>
        <div className="ee-tete-chiffres">
          {j !== null && (
            <div className={`ee-rebours${j < 0 ? ' ee-rebours-passe' : ''}`} aria-live="polite">
              {j > 0 ? <><b>J-{j}</b><span>{dateLongue(date)}</span></>
                : j === 0 ? <><b>C'est aujourd'hui !</b><span>Bonne journée à l'Ense³</span></>
                : <><b>Journée faite</b><span>le {dateLongue(date)}</span></>}
            </div>)}
          <div className="ee-avance"><Anneau fait={faits} total={3} /><span className="ee-avance-txt">de préparation<br/>faites</span></div>
        </div>
      </section>

      {sansAcces && (
        <section className="ee-alerte" role="status">
          <b><Pic n="lock"/> Votre accès Energy@School n'est pas encore ouvert.</b>
          <p>Vous pouvez déjà essayer le sondage de la conférence et parcourir toutes les simulations. Pour créer votre classe et lancer le sondage avec vos élèves, il faut l'accès : c'est Nils Aronssohn qui l'ouvre, en quelques minutes.</p>
          <a className="ee-btn" href={mailAcces()}><Pic n="mail"/> Demander l'accès par mail</a>
        </section>)}

      <ol className="ee-etapes">
        <Etape n={1} etat={conf} titre="Préparer la conférence avec ma classe" quand={quand(7)}
          actions={<>
            <a href="?atelier=conference" onClick={va('conference')} className="ee-btn">{conf === 'fait' ? 'Voir mes bilans' : conf === 'encours' ? 'Reprendre le sondage' : 'Préparer la conférence'} ›</a>
          </>}>
          {conf === 'fait'
            ? <>Bilan prêt{d.bilans[0] ? <> : <b>{d.bilans[0].classe}</b>{d.bilans[0].nb_eleves ? `, ${d.bilans[0].nb_eleves} élèves` : ''}</> : null}. Pensez à l'imprimer ou à l'envoyer aux intervenants avant la journée.</>
            : conf === 'encours'
              ? <>Un sondage est ouvert{d.maison.length ? ' (à la maison)' : ''}. Clôturez-le pour obtenir le bilan de la classe.</>
              : <>10 questions sur l'énergie, en classe (code à 6 chiffres : <b>vos élèves n'ont pas besoin de compte</b>, ceux qui en ont un tapent aussi le code), à la maison ou sur papier. Les élèves ne voient pas les réponses ; vous obtenez le bilan des idées fausses de la classe. <b>10 minutes.</b></>}
        </Etape>

        <Etape n={2} etat={classe} titre="Créer ma classe"
          actions={classe === 'fait'
            ? <a href="?atelier=suivi" onClick={va('suivi')} className="ee-btn ee-btn-clair">Suivi détaillé ›</a>
            : sansAcces ? <a className="ee-btn ee-btn-clair" href={mailAcces()}><Pic n="mail"/> Demander l'accès</a>
            : <a href={LIEN_CREER_CLASSE} target="_blank" rel="noopener noreferrer" className="ee-btn">Créer ma classe ↗</a>}>
          {classe === 'fait'
            ? <>{d.classes.map(c => c.nom).join(' · ')} : {res.total} compte{res.total > 1 ? 's' : ''} élève{res.total > 1 ? 's' : ''}. Leur avancement s'enregistre et apparaît ici.</>
            : <>La classe se crée sur la Paillasse virtuelle, avec le même identifiant et le même mot de passe. Le formulaire s'ouvre directement : donnez un nom, choisissez <b>« Les deux sites »</b>, imprimez les identifiants. <b>3 minutes.</b></>}
        </Etape>

        <Etape n={3} etat={ateliers} titre="Lancer mes élèves sur les ateliers" quand={quand(1)}
          actions={<a href="?atelier=production-1" onClick={va('production-1')} className="ee-btn ee-btn-clair">Ouvrir un atelier ›</a>}>
          {res?.total
            ? <><b>{res.actifs}</b> élève{res.actifs > 1 ? 's' : ''} sur {res.total} {res.actifs > 1 ? 'ont' : 'a'} commencé, <b>{res.unParcours}</b> {res.unParcours > 1 ? 'ont' : 'a'} fini au moins un parcours guidé. </>
            : null}
          Faites le premier parcours guidé <b>en classe, avec eux</b> (vidéoprojecteur) : seuls, la première fois, ils décrochent. Ensuite, ils finissent leurs deux ateliers à la maison.
          <MessageEleves date={date} />
        </Etape>
      </ol>

      {!sansAcces && <DocumentsJournee admin={!!s.profil.admin} />}

      {/* L'avancement de la classe : la raison de revenir */}
      {res?.total > 0 && (
        <section className="ee-carte">
          <div className="ee-carte-tete"><h3><Pic n="chartup"/> Mes élèves en ce moment</h3>
            <a href="?atelier=suivi" onClick={va('suivi')} className="ee-lien">Élève par élève ›</a></div>
          <div className="ee-chiffres">
            <div><b>{res.actifs}<small>/{res.total}</small></b><span>ont commencé</span></div>
            <div><b>{res.parcours}</b><span>parcours terminés</span></div>
            <div><b>{res.defis}</b><span>défis relevés</span></div>
            <div><b>{res.meilleur ? <Emo e={res.meilleur.niveau.icone}/> : '—'}</b><span>{res.meilleur ? `meilleur niveau : ${res.meilleur.niveau.nom}` : 'pas encore de niveau'}</span></div>
          </div>
          <a href="?atelier=classement" onClick={va('classement')} className="ee-lien"><Pic n="trophy"/> Classement de la classe (pseudos, élèves volontaires)</a>
        </section>)}

      {apres && (
        <section className="ee-carte ee-apres">
          <h3><Pic n="party"/> Après la journée</h3>
          <p>Les élèves peuvent revenir sur les pages pour explorer librement, relever les défis et découvrir les ateliers qu'ils n'ont pas faits. Leurs fiches « À retenir » les attendent dans « Mes fiches ».</p>
          <a className="ee-btn ee-btn-clair" href={`mailto:${MAIL_NILS}?subject=${encodeURIComponent('Energy@School : mon retour')}`}><Pic n="mail"/> Dire à Nils ce qui a marché (ou pas)</a>
        </section>)}

      {/* Le pont vers la Paillasse : même compte, même principe */}
      <section className="ee-paillasse">
        <img src={`${import.meta.env.BASE_URL}paillasse-logo.png`} alt="Paillasse virtuelle" width="150" height="55" />
        <div>
          <h3>Votre compte ouvre aussi la Paillasse virtuelle</h3>
          <p>Même identifiant, même principe, pour toute l'année : plus de 350 simulations et 4 000 exercices de physique-chimie, de la Seconde au BTS.
            Le sondage de la conférence vous a plu ? Les <b>Questions en direct</b> marchent pareil, sur les chapitres de votre programme : une question au tableau, les élèves répondent sur leur téléphone.</p>
          <div className="ee-actions">
            <a className="ee-btn ee-btn-bleu" href={`${PAILLASSE}?sim=40`} target="_blank" rel="noopener noreferrer">Questions en direct ↗</a>
            <a className="ee-lien" href={PAILLASSE} target="_blank" rel="noopener noreferrer">Découvrir la Paillasse virtuelle ↗</a>
          </div>
        </div>
      </section>

      <div className="ee-pied">
        <a href={`mailto:${MAIL_NILS}?subject=${encodeURIComponent('Energy@School : une question')}`} className="ee-lien"><Pic n="mail"/> Une question, un bug ? Écrire à Nils</a>
        <button onClick={seDeconnecter} className="ee-btn ee-btn-clair ee-btn-rouge">Se déconnecter</button>
      </div>
    </div>);
}
