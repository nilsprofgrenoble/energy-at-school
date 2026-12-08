import { useState, useEffect, useRef } from 'react';
import { lireClassementClasse, rest, useSession, estEleve, estProf } from './serveur';
import { LAMES, libelleScore, medaille, estMoi, lignesDe, jourLundi } from './classement';
import { pseudo } from './pseudos';
import { Emo } from './Pictos';

// ═════════════════════════════════════════════════════════════════
//  CLASSEMENT DE CLASSE : trois classements sur des lames qu'on fait glisser (points · défis relevés · cette semaine).
//  Visible seulement par les élèves de la classe et leurs professeurs ; ne montre que les élèves qui ont choisi d'apparaître
//  (et que le professeur n'a pas retirés) : pseudo tiré d'une liste fixe et score. Aucun nom, aucun identifiant, aucun établissement.
//  Scores calculés par le serveur (supabase/01-classement-de-classe.sql de ce dépôt). Classement SÉPARÉ de celui de la Paillasse.
// ═════════════════════════════════════════════════════════════════
const css = `
  .cl { text-align: left; color: #0f172a; }
  .cl-onglets { display: flex; gap: 8px; overflow-x: auto; padding: 4px 2px 6px; scrollbar-width: none; }
  .cl-onglets::-webkit-scrollbar { display: none; }
  .cl-onglet { flex: none; display: inline-flex; align-items: center; gap: 6px; border: 2px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 999px; padding: 8px 15px; font: 800 14.5px inherit; font-family: inherit; cursor: pointer; }
  .cl-onglet:hover { border-color: var(--c); }
  .cl-onglet[aria-selected="true"] { background: var(--c); border-color: var(--c); color: #fff; }
  .cl-onglet:focus-visible, .cl-fleche:focus-visible, .cl-lien:focus-visible { outline: 3px solid #9a3412; outline-offset: 2px; }
  .cl-piste { display: flex; align-items: flex-start; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: none; margin-top: 8px; border-radius: 22px; }
  .cl-piste::-webkit-scrollbar { display: none; }
  .cl-lame { flex: 0 0 100%; box-sizing: border-box; scroll-snap-align: start; scroll-snap-stop: always; border-radius: 22px; border: 1px solid #eadfd2; background: #fff; overflow: hidden; }
  .cl-tete { padding: 16px 18px; background: var(--f); border-bottom: 1px solid #eadfd2; }
  .cl-tete h3 { margin: 0; font: 800 21px Outfit, Inter, sans-serif; color: var(--c); display: flex; align-items: center; gap: 8px; }
  .cl-tete p { margin: 5px 0 0; font-size: 14px; color: #334155; line-height: 1.45; }
  .cl-liste { list-style: none; margin: 0; padding: 0; }
  .cl-cols, .cl-ligne { display: grid; grid-template-columns: 48px minmax(0, 1fr) minmax(70px, auto); gap: 10px; align-items: center; padding: 10px 18px; }
  .cl-cols { font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: #64748b; border-bottom: 1px solid #eadfd2; padding-top: 8px; padding-bottom: 8px; }
  .cl-ligne { border-bottom: 1px solid #f5ede3; font-size: 15px; }
  .cl-ligne:last-child { border-bottom: none; }
  .cl-ligne.cl-moi { background: #fff7ed; box-shadow: inset 4px 0 0 #c2410c; }
  .cl-rang { font: 800 18px Outfit, Inter, sans-serif; color: #475569; text-align: center; }
  .cl-pseudo { font-weight: 800; overflow-wrap: anywhere; }
  .cl-toi { margin-left: 6px; font-size: 11.5px; background: #c2410c; color: #fff; border-radius: 999px; padding: 2px 8px; vertical-align: 2px; }
  .cl-score { font-weight: 800; text-align: right; color: var(--c); white-space: nowrap; }
  .cl-vide { padding: 26px 18px; text-align: center; color: #475569; font-size: 15px; line-height: 1.5; }
  .cl-nav { display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 12px; }
  .cl-fleche { border: 2px solid #cbd5e1; background: #fff; border-radius: 50%; width: 38px; height: 38px; font-size: 18px; font-weight: 800; cursor: pointer; color: #0f172a; }
  .cl-fleche:disabled { opacity: .35; cursor: default; }
  .cl-points { display: flex; align-items: center; gap: 7px; }
  .cl-point { flex: none; box-sizing: border-box; width: 10px; height: 10px; min-width: 0; min-height: 0; max-height: 10px; border-radius: 50%; background: #cbd5e1; border: none; padding: 0; cursor: pointer; }
  .cl-point[aria-current="true"] { background: #c2410c; transform: scale(1.25); }
  .cl-note { margin: 16px 0 0; font-size: 13.5px; color: #475569; line-height: 1.55; }
  .cl-lien { border: none; background: none; padding: 0; font: inherit; font-weight: 800; color: #9a3412; text-decoration: underline; cursor: pointer; }
  @media (max-width: 620px) {
    .cl-cols { display: none; }
    .cl-ligne { grid-template-columns: 40px minmax(0, 1fr) auto; padding: 11px 14px; }
  }
  @media (prefers-reduced-motion: reduce) { .cl-piste { scroll-behavior: auto; } }
`;

function Lame({ lame, lignes, moi, lundi, max }) {
  return (
    <section className="cl-lame" id={`cl-lame-${lame.code}`} role="tabpanel" aria-labelledby={`cl-onglet-${lame.code}`} style={{ '--c': lame.couleur, '--f': lame.fond }}>
      <header className="cl-tete">
        <h3><Emo e={lame.icone} t={22}/>{lame.titre}</h3>
        <p>{lame.sous}{lame.code === 'semaine' && lundi ? ` (depuis lundi ${lundi})` : ''}</p>
      </header>
      {lignes.length === 0
        ? <div className="cl-vide">Personne n’est encore dans ce classement.<br />Il faut avoir choisi d’apparaître, puis terminer un parcours ou un défi en étant connecté.</div>
        : (<>
          <div className="cl-cols" aria-hidden="true"><span>Rang</span><span>Pseudo</span><span style={{ textAlign: 'right' }}>Score</span></div>
          <ol className="cl-liste" aria-label={`Classement : ${lame.titre}`}>
            {(max ? lignes.slice(0, max) : lignes).map((l, i) => {
              const p = pseudo(l.adj, l.nom), m = estMoi(l, moi), med = medaille(l.rang);
              return (
                <li key={`${l.adj}|${l.nom}|${i}`} className={`cl-ligne${m ? ' cl-moi' : ''}`}>
                  <span className="cl-rang" aria-label={`Rang ${l.rang}`}>{med ? <span className={`cl-medaille cl-${med}`}>{l.rang}</span> : l.rang}</span>
                  <span className="cl-pseudo"><Emo e={p.icone}/> {p.texte}{m && <b className="cl-toi">c’est moi</b>}</span>
                  <span className="cl-score">{libelleScore(lame, l.score)}</span>
                </li>);
            })}
          </ol>
        </>)}
    </section>);
}

// Classement d'une classe (classeId) : élève de la classe, ou professeur
function Classement({ aller, classeId }) {
  const sess = useSession();
  const [donnees, setDonnees] = useState(null), [erreur, setErreur] = useState(false), [charge, setCharge] = useState(true);
  const [idx, setIdx] = useState(0), [moi, setMoi] = useState(null), [essai, setEssai] = useState(0);
  const piste = useRef(null);

  useEffect(() => {
    let vivant = true;
    lireClassementClasse(classeId).then(d => { if (vivant) { setDonnees(d); setCharge(false); } }).catch(() => { if (vivant) { setErreur(true); setCharge(false); } });
    return () => { vivant = false; };
  }, [essai, classeId]);
  const lire = () => { setCharge(true); setErreur(false); setEssai(n => n + 1); };

  // Un élève connecté retrouve sa propre ligne (mise en valeur) s'il a accepté d'apparaître
  const eleve = estEleve(sess);
  useEffect(() => {
    if (!eleve) { setMoi(null); return undefined; }
    let vivant = true;
    (async () => {
      try {
        const p = await rest('energy_pseudos?select=adj,nom,classement');
        if (vivant && p[0]?.classement) setMoi({ adj: p[0].adj, nom: p[0].nom });
      } catch { /* réseau coupé : pas de mise en valeur */ }
    })();
    return () => { vivant = false; };
  }, [eleve]);

  const aTous = (i) => Math.max(0, Math.min(LAMES.length - 1, i));
  const aller1 = i => {
    const el = piste.current;
    if (!el) return;
    const k = aTous(i);
    const reduit = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: k * el.clientWidth, behavior: reduit ? 'auto' : 'smooth' });
    setIdx(k);
  };
  const surDefilement = e => {
    const el = e.currentTarget, i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    if (i !== idx && i >= 0 && i < LAMES.length) setIdx(i);
  };
  useEffect(() => {
    const t = document.getElementById(`cl-onglet-${LAMES[idx].code}`), barre = t?.parentElement;
    if (barre) barre.scrollTo({ left: Math.max(0, t.offsetLeft - (barre.clientWidth - t.offsetWidth) / 2), behavior: 'smooth' });
  }, [idx]);
  const clavier = e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); aller1(idx + 1); document.getElementById(`cl-onglet-${LAMES[aTous(idx + 1)].code}`)?.focus(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); aller1(idx - 1); document.getElementById(`cl-onglet-${LAMES[aTous(idx - 1)].code}`)?.focus(); }
  };

  const lundi = jourLundi(donnees);
  return (
    <div className="cl" data-classement>
      <style>{css}</style>
      {erreur && (
        <div className="cl-vide" role="status" style={{ border: '1px solid #eadfd2', borderRadius: 18, background: '#fff' }}>
          Le classement n’est pas disponible pour le moment.<br />
          <button type="button" className="cl-lien" onClick={lire}>Réessayer</button>
        </div>)}
      {!erreur && (
        <>
          <div className="cl-onglets" role="tablist" aria-label="Choisir un classement" onKeyDown={clavier}>
            {LAMES.map((l, i) => (
              <button key={l.code} id={`cl-onglet-${l.code}`} type="button" role="tab" className="cl-onglet" style={{ '--c': l.couleur }}
                aria-selected={idx === i} aria-controls={`cl-lame-${l.code}`} tabIndex={idx === i ? 0 : -1} onClick={() => aller1(i)}>
                <Emo e={l.icone}/>{l.titre}
              </button>))}
          </div>
          <div className="cl-piste" ref={piste} onScroll={surDefilement} aria-busy={charge}>
            {LAMES.map(l => <Lame key={l.code} lame={l} lignes={lignesDe(donnees, l.code)} moi={moi} lundi={lundi} max={0} />)}
          </div>
          <div className="cl-nav">
            <button type="button" className="cl-fleche" onClick={() => aller1(idx - 1)} disabled={idx === 0} aria-label="Classement précédent">‹</button>
            <div className="cl-points" aria-hidden="true">{LAMES.map((l, i) => <button key={l.code} type="button" tabIndex={-1} className="cl-point" aria-current={idx === i} onClick={() => aller1(i)} />)}</div>
            <button type="button" className="cl-fleche" onClick={() => aller1(idx + 1)} disabled={idx === LAMES.length - 1} aria-label="Classement suivant">›</button>
          </div>
        </>)}

      <p className="cl-note">
        {eleve
          ? <>Vous n’apparaissez que si vous l’avez choisi : <button type="button" className="cl-lien" onClick={() => aller('profil')}>réglez-le dans Mon profil</button>.</>
          : <>Seuls apparaissent les élèves de la classe qui l’ont choisi, et que vous n’avez pas retirés (colonne « Classement de classe » du suivi).</>}
        {' '}Seuls la classe et ses professeurs voient cette page. Un pseudo est tiré d’une liste (jamais de nom ni d’identifiant). Les parcours et défis comptent s’ils ont été faits en étant connecté, à un rythme normal ; les scores servent à s’amuser, pas à noter.
      </p>
    </div>);
}

// Page « Classement de ma classe »
export function PageClassement({ aller }) {
  const sess = useSession();
  const [classes, setClasses] = useState(null), [choix, setChoix] = useState('');
  const prof = estProf(sess), eleve = estEleve(sess);
  useEffect(() => {
    if (!prof) return;
    rest('classes?select=id,nom&site=in.(energy,deux)&order=cree_le').then(c => { setClasses(c); setChoix(c[0]?.id || ''); }).catch(() => setClasses([]));
  }, [prof, sess?.user?.id]);
  const carte = { background: '#fff', border: '1px solid #eadfd2', borderRadius: 18, padding: '16px 18px', fontSize: 15, color: '#334155', lineHeight: 1.55 };
  if (!prof && !eleve) return <div style={carte}>Le classement est réservé à chaque classe : connectez-vous avec le compte donné par votre professeur (bouton « Se connecter », en haut à droite) pour voir celui de votre classe.</div>;
  const classeId = eleve ? sess.profil.classe_id : choix;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <p style={{ margin: 0, fontSize: 15, color: '#334155', lineHeight: 1.5 }}>Le classement de {eleve ? 'ta classe' : 'la classe'} : faites glisser les lames pour changer de classement.</p>
      {prof && classes && classes.length === 0 && <div style={carte}>Aucune classe n’est réglée sur Energy@School. Créez-la dans la Paillasse virtuelle (« Gérer la classe » → site : Energy@School).</div>}
      {prof && classes && classes.length > 1 && (
        <label style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>Classe : <select value={choix} onChange={e => setChoix(e.target.value)} style={{ font: 'inherit', padding: '6px 10px', borderRadius: 10, border: '2px solid #cbd5e1' }}>
          {classes.map(c => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></label>)}
      {classeId && <Classement key={classeId} aller={aller} classeId={classeId} />}
    </div>);
}
