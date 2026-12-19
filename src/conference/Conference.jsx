import { useState, useEffect, useRef, useCallback } from 'react';
import { useSession, estProf, rpc, rpcPublic, rest } from '../serveur';
import { mailAcces } from '../EspaceEnseignant';
import { Pic } from '../Pictos';
import { cardStyle } from '../commun';
import { QUESTIONS, pourServeur } from './questions';
import { analyserBilan, CATEGORIES, pct, dateFr, texteBilan, EFFECTIF_MIN } from './analyse';

// ════════════════════════════════════════════════════════════════════════════
//  PRÉPARER LA CONFÉRENCE : sondage de 10 questions, sans correction, avant la journée Energy@School.
//  Deux modes : « en classe » (l'enseignant affiche les questions une par une) et « à la maison » (chaque élève à son rythme,
//  jusqu'à une date limite). Élèves : code à 6 chiffres, sans compte. Enseignant : compte Energy@School.
//  Serveur : supabase/57-conference-sondage.sql et 65-conference-maison.sql (dépôt simulations-chimie).
// ════════════════════════════════════════════════════════════════════════════

const ORANGE = '#ea580c', ENCRE = '#0c1a2e', GRIS = '#3d4d63';
const LETTRES = 'ABCDE';
const btn = (fond = ORANGE, texte = '#fff') => ({ border: 0, borderRadius: 12, padding: '12px 20px', font: "800 16px 'Nunito', sans-serif", cursor: 'pointer', background: fond, color: texte, display: 'inline-flex', alignItems: 'center', gap: 8, justifyContent: 'center' });
const btnClair = { ...btn('#fff', ENCRE), border: '2px solid #eadfd2' };
const erreurStyle = { background: '#fee2e2', color: '#991b1b', borderRadius: 10, padding: '10px 14px', fontWeight: 700, fontSize: 14.5 };

function useSondage(fonction, ms) {            // interroge le serveur toutes les `ms` ms tant que l'onglet est visible
  const [etat, setEtat] = useState(null);
  const [panne, setPanne] = useState(false);
  const rafraichir = useCallback(async () => {
    try { setEtat(await fonction()); setPanne(false); } catch (e) { if (e?.statut >= 400 && e?.statut < 500) { setEtat({ erreur: e.message }); } else setPanne(true); }
  }, [fonction]);
  useEffect(() => {
    rafraichir();
    const t = setInterval(() => { if (!document.hidden) rafraichir(); }, ms);
    return () => clearInterval(t);
  }, [rafraichir, ms]);
  return [etat, panne, rafraichir];
}

// ─────────────────────────────── ÉLÈVE ───────────────────────────────

const CLE_ELEVE = 'es-conf-eleve';
// En classe : sessionStorage (un ordinateur partagé ne garde pas la place de l'élève précédent).
// À la maison : localStorage, pour que l'élève puisse fermer l'onglet et reprendre plus tard sur le même appareil.
const lireEleve = () => { try { return JSON.parse(sessionStorage.getItem(CLE_ELEVE) || localStorage.getItem(CLE_ELEVE) || 'null'); } catch { return null; } };
const ecrireEleve = e => {
  try {
    sessionStorage.removeItem(CLE_ELEVE); localStorage.removeItem(CLE_ELEVE);
    if (e) (e.mode === 'maison' ? localStorage : sessionStorage).setItem(CLE_ELEVE, JSON.stringify(e));
  } catch { /* indisponible */ }
};
const dateLimiteFr = iso => {           // la limite est minuit (heure de Paris) le lendemain du dernier jour : on affiche le dernier jour
  const d = new Date(new Date(iso).getTime() - 60000);
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
};

function RejoindreForm({ onRejoint, message }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState(message || '');
  const [attente, setAttente] = useState(false);
  const valider = async e => {
    e.preventDefault(); setErr(''); setAttente(true);
    try { const r = await rpcPublic('conf_rejoindre', { p_code: code }); ecrireEleve(r); onRejoint(r); }
    catch (x) { setErr(x.message); } finally { setAttente(false); }
  };
  return (
    <form onSubmit={valider} style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 420 }}>
      <label htmlFor="conf-code" style={{ fontWeight: 800, color: ENCRE, fontSize: 17 }}>Le code donné par ton professeur</label>
      <input id="conf-code" value={code} onChange={e => setCode(e.target.value.replace(/[^0-9 ]/g, '').slice(0, 7))} inputMode="numeric" autoComplete="off" placeholder="6 chiffres"
        style={{ fontSize: 30, fontWeight: 800, letterSpacing: '.18em', textAlign: 'center', padding: '12px', borderRadius: 12, border: '2px solid #eadfd2', width: '100%', boxSizing: 'border-box' }} />
      {err && <div role="alert" style={erreurStyle}>{err}</div>}
      <button type="submit" disabled={attente || code.replace(/\D/g, '').length !== 6} style={{ ...btn(), opacity: attente || code.replace(/\D/g, '').length !== 6 ? .5 : 1 }}>Rejoindre</button>
      <p style={{ margin: 0, fontSize: 13.5, color: GRIS, lineHeight: 1.5 }}>Pas de compte, pas de nom : tu reçois juste un numéro. Tes réponses sont anonymes et ne comptent pas pour une note.</p>
    </form>
  );
}

function QuestionEleve({ etat, onRepondre }) {
  const q = etat.question;
  const [choix, setChoix] = useState(null), [sur, setSur] = useState(null), [err, setErr] = useState(''), [envoi, setEnvoi] = useState(false);
  const cle = q.indice;
  useEffect(() => { setChoix(q.ma_reponse ? q.ma_reponse.choix : null); setSur(q.ma_reponse ? q.ma_reponse.sur : null); setErr(''); }, [cle]);   // eslint-disable-line react-hooks/exhaustive-deps
  const enregistre = q.ma_reponse && q.ma_reponse.choix === choix && q.ma_reponse.sur === sur;
  const envoyer = async () => {
    setErr(''); setEnvoi(true);
    try { await onRepondre(q.indice, choix, sur); }
    catch (x) { setErr(x.message); } finally { setEnvoi(false); }
  };
  const ouverte = q.ouverte;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ fontWeight: 800, color: ORANGE, fontSize: 14 }}>Question {q.indice + 1} sur {etat.nb_questions}</div>
      <h2 style={{ margin: 0, fontSize: 'clamp(20px, 3.4vw, 26px)', lineHeight: 1.3, color: ENCRE }}>{q.enonce}</h2>
      <div role="group" aria-label="Réponses possibles" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {q.choix.map((c, i) => {
          const choisi = choix === i, bonne = q.corrigee && q.bonne === i;
          return (
            <button key={i} type="button" aria-pressed={choisi} disabled={!ouverte} onClick={() => setChoix(i)}
              style={{ textAlign: 'left', display: 'flex', gap: 12, alignItems: 'center', padding: '12px 14px', borderRadius: 12, cursor: ouverte ? 'pointer' : 'default', fontSize: 17, fontWeight: 700, color: ENCRE,
                border: `2.5px solid ${bonne ? '#16a34a' : choisi ? ORANGE : '#eadfd2'}`, background: bonne ? '#dcfce7' : choisi ? '#fff1e6' : '#fff' }}>
              <span style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 8, background: choisi ? ORANGE : '#f1ebe3', color: choisi ? '#fff' : GRIS, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{LETTRES[i]}</span>
              <span>{c}</span>
            </button>);
        })}
      </div>
      {ouverte && choix !== null && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 800, color: ENCRE }}>Es-tu sûr·e de ta réponse ?</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {[[true, 'Plutôt sûr·e'], [false, 'Pas sûr·e du tout']].map(([v, t]) => (
              <button key={String(v)} type="button" aria-pressed={sur === v} onClick={() => setSur(v)}
                style={{ ...btn(sur === v ? ENCRE : '#fff', sur === v ? '#fff' : ENCRE), border: '2px solid #cbd5e1', flex: '1 1 150px' }}>{t}</button>))}
          </div>
          <button type="button" onClick={envoyer} disabled={sur === null || envoi || enregistre} style={{ ...btn(), opacity: sur === null || envoi || enregistre ? .5 : 1 }}>
            {enregistre ? <><Pic n="check" t={20}/> Réponse enregistrée</> : q.ma_reponse ? 'Changer ma réponse' : 'Valider'}
          </button>
          {err && <div role="alert" style={erreurStyle}>{err}</div>}
        </div>)}
      {!ouverte && (
        <div style={{ background: '#f1ebe3', borderRadius: 12, padding: '12px 14px', color: ENCRE, fontWeight: 700, lineHeight: 1.5 }}>
          {q.ma_reponse ? 'Ta réponse est enregistrée. ' : 'Les réponses sont fermées pour cette question. '}
          {!q.corrigee && 'La réponse sera donnée à la conférence : garde ta question !'}
        </div>)}
      {q.corrigee && q.explication && <div style={{ background: '#dcfce7', borderRadius: 12, padding: '12px 14px', color: '#14532d', lineHeight: 1.55 }}><b>À retenir.</b> {q.explication}</div>}
    </div>
  );
}

// À la maison : l'élève parcourt les questions à son rythme (pastilles pour revenir sur une question)
function QuestionnaireMaison({ etat, onRepondre }) {
  const n = etat.nb_questions, mes = etat.mes_reponses || {};
  const premiereLibre = () => { for (let k = 0; k < n; k++) if (!mes[k]) return k; return null; };
  const [i, setI] = useState(() => premiereLibre() ?? 0);
  const [recap, setRecap] = useState(() => premiereLibre() === null);
  const nbFaites = Object.keys(mes).length;
  const q = etat.questions[i];
  const pastilles = (
    <nav aria-label="Questions" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {etat.questions.map((_, k) => {
        const fait = !!mes[k], ici = !recap && k === i;
        return <button key={k} type="button" onClick={() => { setRecap(false); setI(k); }} aria-current={ici ? 'step' : undefined} aria-label={`Question ${k + 1}${fait ? ', répondue' : ''}`}
          style={{ width: 36, height: 36, borderRadius: 10, cursor: 'pointer', fontWeight: 800, fontSize: 15, border: `2.5px solid ${ici ? ORANGE : fait ? '#16a34a' : '#eadfd2'}`, background: fait ? '#dcfce7' : '#fff', color: ENCRE }}>{k + 1}</button>;
      })}
    </nav>);
  const entete = (
    <div style={{ background: '#fff7ed', borderRadius: 12, padding: '10px 14px', color: '#7c2d12', lineHeight: 1.5, fontSize: 14.5 }}>
      {etat.ouverte ? <>À faire avant le <b>{dateLimiteFr(etat.limite)}</b>, à ton rythme : tu peux t'arrêter et reprendre plus tard sur cet appareil. </> : <><b>La date limite est passée</b> : tes réponses sont enregistrées, tu ne peux plus les changer. </>}
      <b>Réponds seul·e, sans chercher sur internet :</b> ce qui compte, c'est ce que tu penses vraiment, et « pas sûr·e » est une réponse utile.
    </div>);
  if (recap) return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {entete}{pastilles}
      <div style={{ background: '#dcfce7', borderRadius: 14, padding: 18, color: '#14532d', lineHeight: 1.55 }}>
        <h2 style={{ margin: '0 0 6px', fontSize: 22 }}>Merci, tu as répondu aux {n} questions !</h2>
        {etat.ouverte ? <>Tu peux encore changer une réponse jusqu'au {dateLimiteFr(etat.limite)} en touchant son numéro. </> : null}
        Note les questions que tu te poses : la conférence y répondra.
      </div>
    </div>);
  const etatQ = { nb_questions: n, question: { indice: i, enonce: q.enonce, choix: q.choix, ouverte: etat.ouverte, corrigee: false, ma_reponse: mes[i] || null } };
  const suivante = () => { for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (!mes[j] && j !== i) return j; } return null; };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {entete}{pastilles}
      <QuestionEleve key={i} etat={etatQ} onRepondre={async (num, c, su) => {
        await onRepondre(num, c, su);
        const j = suivante();
        if (j === null) setRecap(true); else setI(j);
      }} />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} style={{ ...btnClair, opacity: i === 0 ? .4 : 1, padding: '8px 14px', fontSize: 15 }}>← Précédente</button>
        {i < n - 1 && <button type="button" onClick={() => setI(i + 1)} style={{ ...btnClair, padding: '8px 14px', fontSize: 15 }}>Suivante →</button>}
        <span style={{ color: GRIS, fontWeight: 700, fontSize: 14 }}>{nbFaites} sur {n} répondue{nbFaites > 1 ? 's' : ''}</span>
        {nbFaites === n && <button type="button" onClick={() => setRecap(true)} style={{ ...btn(), padding: '8px 14px', fontSize: 15 }}>J'ai fini</button>}
      </div>
    </div>
  );
}

function EleveConference() {
  const [eleve, setEleve] = useState(lireEleve);
  const [info, setInfo] = useState('');
  const fonction = useCallback(async () => (eleve ? rpcPublic('conf_courante', { p_jeton: eleve.jeton }) : null), [eleve]);
  const [etat, panne, rafraichir] = useSondage(fonction, eleve?.mode === 'maison' ? 30000 : 2500);
  useEffect(() => { if (etat?.inconnu) { ecrireEleve(null); setEleve(null); setInfo('Ta place dans la séance a expiré : retape le code.'); } }, [etat]);
  if (!eleve) return <RejoindreForm onRejoint={e => { setInfo(''); setEleve(e); }} message={info} />;
  if (!etat || etat.inconnu) return <p style={{ color: GRIS }}>Connexion…</p>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 13.5, color: GRIS, fontWeight: 700 }}>
        <span>Élève {eleve.numero} · {etat.classe || eleve.classe}</span>
        {panne && <span style={{ color: '#b45309' }}>Connexion instable, nouvelle tentative…</span>}
      </div>
      {etat.fin ? (
        <div style={{ background: '#dcfce7', borderRadius: 14, padding: 18, color: '#14532d', lineHeight: 1.55 }}>
          <h2 style={{ margin: '0 0 6px', fontSize: 22 }}>Merci, c'est terminé !</h2>
          Tes questions et tes doutes serviront aux intervenants. Rendez-vous à la conférence : tu sauras alors si tu avais raison.
          <div style={{ marginTop: 12 }}><button type="button" onClick={() => { ecrireEleve(null); setEleve(null); }} style={btnClair}>Quitter</button></div>
        </div>
      ) : etat.mode === 'maison' ? (
        <QuestionnaireMaison etat={etat} onRepondre={async (num, c, su) => { await rpcPublic('conf_repondre', { p_jeton: eleve.jeton, p_num: num, p_choix: c, p_sur: su }); await rafraichir(); }} />
      ) : !etat.question ? (
        <div style={{ background: '#fff1e6', borderRadius: 14, padding: 18, color: ENCRE, fontWeight: 800, fontSize: 18 }}>Tu es dans la séance. En attente de la première question…</div>
      ) : <QuestionEleve key={etat.question.indice} etat={etat} onRepondre={async (num, c, su) => { await rpcPublic('conf_repondre', { p_jeton: eleve.jeton, p_num: num, p_choix: c, p_sur: su }); await rafraichir(); }} />}
    </div>
  );
}

// ─────────────────────────────── BILAN (document pour les intervenants) ───────────────────────────────

function BarresReponses({ q, st }) {
  const n = st.n || 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      {q.choix.map((c, i) => {
        const part = n ? st.rep[i] / n : 0, bonne = i === q.bonne;
        return (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr) 92px', gap: 8, alignItems: 'center', fontSize: 13.5 }}>
            <b style={{ color: bonne ? '#15803d' : GRIS }}>{LETTRES[i]}</b>
            <div style={{ minWidth: 0 }}>
              <div style={{ position: 'relative', height: 16, background: '#f1ebe3', borderRadius: 5, overflow: 'hidden' }}>
                <div style={{ width: `${part * 100}%`, height: '100%', background: bonne ? '#16a34a' : '#94a3b8' }} />
                {st.rep[i] > 0 && <div title="part de « sûrs »" style={{ position: 'absolute', left: 0, bottom: 0, height: 4, width: `${(st.sur[i] / n) * 100}%`, background: ENCRE }} />}
              </div>
              <div style={{ color: GRIS, lineHeight: 1.3, marginTop: 1 }}>{c}</div>
            </div>
            <span style={{ fontWeight: 800, color: ENCRE, textAlign: 'right' }}>{st.rep[i]} · {pct(part)}</span>
          </div>);
      })}
    </div>
  );
}

const MAIL_BILAN = 'nils.aronssohn@ac-grenoble.fr';
// Barres compactes (une question dans une carte à deux colonnes) : le libellé est posé sur la barre
function BarresCompactes({ q, st }) {
  const n = st.n || 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {q.choix.map((c, i) => {
        const part = n ? st.rep[i] / n : 0, bonne = i === q.bonne;
        return (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '16px minmax(0, 1fr) 58px', gap: 5, alignItems: 'center', fontSize: 12 }}>
            <b style={{ color: bonne ? '#15803d' : GRIS }}>{LETTRES[i]}</b>
            <div style={{ position: 'relative', background: '#f4f1ec', minHeight: 20, display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', inset: 0, width: `${part * 100}%`, background: bonne ? '#bbf7d0' : '#dbe2ea' }} />
              {st.rep[i] > 0 && <div title="part de « sûrs »" style={{ position: 'absolute', left: 0, bottom: 0, height: 3, width: `${(st.sur[i] / n) * 100}%`, background: ENCRE }} />}
              <span style={{ position: 'relative', padding: '1px 6px', lineHeight: 1.25, color: ENCRE, fontWeight: bonne ? 800 : 600 }}>{c}</span>
            </div>
            <span style={{ fontWeight: 800, color: ENCRE, textAlign: 'right' }}>{st.rep[i]} · {pct(part)}</span>
          </div>);
      })}
    </div>
  );
}
function BilanDoc({ bilan, retour, enseignant, exemple }) {
  const A = analyserBilan(bilan);
  const [copie, setCopie] = useState(false);
  const copier = async () => { try { await navigator.clipboard.writeText(texteBilan(bilan, { enseignant })); setCopie(true); setTimeout(() => setCopie(false), 2500); } catch { /* presse-papiers refusé */ } };
  // Mise en page sobre : titres en petites capitales soulignés, listes séparées par des filets (ni cartes arrondies, ni liserés de couleur)
  const bloc = (titre, couleur, items, vide, rendu) => (
    <section style={{ breakInside: 'avoid' }}>
      <h3 style={{ margin: 0, color: couleur, fontSize: 12.5, letterSpacing: '.09em', textTransform: 'uppercase', borderBottom: `1.5px solid ${couleur}`, paddingBottom: 3 }}>{titre}</h3>
      {items.length ? <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>{items.map((x, k) => <li key={k} style={{ padding: '3px 0', borderTop: k ? '1px solid #e7e2da' : 'none' }}>{rendu(x, k)}</li>)}</ul> : <p style={{ margin: '5px 0 0', color: GRIS, fontSize: 13.5 }}>{vide}</p>}
    </section>);
  const numQ = a => <span style={{ color: ORANGE, fontWeight: 800 }}>Q{a.i + 1}</span>;
  const attendue = a => <span style={{ color: '#15803d', fontWeight: 700 }}>Réponse attendue : {a.q.choix[a.q.bonne]}</span>;
  const lignes = A.analyses;
  const pages = []; for (let k = 0; k < lignes.length; k += 6) pages.push(lignes.slice(k, k + 6));
  const entete = <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottom: `2px solid ${ORANGE}`, paddingBottom: 8 }}>
    <img src={`${import.meta.env.BASE_URL}energy-logo.png`} alt="Energy@School" style={{ height: 46, width: 'auto' }} />
    <div style={{ textAlign: 'right', color: GRIS, fontSize: 12.5, fontWeight: 700, lineHeight: 1.35 }}>Préparation de la conférence<br />« Enjeux socio-écologiques : énergieS et société humaine »</div>
  </div>;
  const ligneQ = { fontWeight: 800, color: ENCRE, lineHeight: 1.35, fontSize: 13.5 };
  const ligneStats = { marginTop: 1, fontSize: 12.5, color: ENCRE, lineHeight: 1.45 };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button onClick={retour} style={btnClair}>← Retour</button>
        <button onClick={() => window.print()} style={btn()}><Pic n="print" t={20}/> Imprimer ou enregistrer en PDF</button>
        <button onClick={copier} style={btnClair}><Pic n="clipboard" t={20}/> {copie ? 'Texte copié' : 'Copier le texte (pour un courriel)'}</button>
      </div>
      <div className="no-print" style={{ background: '#fff7ed', border: '2px solid #fed7aa', borderRadius: 12, padding: '10px 14px', color: '#7c2d12', lineHeight: 1.5 }}>
        <b>Et ensuite ?</b> Envoyez ce bilan (le PDF ou le texte copié) à <b>{MAIL_BILAN}</b> : il le transmettra à l'intervenant de votre journée. Conseil : dans la fenêtre d'impression, décochez « En-têtes et pieds de page ».
      </div>
      {exemple && <div className="no-print" style={{ background: '#fef3c7', color: '#78350f', borderRadius: 12, padding: '10px 14px', fontWeight: 700 }}>Exemple de bilan, calculé sur une classe fictive de 15 élèves : c'est ce que recevront les intervenants pour votre vraie classe.</div>}
      <article aria-label="Bilan de la classe" className="conf-doc" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="conf-feuille" style={{ background: '#fff', border: '1px solid #eadfd2', padding: 22, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {entete}
          <div>
            <h2 style={{ margin: '0 0 2px', fontSize: 'clamp(24px, 3.4vw, 29px)', color: ENCRE }}>Bilan de la classe : {bilan.classe}</h2>
            <div style={{ color: GRIS, fontWeight: 700 }}>{bilan.nb_eleves} élève{bilan.nb_eleves > 1 ? 's' : ''} · {dateFr(bilan.cree_le)}{enseignant ? ` · ${enseignant}` : ''}</div>
            <p style={{ margin: '4px 0 0', color: GRIS, lineHeight: 1.4, fontSize: 13 }}>{bilan.questions.length} questions passées avant la journée ({bilan.mode === 'maison' ? 'à la maison, chaque élève à son rythme' : 'en classe'}), <b>sans correction donnée aux élèves</b>. « Pense à tort » : une erreur choisie avec assurance par une part importante de la classe. « Ne sait pas » : réponses dispersées ou élèves qui disent ne pas être sûrs. Les numéros Q renvoient au détail, pages suivantes.</p>
            {bilan.mode === 'maison' && <p style={{ margin: '6px 0 0', color: '#92400e', fontWeight: 700, fontSize: 13.5, lineHeight: 1.4 }}>Questionnaire passé à la maison : les élèves ont pu chercher certaines réponses, les réponses justes peuvent donc être surestimées. Les erreurs données avec assurance restent, elles, de bons indices d'idées fausses.</p>}
            {A.petitEffectif && <p style={{ margin: '6px 0 0', color: '#92400e', fontWeight: 700, fontSize: 14 }}>Effectif faible (moins de {EFFECTIF_MIN} élèves) : un élève pèse plus de 12 % ; classement indicatif.</p>}
          </div>
          {bloc('Ce que la classe pense à tort', '#b91c1c', A.conceptions, 'Aucune conception erronée marquée.', a => (
            <>
              <div style={ligneQ}>{numQ(a)} · {a.q.enonce}</div>
              <div style={ligneStats}><b style={{ color: '#b91c1c' }}>{pct(a.fausse.part)}</b> répondent « {a.q.choix[a.fausse.indice]} » (dont {pct(a.fausse.partSure)} sûrs) · {pct(a.pJuste)} de justes<br />{attendue(a)}</div>
            </>))}
          {bloc('Ce que la classe ne sait pas', '#b45309', A.manques, 'Aucun manque marqué.', a => (
            <>
              <div style={ligneQ}>{numQ(a)} · {a.q.enonce}</div>
              <div style={ligneStats}><b style={{ color: '#b45309' }}>{pct(a.pJuste)}</b> de justes · {pct(a.pPasSur)} pas sûrs<br />{attendue(a)}</div>
            </>))}
          {bloc('Déjà acquis', '#15803d', A.acquis.length ? [A.acquis] : [], 'Aucune question n\'atteint 70 % de réponses justes.', lot => (
            <div style={{ fontSize: 13, color: ENCRE, lineHeight: 1.5 }}>{lot.map((a, k) => <span key={a.i}>{k > 0 && ' · '}{numQ(a)} {a.q.theme || ''} ({pct(a.pJuste)})</span>)}</div>))}
          {bilan.questions_classe?.length > 0 && bloc('Questions que la classe souhaite poser aux intervenants', ORANGE, bilan.questions_classe, '', (q, k) => <div style={{ fontSize: 14, color: ENCRE, fontWeight: 700 }}>{k + 1}. {q}</div>)}
          <div style={{ marginTop: 'auto', fontSize: 12, color: GRIS, borderTop: '1px solid #e7e2da', paddingTop: 6, lineHeight: 1.4 }}>À envoyer à {MAIL_BILAN}, qui le transmet à l'intervenant de la journée. Réponses individuelles anonymes, jamais conservées.</div>
        </div>
        {pages.map((lot, p) => (
          <div key={p} className="conf-feuille conf-detail" style={{ background: '#fff', border: '1px solid #eadfd2', padding: 22, display: 'flex', flexDirection: 'column', gap: 11 }}>
            {entete}
            <h3 style={{ margin: 0, color: ENCRE, fontSize: 17 }}>Détail question par question{pages.length > 1 ? ` (${p + 1}/${pages.length})` : ''}</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '14px 18px', alignContent: 'start' }}>
              {lot.map(a => {
                const cat = CATEGORIES[a.categorie];
                return (
                  <div key={a.i} style={{ borderTop: `2px solid ${cat.couleur}`, paddingTop: 5, breakInside: 'avoid' }}>
                    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: cat.couleur, marginBottom: 2 }}>Q{a.i + 1} · {cat.nom}</div>
                    <b style={{ display: 'block', color: ENCRE, lineHeight: 1.3, fontSize: 13, marginBottom: 5 }}>{a.q.enonce}</b>
                    <BarresCompactes q={a.q} st={bilan.stats[a.i]} />
                  </div>);
              })}
            </div>
            {p === pages.length - 1 && <p style={{ margin: 'auto 0 0', fontSize: 11.5, color: GRIS, lineHeight: 1.5 }}>
              Lecture : barre verte = bonne réponse ; trait sombre sous la barre = part des élèves « sûrs » parmi ceux qui ont choisi la réponse. Conception erronée : moins de la moitié de réponses justes et une même mauvaise réponse choisie par au moins 25 % de la classe, dont la moitié « sûrs ». Manque : moins de la moitié de réponses justes, ou au moins la moitié de la classe « pas sûre ». Acquis : au moins 70 % de réponses justes. Ces seuils sont des conventions ; « sûr » est une auto-évaluation.
            </p>}
          </div>))}
      </article>
    </div>
  );
}


// ─────────────────────────────── AIDE : guide, fiche élève, essai ───────────────────────────────

function GuideExpress({ ouvert, onEssai }) {
  const etapes = [
    ['Essayer d\'abord', <>Le bouton « Essayer en 2 minutes » vous met à la place d'un élève, avec une classe fictive : rien n'est enregistré, et vous voyez à la fin un exemple de bilan.</>],
    ['Choisir : en classe ou à la maison', <>En classe (recommandé) : vous affichez les questions une par une, 10 minutes environ, puis la classe discute des questions à poser. À la maison : chaque élève répond quand il veut jusqu'à une date limite, mais il peut alors chercher les réponses sur internet, et le bilan repère moins bien les idées fausses.</>],
    ['Lancer', <>Donnez le nom de la classe, puis « Lancer ». Le sondage compte {QUESTIONS.length} questions.</>],
    ['Donner le code', <>En classe, projetez cette page : le code s'affiche en grand. Les élèves ouvrent l'adresse indiquée sur leur téléphone ou un ordinateur et tapent le code, sans compte. Le bouton « Fiche pour les élèves » donne une feuille à projeter ou imprimer ; à la maison, elle rappelle aussi la date limite.</>],
    ['Piloter (en classe)', <>« Afficher la question 1 », laissez environ une minute, « Fermer les réponses », puis « Question suivante ». Les barres n'apparaissent qu'à la fermeture (pour ne pas influencer les élèves pendant le vote) et montrent la répartition, jamais les noms. <b>Ne donnez pas la bonne réponse</b> : elle reste dans le pli « Pour vous » (à ne pas projeter).</>],
    ['Terminer', <>« Terminer et créer le bilan ». Avant, discutez à l'oral de ce que la classe voudrait demander aux intervenants et notez 1 à 3 questions. Le bilan s'ouvre : imprimez-le en PDF ou copiez le texte dans un courriel pour les intervenants.</>],
  ];
  return (
    <details open={ouvert} className="no-print" style={{ ...cardStyle, padding: '0 18px', background: '#f8fafc' }}>
      <summary style={{ cursor: 'pointer', padding: '12px 0', fontWeight: 800, color: ENCRE, fontSize: 16 }}><Pic n="book" t={20}/> Guide express : préparer une classe en 10 minutes</summary>
      <ol style={{ margin: '0 0 14px', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {etapes.map(([titre, texte], i) => (
          <li key={titre} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', lineHeight: 1.55, color: GRIS, fontSize: 15 }}>
            <span aria-hidden="true" style={{ flex: 'none', width: 26, height: 26, borderRadius: '50%', background: ORANGE, color: '#fff', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
            <span><b style={{ color: ENCRE }}>{titre}.</b> {texte}{i === 0 && <> <button onClick={onEssai} style={{ ...btn(), padding: '4px 12px', fontSize: 14 }}>Essayer en 2 minutes</button></>}</span>
          </li>))}
      </ol>
    </details>
  );
}

// Feuille à projeter ou imprimer pour les élèves (le code peut être pré-rempli)
function FicheEleve({ code, retour, limite }) {
  const adresse = urlEleves().replace(/^https?:\/\//, '');
  const pas = [['1', 'Ouvre cette adresse', adresse], ['2', 'Tape le code de la séance', code || '______'],
    limite ? ['3', `Réponds avant le ${dateLimiteFr(limite)}`, 'À ton rythme : tu peux t\'arrêter et reprendre plus tard sur le même appareil. Seul·e, sans chercher sur internet.']
      : ['3', 'Choisis ta réponse', 'Une seule réponse par question. Tu peux la changer tant que la question est ouverte.'],
    ['4', 'Dis si tu es sûr·e', 'Réponds honnêtement : « pas sûr·e » est une information utile, pas une faute.']];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button onClick={retour} style={btnClair}>← Retour</button>
        <button onClick={() => window.print()} style={btn()}><Pic n="print" t={20}/> Imprimer ou enregistrer en PDF</button>
      </div>
      <article style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 16, padding: 28 }}>
        <div style={{ color: ORANGE, fontWeight: 800 }}>Energy@School · avant la conférence</div>
        <h2 style={{ margin: 0, fontSize: 'clamp(26px, 4vw, 38px)', color: ENCRE }}>{QUESTIONS.length} questions pour te préparer à la conférence</h2>
        <p style={{ margin: 0, fontSize: 18, lineHeight: 1.5, color: GRIS }}>Pas de note, pas de nom : tu reçois juste un numéro. <b>On ne te donne pas les réponses :</b> elles seront données à la conférence. Garde les questions que tu te poses !</p>
        <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {pas.map(([n, t, d]) => (
            <li key={n} style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <span aria-hidden="true" style={{ flex: 'none', width: 48, height: 48, borderRadius: '50%', background: ORANGE, color: '#fff', fontWeight: 800, fontSize: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>
              <div><div style={{ fontWeight: 800, fontSize: 22, color: ENCRE }}>{t}</div><div style={{ fontSize: n === '2' ? 44 : 20, fontWeight: n === '2' ? 800 : 700, letterSpacing: n === '2' ? '.12em' : 0, color: n === '2' || n === '1' ? ORANGE : GRIS }}>{d}</div></div>
            </li>))}
        </ol>
      </article>
    </div>
  );
}

// Essai en 2 minutes : l'enseignant est l'élève 1 d'une classe fictive, rien n'est envoyé au serveur
const ESSAI = [
  { id: 'facture', autres: { rep: [1, 1, 9, 3], sur: [0, 1, 7, 1] } },
  { id: 'eolienne', autres: { rep: [7, 1, 1, 5], sur: [5, 0, 0, 3] } },
  { id: 'co2-duree', autres: { rep: [3, 4, 2, 5], sur: [1, 1, 1, 2] } },
].map(e => ({ ...QUESTIONS.find(q => q.id === e.id), autres: e.autres }));
const statsEssai = (e, vous) => {
  const rep = [...e.autres.rep], sur = [...e.autres.sur];
  if (vous) { rep[vous.choix] += 1; if (vous.sur) sur[vous.choix] += 1; }
  return { n: rep.reduce((a, b) => a + b, 0), rep, sur };
};

function EssaiConference({ retour }) {
  const [i, setI] = useState(0), [ouverte, setOuverte] = useState(true), [vous, setVous] = useState(ESSAI.map(() => null)), [bilan, setBilan] = useState(false);
  const e = ESSAI[i], st = statsEssai(e, vous[i]), fin = i === ESSAI.length - 1;
  const bilanFictif = { classe: 'Classe fictive (exemple)', nb_eleves: 15, cree_le: new Date().toISOString(), questions: ESSAI, stats: ESSAI.map((x, k) => statsEssai(x, vous[k])),
    questions_classe: ["Exemple : pourquoi ne stocke-t-on pas plus d'électricité dans des batteries ?"] };
  if (bilan) return <BilanDoc bilan={bilanFictif} retour={retour} enseignant="" exemple />;
  const etatEleve = { nb_questions: ESSAI.length, question: { indice: i, enonce: e.enonce, choix: e.choix, ouverte, corrigee: false, ma_reponse: vous[i] } };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={retour} style={btnClair}>← Quitter l'essai</button>
        <span style={{ color: GRIS, fontWeight: 700 }}>Essai en 2 minutes : vous êtes l'élève 1 d'une classe fictive de 15 élèves. Rien n'est enregistré.</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, alignItems: 'start' }}>
        <section style={{ ...cardStyle, background: '#fff7ed', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 800, color: ORANGE }}>Au tableau (ce que voit la classe)</div>
          <div style={{ fontWeight: 800, color: GRIS }}>Code : <span style={{ color: ORANGE, letterSpacing: '.1em' }}>123 456</span> · {st.n} réponses sur 15</div>
          <h3 style={{ margin: 0, fontSize: 20, color: ENCRE }}>{e.enonce}</h3>
          {e.choix.map((c, k) => (
            <div key={k} style={{ display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr) 30px', gap: 8, alignItems: 'center' }}>
              <b style={{ color: ORANGE }}>{LETTRES[k]}</b>
              <div style={{ position: 'relative', background: '#f1ebe3', borderRadius: 6, minHeight: 30, display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', inset: 0, width: `${ouverte ? 0 : (st.rep[k] / st.n) * 100}%`, background: '#fed7aa', transition: 'width .4s' }} />
                <span style={{ position: 'relative', padding: '4px 8px', fontWeight: 700, color: ENCRE, fontSize: 14.5 }}>{c}</span>
              </div>
              <b style={{ textAlign: 'right' }}>{ouverte ? '' : st.rep[k]}</b>
            </div>))}
          {ouverte && <div style={{ color: GRIS, fontSize: 13.5 }}>Les résultats s'affichent quand vous fermez les réponses : pendant le vote, ils influenceraient les élèves.</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => setOuverte(o => !o)} style={{ ...btnClair, padding: '8px 12px', fontSize: 14.5 }}>{ouverte ? 'Fermer les réponses' : 'Rouvrir les réponses'}</button>
            {!fin ? <button onClick={() => { setI(i + 1); setOuverte(true); }} style={{ ...btn(), padding: '8px 14px', fontSize: 14.5 }}>Question suivante →</button>
              : <button onClick={() => setBilan(true)} style={{ ...btn(), padding: '8px 14px', fontSize: 14.5 }}>Terminer : voir le bilan d'exemple</button>}
          </div>
          <details><summary style={{ cursor: 'pointer', fontWeight: 700, color: GRIS }}>Pour vous : réponse (à ne pas projeter)</summary><div style={{ marginTop: 6, color: ENCRE, lineHeight: 1.5 }}><b>Bonne réponse : {LETTRES[e.bonne]}.</b> {e.explication}</div></details>
        </section>
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 800, color: ORANGE }}>Le téléphone de l'élève 1 (vous)</div>
          <QuestionEleve key={i} etat={etatEleve} onRepondre={async (_, c, su) => setVous(v => v.map((x, k) => (k === i ? { choix: c, sur: su } : x)))} />
        </section>
      </div>
    </div>
  );
}

// ─────────────────────────────── QUESTIONNAIRE POUR LES INTERVENANTS (à imprimer) ───────────────────────────────

function QuestionnaireIntervenants({ retour }) {
  const entete = <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottom: `2px solid ${ORANGE}`, paddingBottom: 8 }}>
    <img src={`${import.meta.env.BASE_URL}energy-logo.png`} alt="Energy@School" style={{ height: 46, width: 'auto' }} />
    <div style={{ textAlign: 'right', color: GRIS, fontSize: 12.5, fontWeight: 700, lineHeight: 1.35 }}>Conférence « Enjeux socio-écologiques : énergieS et société humaine »<br />Questionnaire et réponses attendues</div>
  </div>;
  const pages = [QUESTIONS.slice(0, 3), QUESTIONS.slice(3, 7), QUESTIONS.slice(7)];
  let num = 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button onClick={retour} style={btnClair}>← Retour</button>
        <button onClick={() => window.print()} style={btn()}><Pic n="print" t={20}/> Imprimer ou enregistrer en PDF</button>
      </div>
      <div className="no-print" style={{ background: '#fff7ed', border: '2px solid #fed7aa', borderRadius: 12, padding: '10px 14px', color: '#7c2d12', lineHeight: 1.5 }}>
        Ce document contient les <b>réponses</b> : il est destiné aux intervenants et aux enseignants, pas aux élèves. Conseil : dans la fenêtre d'impression, décochez « En-têtes et pieds de page ».
      </div>
      <article aria-label="Questionnaire pour les intervenants" className="conf-doc" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {pages.map((lot, p) => (
          <div key={p} className="conf-feuille" style={{ background: '#fff', border: '1px solid #eadfd2', padding: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {entete}
            {p === 0 && <div style={{ color: ENCRE, lineHeight: 1.45, fontSize: 13.5 }}>
              <h2 style={{ margin: '2px 0 4px', fontSize: 22 }}>« Préparer la conférence » : les {QUESTIONS.length} questions posées aux élèves</h2>
              <p style={{ margin: '0 0 4px' }}>Avant la journée, l'enseignant fait répondre sa classe sur le site Energy@School, en classe (questions affichées une à une) ou à la maison (chacun à son rythme, avant une date limite). Les élèves répondent sans compte et anonymement ; après chaque réponse, ils disent s'ils sont <b>sûrs</b> ou <b>pas sûrs</b>.</p>
              <p style={{ margin: '0 0 4px' }}><b>Aucune correction n'est donnée aux élèves</b> (sauf choix contraire de l'enseignant, en classe) : les réponses sont réservées à la conférence. Les questions ne reprennent ni les exemples ni les chiffres des diapositives, ni les deux questions que la conférence pose elle-même (principale source d'énergie sur Terre, puissance fournie à vélo).</p>
              <p style={{ margin: 0 }}>L'intervenant reçoit ensuite le <b>bilan de la classe</b> : ce qu'elle pense à tort (une erreur choisie avec assurance), ce qu'elle ne sait pas (réponses dispersées ou incertaines), ce qu'elle sait déjà, et 1 à 3 questions qu'elle souhaite poser. Les numéros de diapositives renvoient à la version de janvier 2026 de la conférence.</p>
            </div>}
            {lot.map(q => { num += 1; return (
              <section key={q.id} style={{ borderTop: '1.5px solid #e7e2da', paddingTop: 7, breakInside: 'avoid' }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: ORANGE }}>Q{num} · {q.theme} · diapo{q.diapo.match(/[,à]/) ? 's' : ''} {q.diapo}</div>
                <b style={{ display: 'block', color: ENCRE, fontSize: 15, lineHeight: 1.35, margin: '2px 0 4px' }}>{q.enonce}</b>
                <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {q.choix.map((c, i) => <li key={i} style={{ fontSize: 13.5, color: ENCRE, fontWeight: i === q.bonne ? 800 : 400 }}>
                    <span style={{ display: 'inline-block', width: 22, fontWeight: 800, color: i === q.bonne ? '#15803d' : GRIS }}>{LETTRES[i]}</span>{c}{i === q.bonne && <span style={{ color: '#15803d' }}> ✓ réponse attendue</span>}</li>)}
                </ol>
                <div style={{ fontSize: 12.5, color: GRIS, lineHeight: 1.45, marginTop: 4 }}><b style={{ color: ENCRE }}>Ce que la question cherche à repérer :</b> {q.cible}<br /><b style={{ color: ENCRE }}>Explication</b> (montrée aux élèves seulement si l'enseignant le décide) : {q.explication}</div>
              </section>); })}
          </div>))}
      </article>
    </div>
  );
}

// ─────────────────────────────── ENSEIGNANT ───────────────────────────────

const urlEleves = () => `${window.location.origin}${window.location.pathname}?atelier=conference`;

function ListeBilans({ bilans, ouvrir, supprimer }) {
  if (!bilans) return null;
  return (
    <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ margin: 0, color: ENCRE }}>Bilans des classes</h3>
      {!bilans.length && <p style={{ margin: 0, color: GRIS }}>Aucun bilan pour l'instant : il apparaît quand vous terminez une préparation.</p>}
      {bilans.map(b => (
        <div key={b.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '8px 0', borderTop: '1px solid #f1ebe3' }}>
          <div style={{ flex: '1 1 200px' }}><b style={{ color: ENCRE }}>{b.classe}</b><div style={{ fontSize: 13.5, color: GRIS }}>{dateFr(b.cree_le)} · {b.nb_eleves} élève{b.nb_eleves > 1 ? 's' : ''}</div></div>
          <button onClick={() => ouvrir(b)} style={{ ...btn(), padding: '8px 14px', fontSize: 14.5 }}>Ouvrir le bilan</button>
          <button onClick={() => supprimer(b)} style={{ ...btnClair, padding: '8px 12px', fontSize: 14.5 }} aria-label={`Supprimer le bilan ${b.classe}`}><Pic n="trash" t={18}/></button>
        </div>))}
    </section>
  );
}

const jourParis = (decalage = 0) => {          // date « AAAA-MM-JJ » à Paris, décalée de quelques jours
  const d = new Date(Date.now() + decalage * 86400000);
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
};

function Lancement({ onLance, onLanceMaison }) {
  const [classe, setClasse] = useState(''), [mode, setMode] = useState('classe'), [limite, setLimite] = useState(jourParis(7));
  const [err, setErr] = useState(''), [attente, setAttente] = useState(false);
  const lancer = async e => {
    e.preventDefault(); setErr(''); setAttente(true);
    try {
      if (mode === 'maison') { const r = await rpc('conf_creer_maison', { p_classe: classe, p_questions: pourServeur(QUESTIONS), p_limite: limite }); onLanceMaison(r.id); }
      else { const r = await rpc('conf_creer', { p_classe: classe, p_questions: pourServeur(QUESTIONS) }); onLance(r.id); }
    } catch (x) { setErr(x.message); } finally { setAttente(false); }
  };
  const carte = (val, titre, texte) => (
    <label style={{ flex: '1 1 240px', display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer', padding: '10px 12px', borderRadius: 12, border: `2.5px solid ${mode === val ? ORANGE : '#eadfd2'}`, background: mode === val ? '#fff7ed' : '#fff' }}>
      <input type="radio" name="conf-mode" value={val} checked={mode === val} onChange={() => setMode(val)} style={{ marginTop: 4, accentColor: ORANGE }} />
      <span><b style={{ color: ENCRE }}>{titre}</b><br /><span style={{ color: GRIS, fontSize: 14.5, lineHeight: 1.45 }}>{texte}</span></span>
    </label>);
  return (
    <form onSubmit={lancer} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h3 style={{ margin: 0, color: ENCRE }}>Lancer la préparation avec une classe</h3>
      <label style={{ fontWeight: 700, color: ENCRE }}>Nom de la classe
        <input value={classe} onChange={e => setClasse(e.target.value)} maxLength={60} placeholder="ex. 1re spé physique-chimie, lycée Argouges" required
          style={{ display: 'block', marginTop: 6, width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: '2px solid #eadfd2', fontSize: 16 }} />
      </label>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <legend style={{ fontWeight: 700, color: ENCRE, marginBottom: 6 }}>Où les élèves répondent-ils ?</legend>
        {carte('classe', 'En classe (recommandé)', 'Vous affichez les questions une par une (10 minutes environ), puis la classe note les questions à poser aux intervenants.')}
        {carte('maison', 'À la maison', 'Chaque élève répond à son rythme, sur son téléphone ou un ordinateur, jusqu\'à la date que vous choisissez.')}
      </fieldset>
      {mode === 'maison' && <>
        <label style={{ fontWeight: 700, color: ENCRE }}>Date limite (dernier jour pour répondre)
          <input type="date" value={limite} min={jourParis(0)} max={jourParis(14)} onChange={e => setLimite(e.target.value)} required
            style={{ display: 'block', marginTop: 6, padding: '8px 10px', borderRadius: 10, border: '2px solid #eadfd2', fontSize: 16 }} />
        </label>
        <div style={{ background: '#fffbeb', border: '2px solid #fcd34d', borderRadius: 12, padding: '10px 14px', color: '#78350f', lineHeight: 1.5, fontSize: 14.5 }}>
          <b>À savoir :</b> à la maison, les élèves peuvent chercher les réponses sur internet. Le bilan surestimera alors les réponses justes et repérera moins bien les idées fausses : il le signalera aux intervenants. La discussion en classe sur les questions à poser n'a pas lieu non plus : vous pourrez la mener en classe avant de créer le bilan.
        </div>
      </>}
      {err && <div role="alert" style={erreurStyle}>{err}</div>}
      <div><button type="submit" disabled={attente || !classe.trim() || (mode === 'maison' && !limite)} style={{ ...btn(), opacity: attente || !classe.trim() ? .5 : 1 }}>{mode === 'maison' ? 'Lancer : obtenir le code à donner aux élèves' : 'Lancer : afficher le code'}</button></div>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 700, color: ORANGE }}>Voir les questions et ce qu'elles cherchent à révéler (pour vous, à ne pas projeter)</summary>
        <ol style={{ margin: '10px 0 0', paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 10, lineHeight: 1.45 }}>
          {QUESTIONS.map(q => (
            <li key={q.id}><b>{q.enonce}</b><br /><span style={{ color: GRIS }}>Réponse : {q.choix[q.bonne]}. Révèle : {q.cible}</span></li>))}
        </ol>
      </details>
    </form>
  );
}

// Fin d'une préparation (en classe ou à la maison) : questions de la classe, puis bilan ; ou abandon
function BlocTerminer({ occupe, onCreer, onAbandon, maison }) {
  const [fin, setFin] = useState(false), [qc, setQc] = useState(['', '', '']);
  return (
    <section className="no-print" style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
      {!fin ? (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button onClick={() => setFin(true)} style={btn(ENCRE)}>Terminer et créer le bilan</button>
          <button disabled={occupe} onClick={() => { if (window.confirm('Abandonner sans créer de bilan ? Toutes les réponses seront effacées.')) onAbandon(); }} style={{ ...btnClair, color: '#991b1b' }}>Abandonner (sans bilan)</button>
        </div>
      ) : (
        <>
          <h3 style={{ margin: 0, color: ENCRE }}>Avant de terminer : les questions de votre classe</h3>
          <p style={{ margin: 0, color: GRIS, lineHeight: 1.5 }}>Facultatif. {maison ? 'Si possible, prenez 5 minutes en classe : ' : 'Discutez à l\'oral : '}« Qu'aimeriez-vous demander aux intervenants ? » puis notez 1 à 3 questions. Elles figureront dans le bilan. Ne saisissez aucun nom d'élève.</p>
          {qc.map((t, i) => <input key={i} value={t} maxLength={300} onChange={e => setQc(qc.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Question ${i + 1} de la classe`} style={{ padding: '10px 12px', borderRadius: 10, border: '2px solid #eadfd2', fontSize: 16 }} />)}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button disabled={occupe} onClick={() => onCreer(qc.filter(t => t.trim()))} style={btn()}>Créer le bilan</button>
            <button onClick={() => setFin(false)} style={btnClair}>Retour</button>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: GRIS }}>Le bilan contient uniquement des totaux. Les numéros des élèves et leurs réponses sont effacés immédiatement{maison ? ' ; les élèves ne pourront plus répondre' : ''}.</p>
        </>)}
    </section>
  );
}

// Suivi d'une préparation à la maison
function SuiviMaison({ id, onTermine, onFiche, retour }) {
  const fonction = useCallback(() => rpc('conf_etat', { p_id: id }), [id]);
  const [etat, panne, rafraichir] = useSondage(fonction, 15000);
  const [err, setErr] = useState(''), [occupe, setOccupe] = useState(false), [nouvelle, setNouvelle] = useState('');
  if (!etat) return <p style={{ color: GRIS }}>Chargement…</p>;
  if (etat.erreur) return <div role="alert" style={erreurStyle}>{etat.erreur}</div>;
  const agir = async f => { setErr(''); setOccupe(true); try { await f(); await rafraichir(); } catch (x) { setErr(x.message); } finally { setOccupe(false); } };
  const passee = new Date(etat.limite) <= new Date();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="no-print"><button onClick={retour} style={btnClair}>← Retour</button></div>
      <section style={{ ...cardStyle, background: '#fff1e6', display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontWeight: 800, color: GRIS }}>{etat.classe} · à la maison · les élèves vont sur {urlEleves().replace(/^https?:\/\//, '')} et tapent le code</div>
          <div style={{ fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: 'clamp(40px, 8vw, 72px)', letterSpacing: '.12em', color: ORANGE, lineHeight: 1.05 }}>{etat.code}</div>
          <div style={{ fontWeight: 800, color: passee ? '#991b1b' : ENCRE }}>{passee ? 'Date limite passée : les élèves ne peuvent plus répondre.' : `Réponses ouvertes jusqu'au ${dateLimiteFr(etat.limite)} inclus.`}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
          <button className="no-print" onClick={() => onFiche(etat.code, etat.limite)} style={{ ...btnClair, padding: '8px 12px', fontSize: 14.5 }}><Pic n="print" t={18}/> Fiche pour les élèves</button>
          <div style={{ color: ENCRE, fontWeight: 800, fontSize: 18 }}>{etat.nb_eleves} élève{etat.nb_eleves > 1 ? 's ont' : ' a'} commencé · {etat.nb_termines} {etat.nb_termines > 1 ? 'ont' : 'a'} fini{panne && <span style={{ color: '#b45309', fontSize: 14 }}> · connexion instable</span>}</div>
        </div>
      </section>
      <section className="no-print" style={{ ...cardStyle, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label style={{ fontWeight: 700, color: ENCRE }}>Changer la date limite
          <input type="date" value={nouvelle} min={jourParis(0)} onChange={e => setNouvelle(e.target.value)} style={{ display: 'block', marginTop: 6, padding: '8px 10px', borderRadius: 10, border: '2px solid #eadfd2', fontSize: 16 }} />
        </label>
        <button disabled={occupe || !nouvelle} onClick={() => agir(async () => { await rpc('conf_prolonger', { p_id: id, p_limite: nouvelle }); setNouvelle(''); })} style={{ ...btnClair, opacity: !nouvelle ? .5 : 1 }}>Enregistrer</button>
        <span style={{ color: GRIS, fontSize: 13.5, flex: '1 1 260px' }}>Sans clôture de votre part, le bilan est créé automatiquement 3 jours après la date limite.</span>
      </section>
      <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h3 style={{ margin: 0, color: ENCRE, fontSize: 17 }}>Réponses reçues par question</h3>
        {etat.questions.map((q, k) => (
          <div key={k} style={{ display: 'grid', gridTemplateColumns: '38px minmax(0, 1fr) 46px', gap: 8, alignItems: 'center', fontSize: 14 }}>
            <b style={{ color: ORANGE }}>Q{k + 1}</b>
            <span style={{ color: ENCRE, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.enonce}</span>
            <b style={{ textAlign: 'right', color: ENCRE }}>{etat.stats[k].n}</b>
          </div>))}
        <p style={{ margin: '4px 0 0', color: GRIS, fontSize: 13.5 }}>Le détail des réponses apparaîtra dans le bilan.</p>
      </section>
      {err && <div role="alert" style={erreurStyle}>{err}</div>}
      <BlocTerminer maison occupe={occupe}
        onCreer={qc => agir(async () => { const bid = await rpc('conf_cloturer', { p_id: id, p_questions_classe: qc }); onTermine(bid); })}
        onAbandon={() => agir(async () => { await rpc('conf_abandonner', { p_id: id }); onTermine(null); })} />
    </div>
  );
}

function Pilotage({ id, onTermine, onFiche }) {
  const fonction = useCallback(() => rpc('conf_etat', { p_id: id }), [id]);
  const [etat, panne, rafraichir] = useSondage(fonction, 2000);
  const [err, setErr] = useState(''), [confirmeCorr, setConfirmeCorr] = useState(false), [occupe, setOccupe] = useState(false);
  useEffect(() => { setConfirmeCorr(false); }, [etat?.courante]);
  if (!etat) return <p style={{ color: GRIS }}>Chargement…</p>;
  if (etat.erreur) return <div role="alert" style={erreurStyle}>{etat.erreur}</div>;
  const agir = async f => { setErr(''); setOccupe(true); try { await f(); await rafraichir(); } catch (x) { setErr(x.message); } finally { setOccupe(false); } };
  const n = etat.questions.length, c = etat.courante, q = c >= 0 ? etat.questions[c] : null, st = c >= 0 ? etat.stats[c] : null;
  const corrigee = c >= 0 && etat.corrigees.includes(c);
  const piloter = (courante, ouverte) => agir(() => rpc('conf_piloter', { p_id: id, p_courante: courante, p_ouverte: ouverte }));
  const terminer = qc => agir(async () => { const bid = await rpc('conf_cloturer', { p_id: id, p_questions_classe: qc }); onTermine(bid); });
  const abandonner = () => agir(async () => { await rpc('conf_abandonner', { p_id: id }); onTermine(null); });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section style={{ ...cardStyle, background: '#fff1e6', display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontWeight: 800, color: GRIS }}>Les élèves vont sur {urlEleves().replace(/^https?:\/\//, '')} et tapent le code</div>
          <div style={{ fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: 'clamp(44px, 9vw, 84px)', letterSpacing: '.12em', color: ORANGE, lineHeight: 1.05 }}>{etat.code}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}><button className="no-print" onClick={() => onFiche(etat.code)} style={{ ...btnClair, padding: '8px 12px', fontSize: 14.5 }}><Pic n="print" t={18}/> Fiche pour les élèves</button>
        <div style={{ color: ENCRE, fontWeight: 800, fontSize: 20 }}>{etat.nb_eleves} élève{etat.nb_eleves > 1 ? 's' : ''} connecté{etat.nb_eleves > 1 ? 's' : ''}{panne && <span style={{ color: '#b45309', fontSize: 14 }}> · connexion instable</span>}</div></div>
      </section>

      {!q ? (
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ margin: 0, color: GRIS, lineHeight: 1.5 }}>Attendez que vos élèves aient rejoint la séance, puis lancez la première question. Rappel de l'enjeu : il ne s'agit pas de trouver les bonnes réponses, mais de faire naître des questions pour la conférence. Ne donnez pas les réponses.</p>
          <div><button disabled={occupe} onClick={() => piloter(0, true)} style={btn()}><Pic n="play" t={20}/> Afficher la question 1 et ouvrir les réponses</button></div>
        </section>
      ) : (
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontWeight: 800, color: ORANGE }}>
            <span>Question {c + 1} sur {n}</span>
            <span>{etat.ouverte ? 'Réponses ouvertes' : 'Réponses fermées'} · {st.n} réponse{st.n > 1 ? 's' : ''} sur {etat.nb_eleves}</span>
          </div>
          <h2 style={{ margin: 0, fontSize: 'clamp(22px, 3.6vw, 32px)', lineHeight: 1.3, color: ENCRE }}>{q.enonce}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {q.choix.map((ch, i) => {
              const part = !etat.ouverte && st.n ? st.rep[i] / st.n : 0, bonne = corrigee && i === q.bonne;     // pas de barres pendant le vote : elles influenceraient les autres élèves
              return (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '34px minmax(0, 1fr) 64px', gap: 10, alignItems: 'center' }}>
                  <b style={{ fontSize: 22, color: bonne ? '#15803d' : ORANGE }}>{LETTRES[i]}</b>
                  <div style={{ position: 'relative', minHeight: 40, background: '#f1ebe3', borderRadius: 8, overflow: 'hidden', display: 'flex', alignItems: 'center' }}>
                    <div style={{ position: 'absolute', inset: 0, width: `${part * 100}%`, background: bonne ? '#bbf7d0' : '#fed7aa', transition: 'width .4s' }} />
                    <span style={{ position: 'relative', padding: '6px 10px', fontSize: 'clamp(15px, 2.2vw, 19px)', fontWeight: 700, color: ENCRE, lineHeight: 1.3 }}>{ch}</span>
                  </div>
                  <span style={{ fontWeight: 800, fontSize: 20, textAlign: 'right', color: ENCRE }}>{etat.ouverte ? '' : st.rep[i]}</span>
                </div>);
            })}
          </div>
          {etat.ouverte && <div style={{ color: GRIS, fontSize: 14.5 }}>Les résultats s'affichent quand vous fermez les réponses : voir ce que les autres ont répondu pendant le vote influencerait les élèves.</div>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button disabled={occupe || c === 0} onClick={() => piloter(c - 1, false)} style={{ ...btnClair, opacity: c === 0 ? .4 : 1 }}>← Précédente</button>
            <button disabled={occupe} onClick={() => piloter(c, !etat.ouverte)} style={btnClair}>{etat.ouverte ? <><Pic n="pause" t={18}/> Fermer les réponses</> : <><Pic n="play" t={18}/> Rouvrir les réponses</>}</button>
            {c < n - 1 && <button disabled={occupe} onClick={() => piloter(c + 1, true)} style={btn()}>Question suivante →</button>}
          </div>
          <div className="pilote-prive" style={{ borderTop: '1px solid #f1ebe3', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <details>
              <summary style={{ cursor: 'pointer', fontWeight: 700, color: GRIS }}>Pour vous : réponse et explication (ne pas projeter)</summary>
              <div style={{ marginTop: 8, lineHeight: 1.5, color: ENCRE }}><b>Bonne réponse : {LETTRES[q.bonne]}.</b> {q.explication}</div>
            </details>
            {corrigee ? (
              <div style={{ color: '#166534', fontWeight: 700 }}>La correction est affichée sur les téléphones des élèves.{' '}
                <button disabled={occupe} onClick={() => agir(() => rpc('conf_corriger', { p_id: id, p_num: c, p_afficher: false }))} style={{ ...btnClair, padding: '4px 10px', fontSize: 14 }}>La masquer</button></div>
            ) : confirmeCorr ? (
              <div style={{ background: '#fffbeb', border: '2px solid #fcd34d', borderRadius: 12, padding: 12, lineHeight: 1.5, color: '#78350f' }}>
                <b>Attention : l'enjeu est de ne pas divulgâcher la conférence.</b> Les intervenants comptent sur l'effet de surprise de certaines réponses, et cette séance sert à faire émerger des questions, pas à les résoudre. Afficher la correction aux élèves reste possible si vous le jugez utile pour votre classe.
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <button disabled={occupe} onClick={() => agir(() => rpc('conf_corriger', { p_id: id, p_num: c, p_afficher: true }))} style={{ ...btn('#b45309'), padding: '8px 14px', fontSize: 15 }}>Afficher quand même la correction</button>
                  <button onClick={() => setConfirmeCorr(false)} style={{ ...btnClair, padding: '8px 14px', fontSize: 15 }}>Renoncer</button>
                </div>
              </div>
            ) : <div><button onClick={() => setConfirmeCorr(true)} style={{ ...btnClair, padding: '6px 12px', fontSize: 14 }}>Afficher la correction aux élèves…</button></div>}
          </div>
        </section>)}

      {err && <div role="alert" style={erreurStyle}>{err}</div>}

      <BlocTerminer occupe={occupe} onCreer={terminer} onAbandon={abandonner} />
    </div>
  );
}

function ListeMaison({ liste, suivre }) {
  if (!liste?.length) return null;
  return (
    <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ margin: 0, color: ENCRE }}>Préparations à la maison en cours</h3>
      {liste.map(m => (
        <div key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '8px 0', borderTop: '1px solid #f1ebe3' }}>
          <div style={{ flex: '1 1 220px' }}><b style={{ color: ENCRE }}>{m.classe}</b> · code <b style={{ color: ORANGE, letterSpacing: '.08em' }}>{m.code}</b>
            <div style={{ fontSize: 13.5, color: GRIS }}>{new Date(m.limite) <= new Date() ? 'Date limite passée' : `Jusqu'au ${dateLimiteFr(m.limite)}`} · {m.nb_eleves} commencé{m.nb_eleves > 1 ? 's' : ''}, {m.nb_termines} fini{m.nb_termines > 1 ? 's' : ''}</div></div>
          <button onClick={() => suivre(m.id)} style={{ ...btn(), padding: '8px 14px', fontSize: 14.5 }}>Suivre</button>
        </div>))}
    </section>
  );
}

const CHAMPS_BILAN = 'id,classe,cree_le,nb_eleves,questions,stats,questions_classe';
// La colonne « mode » n'existe qu'une fois le script SQL 65 appliqué : sans elle, on relit les bilans sans ce champ.
const lireBilans = filtre => rest(`conf_bilans?select=${CHAMPS_BILAN},mode${filtre}`).catch(() => rest(`conf_bilans?select=${CHAMPS_BILAN}${filtre}`));

function EnseignantConference({ session }) {
  const [id, setId] = useState(undefined);
  const [maison, setMaison] = useState(null), [suivi, setSuivi] = useState(null);
  const [bilans, setBilans] = useState(null);
  const [vue, setVue] = useState(null);
  const [aide, setAide] = useState(null);       // { page: 'essai' } | { page: 'fiche', code, limite } | { page: 'intervenants' }
  const [err, setErr] = useState('');
  const charger = useCallback(async () => {
    try { setId(await rpc('conf_en_cours')); } catch (e) { setErr(e.message); setId(null); }
    try { setMaison(await rpc('conf_maison_liste')); } catch { setMaison([]); }
    try { setBilans(await lireBilans('&order=cree_le.desc')); } catch { setBilans([]); }
  }, []);
  useEffect(() => { charger(); }, [charger]);
  const supprimer = async b => {
    if (!window.confirm(`Supprimer définitivement le bilan « ${b.classe} » ?`)) return;
    try { await rest(`conf_bilans?id=eq.${b.id}`, { method: 'DELETE' }); setBilans(l => l.filter(x => x.id !== b.id)); } catch (e) { setErr(e.message); }
  };
  const apresBilan = bid => charger().then(() => { if (bid) lireBilans(`&id=eq.${bid}`).then(r => r[0] && setVue(r[0])); });
  if (aide?.page === 'essai') return <EssaiConference retour={() => setAide(null)} />;
  if (aide?.page === 'fiche') return <FicheEleve code={aide.code} limite={aide.limite} retour={() => setAide(null)} />;
  if (aide?.page === 'intervenants') return <QuestionnaireIntervenants retour={() => setAide(null)} />;
  if (vue) return <BilanDoc bilan={vue} retour={() => setVue(null)} enseignant={session.profil?.nom} />;
  if (suivi) return <SuiviMaison id={suivi} retour={() => { setSuivi(null); charger(); }} onFiche={(code, limite) => setAide({ page: 'fiche', code, limite })} onTermine={bid => { setSuivi(null); apresBilan(bid); }} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section className="no-print" style={{ ...cardStyle, background: '#fff7ed', lineHeight: 1.55, color: ENCRE }}>
        <h3 style={{ margin: '0 0 6px' }}>L'enjeu : faire émerger des questions, pas les résoudre</h3>
        La conférence introductrice est dense. Ce sondage de {QUESTIONS.length} questions, à passer avant la journée, fait émerger les conceptions erronées et les vrais manques de la classe, pour que les élèves arrivent avec leurs questions et que les intervenants sachent à quoi s'en tenir.
        <b> Ne dévoilez pas la conférence et ne donnez pas les réponses :</b> aucune correction n'est affichée aux élèves, sauf si vous le décidez vous-même question par question (en classe).
      </section>
      {session.profil?.energy === false && (
        <section className="no-print" role="status" style={{ ...cardStyle, background: '#fff7ed', border: '2px solid #fdba74', lineHeight: 1.55, color: ENCRE }}>
          <b>Votre accès Energy@School n'est pas encore ouvert.</b> Vous pouvez essayer le sondage en 2 minutes et imprimer les documents ; pour le lancer avec vos élèves, demandez l'accès à Nils Aronssohn.{' '}
          <a href={mailAcces()} style={{ color: '#c2410c', fontWeight: 800 }}>Demander l'accès par mail</a>
        </section>)}
      <GuideExpress ouvert={bilans !== null && !bilans.length && !id && !maison?.length} onEssai={() => setAide({ page: 'essai' })} />
      {!id && <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button onClick={() => setAide({ page: 'essai' })} style={btn(ENCRE)}><Pic n="play" t={20}/> Essayer en 2 minutes (sans rien enregistrer)</button>
        <button onClick={() => setAide({ page: 'fiche', code: '' })} style={btnClair}><Pic n="print" t={20}/> Fiche pour les élèves</button>
        <button onClick={() => setAide({ page: 'intervenants' })} style={btnClair}><Pic n="print" t={20}/> Questionnaire pour les intervenants</button>
      </div>}
      {err && <div role="alert" style={erreurStyle}>{err}</div>}
      {id === undefined ? <p style={{ color: GRIS }}>Chargement…</p>
        : id ? <Pilotage id={id} onFiche={code => setAide({ page: 'fiche', code })} onTermine={bid => { setId(null); apresBilan(bid); }} />
        : <Lancement onLance={setId} onLanceMaison={mid => { charger(); setSuivi(mid); }} />}
      {!id && <ListeMaison liste={maison} suivre={setSuivi} />}
      {!id && <ListeBilans bilans={bilans} ouvrir={setVue} supprimer={supprimer} />}
      {!id && bilans?.length > 0 && (
        <section className="no-print" style={{ ...cardStyle, background: '#eff6ff', border: '1px solid #bfdbfe', lineHeight: 1.55, color: ENCRE }}>
          <b>Le même principe, sur vos chapitres, toute l'année.</b> Sur la Paillasse virtuelle, avec le même compte, les « Questions en direct » fonctionnent comme ce sondage : 5 questions prêtes par chapitre, un code, les élèves répondent sur leur téléphone.{' '}
          <a href="https://paillasse-virtuelle.fr/?sim=40" target="_blank" rel="noopener noreferrer" style={{ color: '#0b4f94', fontWeight: 800 }}>Essayer les Questions en direct ↗</a>
        </section>)}
    </div>
  );
}

// ─────────────────────────────── PAGE ───────────────────────────────

export function PageConference() {
  const session = useSession();
  const prof = estProf(session);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {prof ? <EnseignantConference session={session} /> : (
        <>
          <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ margin: 0, color: GRIS, lineHeight: 1.55, fontSize: 16 }}>Avant la journée Energy@School, ton professeur te propose {QUESTIONS.length} petites questions sur l'énergie. <b>Il n'y a pas de note, et on ne te donnera pas les réponses :</b> elles seront données à la conférence. Réponds avec ce que tu penses, et dis honnêtement quand tu n'es pas sûr·e.</p>
            <EleveConference />
          </section>
          <section className="no-print" style={{ ...cardStyle, background: '#f8fafc', color: GRIS, lineHeight: 1.5, fontSize: 14.5 }}>
            <b style={{ color: ENCRE }}>Vous êtes enseignant·e ?</b> Connectez-vous avec le bouton « Se connecter » en haut à droite : vous pourrez essayer le sondage en 2 minutes, le lancer avec votre classe et obtenir un bilan à transmettre aux intervenants.{' '}
            <a href={mailAcces()} style={{ color: '#c2410c', fontWeight: 800 }}>Pas encore de compte, ou identifiants perdus ? Écrire à Nils</a>.
          </section>
        </>)}
    </div>
  );
}

