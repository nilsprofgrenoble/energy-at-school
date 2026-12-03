import { useState, useEffect, useRef, useCallback } from 'react';
import { useSession, estProf, rpc, rpcPublic, rest } from '../serveur';
import { Pic } from '../Pictos';
import { cardStyle } from '../commun';
import { QUESTIONS, RESERVE, pourServeur } from './questions';
import { analyserBilan, CATEGORIES, pct, dateFr, texteBilan, EFFECTIF_MIN } from './analyse';

// ════════════════════════════════════════════════════════════════════════════
//  PRÉPARER LA CONFÉRENCE : sondage de 10 questions, sans correction, avant la journée Energy@School.
//  Élèves : code à 6 chiffres, sans compte. Enseignant : compte Energy@School. Serveur : supabase/57-conference-sondage.sql (simulations-chimie).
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
const lireEleve = () => { try { return JSON.parse(sessionStorage.getItem(CLE_ELEVE) || 'null'); } catch { return null; } };
const ecrireEleve = e => { try { e ? sessionStorage.setItem(CLE_ELEVE, JSON.stringify(e)) : sessionStorage.removeItem(CLE_ELEVE); } catch { /* indisponible */ } };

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
      <label htmlFor="conf-code" style={{ fontWeight: 800, color: ENCRE, fontSize: 17 }}>Le code affiché au tableau</label>
      <input id="conf-code" value={code} onChange={e => setCode(e.target.value.replace(/[^0-9 ]/g, '').slice(0, 7))} inputMode="numeric" autoComplete="off" placeholder="6 chiffres"
        style={{ fontSize: 30, fontWeight: 800, letterSpacing: '.18em', textAlign: 'center', padding: '12px', borderRadius: 12, border: '2px solid #eadfd2', width: '100%', boxSizing: 'border-box' }} />
      {err && <div role="alert" style={erreurStyle}>{err}</div>}
      <button type="submit" disabled={attente || code.replace(/\D/g, '').length !== 6} style={{ ...btn(), opacity: attente || code.replace(/\D/g, '').length !== 6 ? .5 : 1 }}>Rejoindre</button>
      <p style={{ margin: 0, fontSize: 13.5, color: GRIS, lineHeight: 1.5 }}>Pas de compte, pas de nom : tu reçois juste un numéro. Tes réponses sont anonymes et ne comptent pas pour une note.</p>
    </form>
  );
}

function QuestionEleve({ eleve, etat, rafraichir }) {
  const q = etat.question;
  const [choix, setChoix] = useState(null), [sur, setSur] = useState(null), [err, setErr] = useState(''), [envoi, setEnvoi] = useState(false);
  const cle = q.indice;
  useEffect(() => { setChoix(q.ma_reponse ? q.ma_reponse.choix : null); setSur(q.ma_reponse ? q.ma_reponse.sur : null); setErr(''); }, [cle]);   // eslint-disable-line react-hooks/exhaustive-deps
  const enregistre = q.ma_reponse && q.ma_reponse.choix === choix && q.ma_reponse.sur === sur;
  const envoyer = async () => {
    setErr(''); setEnvoi(true);
    try { await rpcPublic('conf_repondre', { p_jeton: eleve.jeton, p_num: q.indice, p_choix: choix, p_sur: sur }); await rafraichir(); }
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

function EleveConference() {
  const [eleve, setEleve] = useState(lireEleve);
  const [info, setInfo] = useState('');
  const fonction = useCallback(async () => (eleve ? rpcPublic('conf_courante', { p_jeton: eleve.jeton }) : null), [eleve]);
  const [etat, panne, rafraichir] = useSondage(fonction, 2500);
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
      ) : !etat.question ? (
        <div style={{ background: '#fff1e6', borderRadius: 14, padding: 18, color: ENCRE, fontWeight: 800, fontSize: 18 }}>Tu es dans la séance. En attente de la première question…</div>
      ) : <QuestionEleve key={etat.question.indice} eleve={eleve} etat={etat} rafraichir={rafraichir} />}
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

function BilanDoc({ bilan, retour, enseignant }) {
  const A = analyserBilan(bilan);
  const [copie, setCopie] = useState(false);
  const copier = async () => { try { await navigator.clipboard.writeText(texteBilan(bilan, { enseignant })); setCopie(true); setTimeout(() => setCopie(false), 2500); } catch { /* presse-papiers refusé */ } };
  const bloc = (titre, couleur, fond, items, vide, rendu) => (
    <section style={{ background: fond, borderRadius: 14, padding: '14px 16px', breakInside: 'avoid' }}>
      <h3 style={{ margin: '0 0 8px', color: couleur, fontSize: 18 }}>{titre}</h3>
      {items.length ? <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.45 }}>{items.map(rendu)}</ul> : <p style={{ margin: 0, color: GRIS }}>{vide}</p>}
    </section>);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button onClick={retour} style={btnClair}>← Retour</button>
        <button onClick={() => window.print()} style={btn()}><Pic n="print" t={20}/> Imprimer ou enregistrer en PDF</button>
        <button onClick={copier} style={btnClair}><Pic n="clipboard" t={20}/> {copie ? 'Texte copié' : 'Copier le texte (pour un courriel)'}</button>
      </div>
      <article aria-label="Bilan de la classe" style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ color: ORANGE, fontWeight: 800, fontSize: 13.5 }}>Energy@School · préparation de la conférence « L'énergie : c'est quoi ? »</div>
          <h2 style={{ margin: '4px 0', fontSize: 'clamp(22px, 3vw, 30px)', color: ENCRE }}>Bilan de la classe : {bilan.classe}</h2>
          <div style={{ color: GRIS, fontWeight: 700 }}>{bilan.nb_eleves} élève{bilan.nb_eleves > 1 ? 's' : ''} · {dateFr(bilan.cree_le)}{enseignant ? ` · ${enseignant}` : ''}</div>
          <p style={{ margin: '8px 0 0', color: GRIS, lineHeight: 1.5 }}>Sondage de {bilan.questions.length} questions passé avant la journée, sans correction donnée aux élèves. Après chaque réponse, l'élève a indiqué s'il était sûr de lui : une mauvaise réponse donnée avec assurance signale une conception erronée, des réponses dispersées avec des doutes signalent un manque de connaissances.</p>
          {A.petitEffectif && <p style={{ margin: '8px 0 0', color: '#92400e', fontWeight: 700 }}>Effectif faible (moins de {EFFECTIF_MIN} élèves) : un élève pèse plus de 12 % ; classement indicatif.</p>}
        </div>
        {bloc('Ce que la classe pense à tort', '#b91c1c', '#fef2f2', A.conceptions, 'Aucune conception erronée marquée.', a => (
          <li key={a.i}><b>{a.q.enonce}</b><br />{pct(a.fausse.part)} de la classe répond « {a.q.choix[a.fausse.indice]} » (dont {pct(a.fausse.partSure)} sûrs) ; {pct(a.pJuste)} de réponses justes.</li>))}
        {bloc('Ce que la classe ne sait pas', '#b45309', '#fffbeb', A.manques, 'Aucun manque marqué.', a => (
          <li key={a.i}><b>{a.q.enonce}</b><br />{pct(a.pJuste)} de réponses justes ; {pct(a.pPasSur)} d'élèves pas sûrs.</li>))}
        {bloc('Déjà acquis', '#15803d', '#f0fdf4', A.acquis, 'Aucune question n\'atteint 70 % de réponses justes.', a => <li key={a.i}>{a.q.theme || `Question ${a.i + 1}`} : {a.q.enonce} ({pct(a.pJuste)})</li>)}
        {bilan.questions_classe?.length > 0 && bloc('Questions que la classe souhaite poser', ORANGE, '#fff7ed', bilan.questions_classe, '', (t, i) => <li key={i}>{t}</li>)}
        <section className="conf-detail">
          <h3 style={{ margin: '0 0 8px', color: ENCRE, fontSize: 18 }}>Détail question par question</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {A.analyses.map(a => {
              const cat = CATEGORIES[a.categorie];
              return (
                <div key={a.i} style={{ border: '1px solid #eadfd2', borderRadius: 12, padding: '10px 12px', breakInside: 'avoid' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start', marginBottom: 6 }}>
                    <b style={{ color: ENCRE, lineHeight: 1.35 }}>{a.i + 1}. {a.q.enonce}</b>
                    <span style={{ flexShrink: 0, background: cat.fond, color: cat.couleur, borderRadius: 999, padding: '2px 10px', fontWeight: 800, fontSize: 12.5 }}>{cat.nom}</span>
                  </div>
                  <BarresReponses q={a.q} st={bilan.stats[a.i]} />
                </div>);
            })}
          </div>
          <p style={{ margin: '10px 0 0', fontSize: 12.5, color: GRIS, lineHeight: 1.5 }}>
            Lecture : barre verte = bonne réponse ; trait sombre sous la barre = part des élèves « sûrs » parmi ceux qui ont choisi la réponse. Conception erronée : moins de la moitié de réponses justes et une même mauvaise réponse choisie par au moins 25 % de la classe, dont la moitié « sûrs ». Manque : moins de la moitié de réponses justes, ou au moins la moitié de la classe « pas sûre ». Acquis : au moins 70 % de réponses justes. Ces seuils sont des conventions ; « sûr » est une auto-évaluation. Réponses individuelles anonymes, jamais conservées.
          </p>
        </section>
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

function Lancement({ onLance }) {
  const [classe, setClasse] = useState(''), [reserve, setReserve] = useState(false), [err, setErr] = useState(''), [attente, setAttente] = useState(false);
  const lancer = async e => {
    e.preventDefault(); setErr(''); setAttente(true);
    try { const r = await rpc('conf_creer', { p_classe: classe, p_questions: pourServeur(reserve ? [...QUESTIONS, ...RESERVE] : QUESTIONS) }); onLance(r.id); }
    catch (x) { setErr(x.message); } finally { setAttente(false); }
  };
  return (
    <form onSubmit={lancer} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h3 style={{ margin: 0, color: ENCRE }}>Lancer la préparation avec votre classe (10 minutes)</h3>
      <label style={{ fontWeight: 700, color: ENCRE }}>Nom de la classe
        <input value={classe} onChange={e => setClasse(e.target.value)} maxLength={60} placeholder="ex. 1re spé physique-chimie, lycée Argouges" required
          style={{ display: 'block', marginTop: 6, width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: '2px solid #eadfd2', fontSize: 16 }} />
      </label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', color: GRIS, lineHeight: 1.45 }}>
        <input type="checkbox" checked={reserve} onChange={e => setReserve(e.target.checked)} style={{ marginTop: 4 }} />
        <span>Ajouter 2 questions supplémentaires (histoire du véhicule électrique, puissance humaine). À utiliser seulement si l'intervenant de la journée est d'accord : elles recoupent des effets de surprise de la conférence.</span>
      </label>
      {err && <div role="alert" style={erreurStyle}>{err}</div>}
      <div><button type="submit" disabled={attente || !classe.trim()} style={{ ...btn(), opacity: attente || !classe.trim() ? .5 : 1 }}>Lancer : afficher le code</button></div>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 700, color: ORANGE }}>Voir les questions et ce qu'elles cherchent à révéler (pour vous, à ne pas projeter)</summary>
        <ol style={{ margin: '10px 0 0', paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 10, lineHeight: 1.45 }}>
          {[...QUESTIONS, ...(reserve ? RESERVE : [])].map(q => (
            <li key={q.id}><b>{q.enonce}</b><br /><span style={{ color: GRIS }}>Réponse : {q.choix[q.bonne]}. Révèle : {q.cible}</span></li>))}
        </ol>
      </details>
    </form>
  );
}

function Pilotage({ id, onTermine }) {
  const fonction = useCallback(() => rpc('conf_etat', { p_id: id }), [id]);
  const [etat, panne, rafraichir] = useSondage(fonction, 2000);
  const [err, setErr] = useState(''), [confirmeCorr, setConfirmeCorr] = useState(false), [fin, setFin] = useState(false), [qc, setQc] = useState(['', '', '']), [occupe, setOccupe] = useState(false);
  useEffect(() => { setConfirmeCorr(false); }, [etat?.courante]);
  if (!etat) return <p style={{ color: GRIS }}>Chargement…</p>;
  if (etat.erreur) return <div role="alert" style={erreurStyle}>{etat.erreur}</div>;
  const agir = async f => { setErr(''); setOccupe(true); try { await f(); await rafraichir(); } catch (x) { setErr(x.message); } finally { setOccupe(false); } };
  const n = etat.questions.length, c = etat.courante, q = c >= 0 ? etat.questions[c] : null, st = c >= 0 ? etat.stats[c] : null;
  const corrigee = c >= 0 && etat.corrigees.includes(c);
  const piloter = (courante, ouverte) => agir(() => rpc('conf_piloter', { p_id: id, p_courante: courante, p_ouverte: ouverte }));
  const terminer = () => agir(async () => { const bid = await rpc('conf_cloturer', { p_id: id, p_questions_classe: qc.filter(t => t.trim()) }); onTermine(bid); });
  const abandonner = () => agir(async () => { await rpc('conf_abandonner', { p_id: id }); onTermine(null); });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section style={{ ...cardStyle, background: '#fff1e6', display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontWeight: 800, color: GRIS }}>Les élèves vont sur {urlEleves().replace(/^https?:\/\//, '')} et tapent le code</div>
          <div style={{ fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: 'clamp(44px, 9vw, 84px)', letterSpacing: '.12em', color: ORANGE, lineHeight: 1.05 }}>{etat.code}</div>
        </div>
        <div style={{ color: ENCRE, fontWeight: 800, fontSize: 20 }}>{etat.nb_eleves} élève{etat.nb_eleves > 1 ? 's' : ''} connecté{etat.nb_eleves > 1 ? 's' : ''}{panne && <span style={{ color: '#b45309', fontSize: 14 }}> · connexion instable</span>}</div>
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
              const part = st.n ? st.rep[i] / st.n : 0, bonne = corrigee && i === q.bonne;
              return (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '34px minmax(0, 1fr) 64px', gap: 10, alignItems: 'center' }}>
                  <b style={{ fontSize: 22, color: bonne ? '#15803d' : ORANGE }}>{LETTRES[i]}</b>
                  <div style={{ position: 'relative', minHeight: 40, background: '#f1ebe3', borderRadius: 8, overflow: 'hidden', display: 'flex', alignItems: 'center' }}>
                    <div style={{ position: 'absolute', inset: 0, width: `${part * 100}%`, background: bonne ? '#bbf7d0' : '#fed7aa', transition: 'width .4s' }} />
                    <span style={{ position: 'relative', padding: '6px 10px', fontSize: 'clamp(15px, 2.2vw, 19px)', fontWeight: 700, color: ENCRE, lineHeight: 1.3 }}>{ch}</span>
                  </div>
                  <span style={{ fontWeight: 800, fontSize: 20, textAlign: 'right', color: ENCRE }}>{st.rep[i]}</span>
                </div>);
            })}
          </div>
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

      <section className="no-print" style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {!fin ? (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button onClick={() => setFin(true)} style={btn(ENCRE)}>Terminer et créer le bilan</button>
            <button disabled={occupe} onClick={() => { if (window.confirm('Abandonner sans créer de bilan ? Toutes les réponses seront effacées.')) abandonner(); }} style={{ ...btnClair, color: '#991b1b' }}>Abandonner (sans bilan)</button>
          </div>
        ) : (
          <>
            <h3 style={{ margin: 0, color: ENCRE }}>Avant de terminer : les questions de votre classe</h3>
            <p style={{ margin: 0, color: GRIS, lineHeight: 1.5 }}>Facultatif. Discutez à l'oral : « Qu'aimeriez-vous demander aux intervenants ? » puis notez 1 à 3 questions. Elles figureront dans le bilan. Ne saisissez aucun nom d'élève.</p>
            {qc.map((t, i) => <input key={i} value={t} maxLength={300} onChange={e => setQc(qc.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Question ${i + 1} de la classe`} style={{ padding: '10px 12px', borderRadius: 10, border: '2px solid #eadfd2', fontSize: 16 }} />)}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button disabled={occupe} onClick={terminer} style={btn()}>Créer le bilan</button>
              <button onClick={() => setFin(false)} style={btnClair}>Retour</button>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: GRIS }}>Le bilan contient uniquement des totaux. Les élèves connectés et leurs réponses sont effacés immédiatement.</p>
          </>)}
      </section>
    </div>
  );
}

function EnseignantConference({ session }) {
  const [id, setId] = useState(undefined);
  const [bilans, setBilans] = useState(null);
  const [vue, setVue] = useState(null);
  const [err, setErr] = useState('');
  const charger = useCallback(async () => {
    try { setId(await rpc('conf_en_cours')); } catch (e) { setErr(e.message); setId(null); }
    try { setBilans(await rest('conf_bilans?select=id,classe,cree_le,nb_eleves,questions,stats,questions_classe&order=cree_le.desc')); } catch { setBilans([]); }
  }, []);
  useEffect(() => { charger(); }, [charger]);
  const supprimer = async b => {
    if (!window.confirm(`Supprimer définitivement le bilan « ${b.classe} » ?`)) return;
    try { await rest(`conf_bilans?id=eq.${b.id}`, { method: 'DELETE' }); setBilans(l => l.filter(x => x.id !== b.id)); } catch (e) { setErr(e.message); }
  };
  if (vue) return <BilanDoc bilan={vue} retour={() => setVue(null)} enseignant={session.profil?.nom} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section className="no-print" style={{ ...cardStyle, background: '#fff7ed', lineHeight: 1.55, color: ENCRE }}>
        <h3 style={{ margin: '0 0 6px' }}>L'enjeu : faire émerger des questions, pas les résoudre</h3>
        La conférence introductrice est dense. Ce sondage de 10 minutes, à passer avant la journée, fait émerger les conceptions erronées et les vrais manques de la classe, pour que les élèves arrivent avec leurs questions et que les intervenants sachent à quoi s'en tenir.
        <b> Ne dévoilez pas la conférence et ne donnez pas les réponses :</b> aucune correction n'est affichée aux élèves, sauf si vous le décidez vous-même question par question.
      </section>
      {err && <div role="alert" style={erreurStyle}>{err}</div>}
      {id === undefined ? <p style={{ color: GRIS }}>Chargement…</p>
        : id ? <Pilotage id={id} onTermine={bid => { setId(null); charger().then(() => { if (bid) rest(`conf_bilans?id=eq.${bid}&select=id,classe,cree_le,nb_eleves,questions,stats,questions_classe`).then(r => r[0] && setVue(r[0])); }); }} />
        : <Lancement onLance={setId} />}
      {!id && <ListeBilans bilans={bilans} ouvrir={setVue} supprimer={supprimer} />}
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
            <p style={{ margin: 0, color: GRIS, lineHeight: 1.55, fontSize: 16 }}>Avant la journée Energy@School, ton professeur te propose 10 petites questions sur l'énergie. <b>Il n'y a pas de note, et on ne te donnera pas les réponses :</b> elles seront données à la conférence. Réponds avec ce que tu penses, et dis honnêtement quand tu n'es pas sûr·e.</p>
            <EleveConference />
          </section>
          <section className="no-print" style={{ ...cardStyle, background: '#f8fafc', color: GRIS, lineHeight: 1.5, fontSize: 14.5 }}>
            <b style={{ color: ENCRE }}>Vous êtes enseignant·e ?</b> Connectez-vous avec le bouton « Se connecter » en haut à droite : vous pourrez lancer le sondage avec votre classe et obtenir un bilan à transmettre aux intervenants. Votre compte doit avoir accès à Energy@School.
          </section>
        </>)}
    </div>
  );
}

