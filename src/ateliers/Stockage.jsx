import { useState, useEffect, useRef } from "react";
import { cardStyle, Graphe, fmt, sci, lireNombre, proche, CarteParcours, Cadre, ORANGE_GUIDE, useEtatPersistant, avecIndices, IndiceDefi, valeurAttendue, arrondiSig, FormuleEnLigne, modeOuverture } from "../commun";
import { BoutonFiche } from "../fiches/Fiche";
import { signalerDefi, ouvrirDefi } from "../avancement";
import { Emo, Pic, PicSvg, ec } from '../Pictos';

// ====================================================
// ENERGY@SCHOOL — ATELIER STOCKAGE
// Atelier 1 : dans une batterie Li-ion (charge / décharge)
// Atelier 2 : assembler des cellules (série, parallèle) pour remplir une mission
// Cellules et densités tirées du tableau de l'atelier (CEA-Liten / ENSE3).
// LFP et Na-ion : tableau comparatif CEA-Liten / INES (tensions nominales, densités d'énergie, prix et durées de vie indicatifs).
// Hypothèses : tension de fin de charge (Umax) typique de chaque chimie ; cycles complets (100 % de profondeur de décharge).
// ====================================================

import { DefsEnergie, FondLabo, Ombre } from "../Decor";
const ST_F = 96485;
// Tension en circuit ouvert d'une cellule graphite / oxyde (NMC) selon l'état de charge
const OCV = [[0, 2.5], [0.02, 3.0], [0.06, 3.35], [0.15, 3.53], [0.3, 3.63], [0.5, 3.72], [0.7, 3.84], [0.85, 3.97], [0.95, 4.1], [1, 4.2]];
const ocv = x => {
  for (let k = 0; k < OCV.length - 1; k++) {
    const [x0, u0] = OCV[k], [x1, u1] = OCV[k + 1];
    if (x <= x1) return u0 + (u1 - u0) * (x - x0) / (x1 - x0);
  }
  return 4.2;
};
const ST_RINT = 0.05;   // Ω, résistance interne
const Wh_kg = v => fmt(v, 0);
const attendu2 = x => valeurAttendue(arrondiSig(x, 2));   // « valeur attendue » à 2 chiffres significatifs (comme les données)   // densités d'énergie sans décimale : Q et m varient d'une cellule à l'autre
const masseTxt = g => (g >= 1000 ? `${fmt(g / 1000, g >= 10000 ? 0 : 1)} kg` : `${fmt(g, 0)} g`);

// Cellules disponibles pour l'atelier 2 (valeurs du tableau de l'atelier)
const CELLULES = [
  { id: 'patate', nom: 'Pile patate Zn/Cu', court: 'patate', U: 0.9, Q: 0.82, m: 81, c: '#a16207', rech: false, note: '1 g de zinc dans 80 g de patate ; pile non rechargeable' },
  { id: 'nimh', nom: 'Ni-MH AA (GP 2300)', court: 'Ni-MH', U: 1.2, Q: 2.25, m: 30, c: '#16a34a', rech: true, Umax: 1.5 },
  { id: 'plomb', nom: 'Plomb 6 V (Bosch)', court: 'plomb', U: 6, Q: 4, m: 541, c: '#475569', rech: true, Umax: 7.2, cycles: 800, prix: 221 },
  { id: 'liion', nom: 'Li-ion NMC 18650 (ATL)', court: 'NMC', U: 3.7, Q: 2.03, m: 45.4, c: '#2563eb', rech: true, Umax: 4.2, note: 'oxyde de nickel, manganèse et cobalt (NMC) / graphite, ancienne génération' },
  { id: 'lihd', nom: 'Li-ion haute densité', court: 'Li HD', U: 3.7, Q: 4.9, m: 72, c: '#7c3aed', rech: true, Umax: 4.2, cycles: 1000, prix: 114, note: 'NMC/graphite, les meilleures cellules actuelles, environ 250 Wh/kg' },
  { id: 'lfp', nom: 'Li-ion LFP 18650', court: 'LFP', U: 3.2, Q: 1.8, m: 42, c: '#0d9488', rech: true, Umax: 3.6, cycles: 3000, prix: 184, note: 'phosphate de fer lithié (LFP) / graphite : plus sûr et plus durable, mais moins dense en énergie' },
  { id: 'naion', nom: 'Na-ion 18650', court: 'Na-ion', U: 3.1, Q: 1.5, m: 50, c: '#ea580c', rech: true, Umax: 4.0, cycles: 4000, prix: 113, note: 'ions sodium à la place du lithium : sans lithium, ni cobalt' },
];
const MISSIONS = [
  { id: 'reveil', nom: 'Allumer le réveil', texte: 'au moins 1,5 V', ok: b => b.U >= 1.5 },
  { id: 'tel', nom: 'Alimenter un téléphone', texte: 'entre 3,6 et 4,4 V, au moins 8 Wh, au plus 100 g', ok: b => b.U >= 3.6 && b.U <= 4.4 && b.E >= 8 && b.m <= 100 },
  { id: 'velo', nom: 'Batterie de vélo électrique', texte: 'entre 33 et 42 V, au moins 400 Wh, au plus 3 kg', ok: b => b.U >= 33 && b.U <= 42 && b.E >= 400 && b.m <= 3000 },
  { id: 'zoe', nom: 'Une Zoé pour 400 km à 80 km/h', texte: 'au moins 54 kWh, au plus 217 kg de cellules, entre 340 et 420 V',
    ok: b => b.E >= 54000 && b.m <= 217000 && b.U >= 340 && b.U <= 420 },
  { id: 'v12', nom: 'Batterie 12 V de voiture', texte: 'cellules rechargeables, tension nominale entre 11,5 et 13,5 V, tension de fin de charge d’au plus 14,4 V (celle de l’alternateur), au moins 500 Wh, au plus 6 kg',
    ok: b => !!b.cel && b.cel.rech && b.U >= 11.5 && b.U <= 13.5 && b.Umax <= 14.4 + 1e-9 && b.E >= 500 && b.m <= 6000 },
];
// Toutes les batteries qui remplissent une mission, de la plus légère à la plus lourde
function solutionsMission(mission, limite = 6) {
  const sols = [];
  CELLULES.forEach(c => { for (let s = 1; s <= 130; s++) for (let p = 1; p <= 60; p++) {
    const b = { U: s * c.U, Umax: s * (c.Umax || 0), Q: p * c.Q, m: s * p * c.m, cel: c, s, p }; b.E = b.U * b.Q;
    if (mission.ok(b)) sols.push(b); } });
  return sols.sort((a, b) => a.m - b.m).slice(0, limite);
}
const POTENTIELS = [['Or', 'Au³⁺/Au', 1.50], ['Argent', 'Ag⁺/Ag', 0.80], ['Cuivre', 'Cu²⁺/Cu', 0.34], ['Hydrogène', 'H⁺/H₂', 0.00],
  ['Plomb', 'Pb²⁺/Pb', -0.13], ['Nickel', 'Ni²⁺/Ni', -0.25], ['Fer', 'Fe²⁺/Fe', -0.44], ['Zinc', 'Zn²⁺/Zn', -0.76],
  ['Aluminium', 'Al³⁺/Al', -1.66], ['Sodium', 'Na⁺/Na', -2.71], ['Lithium', 'Li⁺/Li', -3.04]];

const COUL = { neg: '#dc2626', pos: '#64748b', li: '#2563eb', anion: '#7c3aed', elec: '#16a34a',
  txt: '#0f172a', txt2: '#334155', bord: '#cbd5e1', fond: '#f8fafc' };

export function SimulationStockage() {
  const [atelier, setAtelier] = useState(1);
  const [mode, setMode] = useState(() => modeOuverture(['es1-stockage-a1', 'es1-stockage-a2']));
  const [guide1, setGuide1] = useEtatPersistant('es1-stockage-a1', { etape: 0, reps: {}, verifs: {}, reussies: {} });
  const [guide2, setGuide2] = useEtatPersistant('es1-stockage-a2', { etape: 0, reps: {}, verifs: {}, reussies: {} });
  const [ouverts, setOuverts] = useState({ commandes: true, mesures: true, assemblage: true, missions: true });

  // ── Atelier 1 ──
  const [sens, setSens] = useState('decharge');        // 'decharge' (lampe) | 'charge' (chargeur)
  const [marche, setMarche] = useState(false);
  const [Qcap, setQcap] = useState(3.0);                 // Ah
  const [I, setI] = useState(1.5);                       // A
  const [vitesse, setVitesse] = useState(300);
  const [etat, setEtat] = useState({ soc: 1, t: 0, E: 0 });
  const [vus, setVus] = useState({ decharge: false, charge: false });
  const [socDepart, setSocDepart] = useState(1);

  // ── Atelier 2 ──
  const [celId, setCelId] = useState('patate');
  const [nS, setNS] = useState(1);
  const [nP, setNP] = useState(1);
  const [missionId, setMissionId] = useState('reveil');
  const [defi, setDefi] = useState(null);

  // ── Batterie Li-ion : simulation ──
  const signe = sens === 'decharge' ? -1 : 1;
  const U1 = ocv(etat.soc) + signe * ST_RINT * I * (marche ? 1 : 0);
  const masse1 = 15 * Qcap;                              // g (≈ 45 g pour 3 Ah, comme une 18650)
  const refs = useRef({}); refs.current = { I, Qcap, sens, vitesse };
  useEffect(() => {
    if (!marche) return;
    let prec = performance.now(), id;
    const pas = now => {
      const dtR = Math.min(0.1, (now - prec) / 1000); prec = now;
      const { I: i, Qcap: q, sens: s, vitesse: v } = refs.current;
      const dt = dtR * v;                                   // s simulées
      let fini = false;
      setEtat(e => {
        const d = (s === 'decharge' ? -1 : 1) * i * dt / 3600 / q;
        const soc = Math.min(1, Math.max(0, e.soc + d));
        if ((s === 'decharge' && soc <= 0) || (s === 'charge' && soc >= 1)) fini = true;
        const u = ocv(e.soc) + (s === 'decharge' ? -1 : 1) * ST_RINT * i;
        return { soc, t: e.t + dt, E: e.E + (s === 'decharge' ? u * i * dt / 3600 : 0) };
      });
      if (fini) setMarche(false); else id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [marche]);
  // Décharge et charge : seules comptent celles faites pendant leur étape du parcours (atelier 1)
  const ETAPE_DECHARGE = 2, ETAPE_CHARGE = 5;
  const etapeA1 = mode === 'guide' && atelier === 1 ? guide1.etape : -1;
  useEffect(() => {
    if (etapeA1 === ETAPE_DECHARGE) { setVus(v => ({ ...v, decharge: false })); setSocDepart(etat.soc); }
    if (etapeA1 === ETAPE_CHARGE) { setVus(v => ({ ...v, charge: false })); setSocDepart(etat.soc); }
  }, [etapeA1]);
  useEffect(() => {
    if (!marche) return;
    if (etapeA1 === ETAPE_DECHARGE && sens === 'decharge' && socDepart - etat.soc >= 0.1) setVus(v => (v.decharge ? v : { ...v, decharge: true }));
    if (etapeA1 === ETAPE_CHARGE && sens === 'charge' && etat.soc - socDepart >= 0.1) setVus(v => (v.charge ? v : { ...v, charge: true }));
  }, [etat.soc, marche, sens, socDepart, etapeA1]);
  const vide = etat.soc <= 0.001, pleine = etat.soc >= 0.999;
  const bloque = !marche && ((sens === 'decharge' && vide) || (sens === 'charge' && pleine));
  function lancer() {
    if (bloque) return;
    if (!marche) setSocDepart(etat.soc);
    setMarche(m => !m);
  }
  function changerSens(s) { setSens(s); setMarche(false); }

  // ── Assemblage : atelier 2 ──
  const cel = CELLULES.find(c => c.id === celId);
  const bat = { U: nS * cel.U, Umax: nS * (cel.Umax || 0), Q: nP * cel.Q, n: nS * nP, m: nS * nP * cel.m, cel };
  bat.E = bat.U * bat.Q; bat.dens = bat.E / (bat.m / 1000);
  const mission = MISSIONS.find(x => x.id === missionId);

  // ── Styles ──
  const { txt: TXT, txt2: TXT2, bord: BORDER, fond: BG } = COUL;
  const menuS = (libelle, valeur, onChange, options) => (
    <label style={{ display: 'block', fontSize: 13.5, color: TXT2, fontWeight: 700, marginBottom: 8 }}>{libelle}
      <select value={valeur} onChange={e => onChange(e.target.value)}
        style={{ display: 'block', width: '100%', minHeight: 42, marginTop: 3, fontSize: 15, padding: '6px 8px', border: `1.5px solid ${BORDER}`, borderRadius: 8, background: 'white', color: TXT }}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
  const box = { background: BG, borderRadius: 10, padding: '10px 12px', border: `1px solid ${BORDER}` };
  const titreBox = { fontWeight: 700, fontSize: 15, color: TXT, marginBottom: 6 };
  const btn = (actif, c = '#0284c7') => ({ padding: '7px 14px', borderRadius: 999, cursor: 'pointer',
    fontWeight: 700, fontSize: 14, border: `1.5px solid ${actif ? c : BORDER}`,
    background: actif ? c : 'white', color: actif ? 'white' : TXT2 });
  const petitBtn = (actif, c) => ({ ...btn(actif, c), padding: '5px 10px', fontSize: 13 });
  const ligne = (k, v, c, cle) => (
    <div key={cle} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '5px 0',
      borderBottom: `1px dashed ${BORDER}`, fontSize: 14 }}>
      <span style={{ color: TXT2, fontWeight: 600 }}>{avecIndices(k)}</span>
      <span style={{ color: c || TXT, fontWeight: 700, fontFamily: 'monospace', whiteSpace: 'nowrap' }}>{v}</span>
    </div>
  );
  function section(id, titre, contenu) {
    return (
      <div key={id} style={{ border: `1px solid ${BORDER}`, borderRadius: 10, background: BG, marginBottom: 8 }}>
        <button onClick={() => setOuverts(o => ({ ...o, [id]: !o[id] }))} aria-expanded={!!ouverts[id]}
          style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '9px 12px', background: 'none', border: 'none', cursor: 'pointer',
            fontWeight: 700, fontSize: 15.5, color: TXT, textAlign: 'left' }}>
          <span>{titre}</span><span style={{ fontSize: 11, color: TXT2 }}>{ouverts[id] ? '▲' : '▼'}</span>
        </button>
        {ouverts[id] && <div style={{ padding: '0 12px 12px' }}>{contenu}</div>}
      </div>
    );
  }
  function curseur(label, valeur, set, min, max, step, unite, d = 0) {
    return (
      <div style={{ marginBottom: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: TXT2, fontWeight: 700 }}>
          <span>{label}</span><span style={{ color: TXT }}>{fmt(valeur, d)} {unite}</span>
        </div>
        <input type="range" min={min} max={max} step={step} value={valeur} onChange={x => set(parseFloat(x.target.value))}
          style={{ width: '100%', accentColor: '#2563eb' }}/>
      </div>
    );
  }
  const compteur = (label, v, set, max) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
      <span style={{ fontSize: 13.5, color: TXT2, fontWeight: 700, minWidth: 150 }}>{label}</span>
      <button onClick={() => set(x => Math.max(1, x - 1))} style={petitBtn(false)} aria-label={`${label} : moins`}>−</button>
      <input value={v} aria-label={label} onChange={x => { const n = parseInt(x.target.value, 10); if (n >= 1 && n <= max) set(n); }}
        style={{ width: 56, fontSize: 15, padding: '4px 6px', border: `1.5px solid ${BORDER}`, borderRadius: 6, textAlign: 'center' }}/>
      <button onClick={() => set(x => Math.min(max, x + 1))} style={petitBtn(false)} aria-label={`${label} : plus`}>+</button>
    </div>
  );

  // ════════════════ PARCOURS GUIDÉS ════════════════
  const enGuide = mode === 'guide';
  const e1 = guide1.etape, e2 = guide2.etape;
  const vu1 = k => !enGuide || e1 >= k, vu2 = k => !enGuide || e2 >= k;
  const rev1 = { commandes: vu1(2), equations: vu1(6), chargeur: vu1(5), graphe: vu1(7), reglages: vu1(8) };
  // L'énergie et la densité d'énergie n'apparaissent qu'après les étapes où l'élève les calcule lui-même (étapes 7 et 8)
  const rev2 = { assemblage: vu2(2), missions: vu2(2), energie: vu2(6), umax: vu2(11) };
  const E37 = 3.7 * Qcap;   // énergie stockée (Wh) avec la tension nominale
  const ETAPES1 = [
    { titre: 'Qu’y a-t-il dans une cellule de batterie ?', focus: ['neg', 'pos', 'sep'],
      texte: <>Une <strong>batterie</strong> est un assemblage de <strong>cellules</strong> (vous les assemblerez à l'atelier 2). Ici, on regarde
        l'intérieur d'<strong>une seule cellule</strong> lithium-ion : elle stocke de l'énergie sous forme <strong>chimique</strong> et la rend sous
        forme <strong>électrique</strong>. Côté négatif, des particules de <strong>graphite</strong> (feuillets de carbone C<sub>6</sub>) ; côté positif,
        un <strong>oxyde de nickel, manganèse et cobalt</strong> (NMC), lui aussi en feuillets. Entre les feuillets, comme sur des étagères, les
        ions lithium Li⁺ viennent se ranger. Un <strong>électrolyte</strong> liquide remplit l'espace entre les particules, et un
        <strong> séparateur</strong> poreux empêche les deux électrodes de se toucher.</>, tache: null },
    { titre: 'Le séparateur', focus: ['sep'],
      texte: <>Le séparateur empêche les deux électrodes de se toucher.</>,
      tache: { type: 'qcm', q: 'Que laisse-t-il passer ?', options: ['Les ions, mais pas les électrons', 'Les électrons, mais pas les ions', 'Rien du tout'], bonne: 0,
        indice: 'Les électrons doivent passer par le fil et la lampe : que se passerait-il s’ils traversaient directement ?',
        expl: 'Les électrons sont obligés de faire le tour par le circuit extérieur : c’est ce courant qui allume la lampe.' } },
    { titre: 'La décharge', focus: ['lampe'],
      texte: <>La cellule est chargée et une lampe est branchée. Les commandes sont apparues sous le schéma : lancez la décharge
        et observez les ions et les électrons.</>,
      tache: { type: 'action', ok: vus.decharge, consigne: `État de charge : ${fmt(etat.soc * 100, 0)} %` } },
    { titre: 'Le chemin des ions et des électrons', focus: ['neg', 'pos', 'lampe'],
      texte: <>Regardez la décharge : les ions Li⁺ traversent l'électrolyte, mais les électrons ne peuvent pas : ils passent par le circuit extérieur.</>,
      tache: { type: 'qcm', q: 'Pendant la décharge, quel est le bon trajet ?',
        options: ['Ions Li⁺ : électrode − vers électrode + dans la cellule ; électrons : borne − vers borne + par la lampe',
          'Ions Li⁺ : électrode + vers électrode − dans la cellule ; électrons : borne − vers borne + par la lampe',
          'Ions Li⁺ : électrode − vers électrode + dans la cellule ; électrons : borne + vers borne − par la lampe'], bonne: 0,
        indice: ['Ions et électrons partent de la même électrode, mais par deux chemins différents.', 'L’électrode négative est celle qui libère les ions et les électrons pendant la décharge.'],
        expl: 'Ions et électrons partent du même côté (le graphite, négatif) et arrivent du même côté (l’oxyde, positif), mais par deux chemins différents.' } },
    { titre: 'Chaque ion a son électron', focus: ['neg', 'pos'],
      texte: <>Regardez une particule : chaque ion Li⁺ rangé entre les feuillets est accompagné d'un électron (en vert). Quand un ion Li⁺
        quitte une particule de graphite, son électron la quitte aussi, mais par le collecteur et le fil.</>,
      tache: { type: 'qcm', q: 'Quand un ion Li⁺ vient se ranger dans une particule d’oxyde, qu’est-ce qui la garde électriquement neutre ?',
        options: ['Un électron, arrivé par le circuit et le collecteur', 'Un anion de l’électrolyte, qui entre aussi dans la particule', 'Rien : la bille se charge positivement'], bonne: 0,
        indice: 'Une particule neutre qui reçoit une charge + doit recevoir aussi une charge − pour rester neutre.',
        expl: 'C’est l’électron qui compense la charge de l’ion dans la particule (il réduit le métal de l’oxyde). Les anions restent dans l’électrolyte, qui remplit les pores entre les billes : ils assurent la neutralité de l’électrolyte, pas celle des particules.' } },
    { titre: 'La charge', focus: ['lampe'],
      texte: <>On remplace la lampe par un <strong>chargeur</strong> (le bouton est apparu) et on le lance. La décharge se fait toute seule ; la charge, non :
        le chargeur est un générateur qui fournit l'énergie forçant les ions et les électrons à revenir vers l'électrode négative.</>,
      tache: { type: 'action', ok: vus.charge, consigne: `${sens === 'charge' ? '✅' : '⬜'} chargeur branché   État de charge : ${fmt(etat.soc * 100, 0)} %` } },
    { titre: 'Anode ou cathode ?', focus: ['neg'],
      texte: <>Regardez les demi-équations sous le schéma. En décharge, le graphite perd ses électrons : c'est une
        <strong> oxydation</strong>, il joue le rôle d'<strong>anode</strong>. Passez en charge et observez.</>,
      tache: { type: 'qcm', q: 'Pendant la charge, l’électrode de graphite…',
        options: ['est le siège d’une réduction : elle joue alors le rôle de cathode', 'reste l’anode', 'devient la borne +'], bonne: 0,
        indice: ['Anode : siège d’une oxydation (perte d’électrons). Cathode : siège d’une réduction (gain d’électrons).', 'Pendant la charge, le graphite gagne des électrons et des ions Li⁺.'],
        expl: 'Les noms anode et cathode suivent la réaction, donc changent entre la charge et la décharge. Les bornes + et − ne changent pas. (Les fabricants appellent souvent « cathode » l’électrode NMC : c’est son rôle en décharge.)' } },
    { titre: 'La tension de la cellule', focus: [],
      texte: <>Le graphique montre la tension de la cellule selon son état de charge.</>,
      tache: { type: 'qcm', q: 'Quand la cellule se décharge, sa tension…', options: ['augmente', 'diminue, de 4,2 V à 2,5 V environ', 'reste exactement constante'], bonne: 1,
        indice: 'Regardez la courbe du graphique quand l’état de charge baisse.',
        expl: 'On retient une tension « nominale » de 3,7 V, sa valeur moyenne pendant la décharge. En fin de décharge, la tension chute très vite : le système de gestion de la batterie (BMS) coupe la décharge vers 2,5 V pour ne pas abîmer la cellule.' } },
    { titre: 'La capacité', focus: ['neg'],
      texte: <>La capacité Q dit quelle quantité d'électricité la cellule peut débiter. C'est une <strong>charge électrique</strong>,
        en ampères-heures (Ah) ou en coulombs (1 Ah = 3600 C), à ne pas confondre avec la capacité d'un condensateur, en farads. Une cellule de
        <strong> {fmt(Qcap, 1)} Ah</strong> peut débiter {fmt(Qcap, 1)} A pendant 1 h. Les réglages sont apparus : augmentez la capacité,
        et regardez le nombre de particules (donc de places pour le lithium) ; augmentez l'intensité, et regardez le flux d'ions et
        d'électrons. Ici, la cellule débite <strong>{fmt(I, 1)} A</strong>.</>,
      tache: { type: 'num', q: 'Durée de la décharge complète t = Q / I', carnet: false, unite: 'h', vrai: Qcap / I, tol: 0.05,
        indice: ['Une cellule de Q ampères-heures débite Q ampères pendant 1 heure.', <>Durée = <FormuleEnLigne><mfrac><mi>Q</mi><mi>I</mi></mfrac></FormuleEnLigne>, avec Q en Ah et I en A : le résultat est en heures.</>],
        pieges: [[I / Qcap, 'C’est Q divisé par I.'], [Qcap / I * 60, 'La réponse est demandée en heures.']] } },
    { titre: 'L’énergie stockée', focus: [],
      texte: <>L'énergie stockée vaut E = U × Q, avec la tension nominale U = 3,7 V.</>,
      tache: { type: 'num', q: <>Énergie stockée E (Q = {fmt(Qcap, 1)} Ah)</>, carnet: 'Énergie stockée E', unite: 'Wh', vrai: E37, tol: 0.05,
        indice: <>E = U × Q = 3,7 V × Q (Q en Ah) : le résultat est en Wh.</> } },
    { titre: 'La densité d’énergie', focus: [],
      texte: <>Cette cellule a une masse de <strong>{fmt(masse1, 0)} g</strong> et stocke <strong>{fmt(E37, 1)} Wh</strong> (étape précédente). La densité massique
        d'énergie est l'énergie stockée par kilogramme de cellule : elle se mesure en Wh/kg.</>,
      tache: { type: 'num', q: 'Densité massique d’énergie', carnet: false, unite: 'Wh/kg', affiche: Wh_kg, vrai: E37 / (masse1 / 1000), tol: 0.05,
        indice: ['Densité = énergie ÷ masse, avec la masse en kilogrammes.', 'Convertissez les grammes en kg : divisez par 1000.'],
        pieges: [[E37 / masse1, 'La masse doit être en kilogrammes : 45 g = 0,045 kg.']] } },
    { titre: 'Combien de lithium ? (terminale)', focus: ['neg'],
      texte: <>Chaque ion Li⁺ qui traverse s'accompagne d'un électron dans le circuit. La charge totale vaut Q × 3600 (en coulombs),
        et une mole d'électrons porte F = 96 485 C (constante de Faraday).</>,
      tache: { type: 'num', q: 'Quantité de lithium qui fait l’aller-retour n = Q × 3600 / F', unite: 'mol', vrai: Qcap * 3600 / ST_F, tol: 0.05, carnet: false,
        indice: ['Convertissez d’abord la capacité Q en coulombs : multipliez les Ah par 3600.', 'Puis divisez par F = 96 485 C/mol.'],
        pieges: [[Qcap / ST_F, 'Convertissez d’abord la capacité en coulombs : 1 Ah = 3600 C.']], aide: 'Notation scientifique acceptée : pour 4,5 × 10⁻⁶, tapez 4,5e-6.' } },
    { titre: 'Le bilan', focus: [],
      texte: <>Dans une cellule lithium-ion, les ions Li⁺ traversent l'électrolyte et les électrons le circuit extérieur : de − vers + en décharge, en sens inverse en charge
        (avec un chargeur). Les noms anode et cathode suivent la réaction. Pour votre cellule : Q = {fmt(Qcap, 1)} Ah, E = U × Q = {fmt(E37, 1)} Wh (U = 3,7 V),
        masse {fmt(masse1, 0)} g, soit {fmt(E37 / (masse1 / 1000), 0)} Wh/kg. Passez à l'atelier 2 pour assembler des cellules et relever des missions.</>, tache: null },
  ];
  const zn = 0.34 - (-0.76);
  const whKg = id => { const c = CELLULES.find(x => x.id === id); return c.U * c.Q / (c.m / 1000); };
  const kmZoe = id => whKg(id) * 217 / 1000 / 13.5 * 100;   // km parcourus avec 217 kg de cellules, à 13,5 kWh pour 100 km
  const mGP = CELLULES[1];
  const tPatate = celId === 'patate', reveilOk = tPatate && MISSIONS[0].ok(bat);
  const telOk = MISSIONS[1].ok(bat), zoeOk = MISSIONS.find(x => x.id === 'zoe').ok(bat), v12Ok = MISSIONS.find(x => x.id === 'v12').ok(bat);
  const tableauPot = (
    <table style={{ borderCollapse: 'collapse', fontSize: 12.5, margin: '6px 0' }}>
      <tbody>{POTENTIELS.map(([n, c, v]) => (
        <tr key={n}><td style={{ padding: '1px 8px 1px 0' }}>{n}</td><td style={{ padding: '1px 8px' }}>{c}</td>
          <td style={{ padding: '1px 0', textAlign: 'right', fontFamily: 'monospace' }}>{v > 0 ? '+' : ''}{fmt(v, 2)} V</td></tr>))}</tbody>
    </table>
  );
  const ETAPES2 = [
    { titre: 'Une cellule ne suffit pas', focus: [],
      texte: <>Une seule cellule donne une tension et une énergie limitées. Pour un réveil, un téléphone, un vélo ou une voiture,
        on <strong>assemble</strong> des cellules. Mais d'abord : comment choisir les matériaux d'une cellule ?</>, tache: null },
    { titre: 'Choisir ses électrodes', focus: [],
      texte: <>La tension d'une cellule est (au mieux) la différence des potentiels de ses deux couples :{tableauPot}</>,
      tache: { type: 'qcm', q: 'Quelle association donnerait la plus grande tension ?', options: ['Cuivre et zinc', 'Or et lithium', 'Argent et cuivre', 'Fer et zinc'], bonne: 1,
        indice: ['Cherchez le couple de potentiel le plus élevé et celui de potentiel le plus bas.', 'La tension est la différence des deux potentiels : la plus grande valeur absolue gagne.'],
        expl: '1,50 − (−3,04) = 4,54 V. Mais l’or est très cher et très lourd (197 g/mol) : la densité d’énergie massique serait faible. Les batteries réelles associent le lithium à des oxydes métalliques, avec un électrolyte organique (le lithium réagit violemment avec l’eau, et au-delà de 1,5 à 2 V l’eau se décompose). Exemple de la pile « patate » : cuivre-zinc, 0,34 − (−0,76) = 1,10 V en théorie ; on mesure plutôt 0,9 V, car les concentrations ne sont pas « standard » et c’est surtout H⁺ (l’acide du fruit) qui est réduit sur le cuivre.' } },
    { titre: 'Allumer le réveil', focus: [],
      texte: <>Le réveil a besoin d'<strong>au moins 1,5 V</strong>. L'assemblage est apparu sous le schéma : avec des piles
        patates (0,9 V chacune), trouvez comment y arriver.</>,
      tache: { type: 'action', ok: reveilOk, consigne: reveilOk ? null : `Tension actuelle : ${fmt(bat.U, 2)} V (avec des piles patates)` } },
    { titre: 'Série ou parallèle ?', focus: [],
      texte: <>Essayez d'ajouter des cellules en série, puis en parallèle, et regardez U et Q.</>,
      tache: { type: 'qcm', q: 'En série, les tensions s’additionnent. En parallèle…', options: ['les capacités s’additionnent', 'les tensions s’additionnent aussi', 'rien ne change'], bonne: 0,
        indice: 'Essayez les deux assemblages et regardez U et Q dans les mesures.',
        expl: 'Série : plus de tension. Parallèle : plus de capacité (plus longtemps). Dans les deux cas, l’énergie E = U × Q augmente.' } },
    { titre: 'L’énergie d’une cellule', focus: [],
      texte: <>Une pile Ni-MH GP 2300 affiche 1,2 V et 2,25 Ah. On rappelle E = U × Q.</>,
      tache: { type: 'num', q: 'Énergie stockée', carnet: 'Énergie de la pile Ni-MH', unite: 'Wh', vrai: mGP.U * mGP.Q, tol: 0.05,
        indice: 'Multipliez la tension (V) par la capacité (Ah) : le résultat est en Wh.' } },
    { titre: 'La densité d’énergie', focus: [],
      texte: <>Cette pile pèse 30 g et stocke {fmt(mGP.U * mGP.Q, 2)} Wh (étape précédente). On donne une densité d'énergie sans décimale : d'une cellule à l'autre, Q et m varient un peu, et Q
        dépend aussi de la température, du courant demandé et du vieillissement de la batterie.</>,
      tache: { type: 'num', q: 'Densité massique d’énergie', carnet: false, unite: 'Wh/kg', affiche: Wh_kg, vrai: mGP.U * mGP.Q / 0.030, tol: 0.05,
        indice: ['Densité = énergie ÷ masse, avec la masse en kilogrammes.', '30 g = 0,030 kg.'],
        pieges: [[mGP.U * mGP.Q / 30, 'Le piège classique : la masse doit être en kg (30 g = 0,030 kg).']] } },
    { titre: 'Mission téléphone', focus: [],
      texte: <>Un téléphone demande entre <strong>3,6 et 4,4 V</strong>, au moins <strong>8 Wh</strong>, et la batterie ne doit pas
        dépasser <strong>100 g</strong>. Choisissez le type de cellule et l'assemblage.</>,
      tache: { type: 'action', ok: telOk, consigne: telOk ? null : `Actuel : ${fmt(bat.U, 1)} V ; ${fmt(bat.E, 1)} Wh ; ${fmt(bat.m, 0)} g` } },
    { titre: 'Quelle densité pour une voiture ?', focus: [],
      texte: <>À 80 km/h, une Renault Zoé consomme <strong>13,5 kWh pour 100 km</strong> : pour parcourir 400 km, il lui faut <strong>54 kWh</strong> (13,5 × 4).
        Les cellules de sa batterie pèsent au total <strong>217 kg</strong>. Quelle densité d'énergie minimale doivent-elles avoir ?</>,
      tache: { type: 'num', q: 'Densité d’énergie nécessaire', carnet: false, unite: 'Wh/kg', affiche: Wh_kg, vrai: 54000 / 217, tol: 0.05,
        indice: ['Densité = énergie ÷ masse. Convertissez 54 kWh en Wh.', '54 kWh = 54 000 Wh.'],
        pieges: [[54 / 217, '54 kWh = 54 000 Wh.']] } },
    { titre: 'Mission Zoé', focus: [],
      texte: <>Construisez la batterie de la Zoé : au moins 54 kWh, au plus 217 kg de cellules, et une tension entre 340 et 420 V.
        Quelles cellules le permettent ? (Indice : il en faut des milliers…)</>,
      tache: { type: 'action', ok: zoeOk, consigne: zoeOk ? null : `Actuel : ${fmt(bat.U, 0)} V ; ${fmt(bat.E / 1000, 1)} kWh ; ${fmt(bat.m / 1000, 1)} kg (${bat.n} cellules)` } },
    { titre: 'Même nom, chimies différentes', focus: [],
      texte: <>Les cellules <strong>NMC</strong> et <strong>LFP</strong> sont toutes deux appelées « lithium-ion ». Dans le choix de cellules, essayez la LFP
        (phosphate de fer lithié) et le sodium-ion (Na-ion) : comparez leurs tensions, leurs densités d'énergie (graphique) et leurs durées
        de vie (sous le choix de cellule).</>,
      tache: { type: 'qcm', q: 'Qu’est-ce qui distingue une cellule LFP d’une cellule NMC ?',
        options: ['Le matériau de l’électrode positive, donc la tension et la densité d’énergie', 'La LFP ne contient pas de lithium', 'Rien : ce sont les mêmes cellules'], bonne: 0,
        indice: 'Comparez les tensions et les densités d’énergie affichées pour les deux cellules.',
        expl: `La LFP a une tension nominale plus basse (3,2 V contre 3,7 V) et stocke moins d'énergie par kilogramme (${Wh_kg(whKg('lfp'))} Wh/kg contre ${Wh_kg(whKg('lihd'))} pour une NMC haute densité), mais elle est plus sûre, sans cobalt, et supporte bien plus de cycles de charge.` } },
    { titre: 'Une batterie de 12 V', focus: [],
      texte: <>Une voiture thermique a une batterie de 12 V, rechargée par l'alternateur sous <strong>14,4 V</strong> au maximum. Chaque cellule
        a une tension nominale (3,2 V pour la LFP) et une tension de fin de charge (3,6 V pour la LFP, 4,2 V pour une NMC).
        Les cellules sont en série : les tensions s'additionnent.</>,
      tache: { type: 'num', q: 'Combien de cellules LFP en série pour une tension nominale proche de 12 V ?', unite: 'cellules', vrai: 4, tol: 0,
        carnet: false,
        indice: ['Les tensions des cellules en série s’additionnent : n × 3,2 V.', 'Cherchez n pour que n × 3,2 V soit proche de 12 V.'],
        pieges: [[3, 'Avec 3 cellules, on n’obtient que 9,6 V.'], [5, 'Avec 5 cellules, la tension de fin de charge dépasserait 14,4 V (5 × 3,6 = 18 V).']],
        expl: '4 × 3,2 = 12,8 V nominaux, et 4 × 3,6 = 14,4 V en fin de charge : exactement la tension de l’alternateur. Avec des cellules NMC, 4 en série feraient 16,8 V en fin de charge : trop.' } },
    { titre: 'Mission batterie de voiture', focus: [],
      texte: <>Remplacez la batterie au plomb d'une voiture : <strong>11,5 à 13,5 V</strong> nominaux, tension de fin de charge d'au plus
        <strong> 14,4 V</strong>, au moins <strong>500 Wh</strong>, au plus <strong>6 kg</strong>, avec des cellules rechargeables.
        La tension de fin de charge est apparue dans les caractéristiques.</>,
      tache: { type: 'action', ok: v12Ok, consigne: v12Ok ? null : `Actuel : ${fmt(bat.U, 1)} V (fin de charge ${bat.Umax > 0 ? `${fmt(bat.Umax, 1)} V` : 'sans objet : pile non rechargeable'}) ; ${fmt(bat.E, 0)} Wh ; ${masseTxt(bat.m)}` } },
    { titre: 'Combien coûte le kWh stocké ?', focus: [],
      texte: <>Une batterie LFP coûte environ <strong>184 €/kWh</strong> de capacité et supporte environ <strong>3000 cycles</strong> complets de charge et de décharge.
        Chaque cycle fait passer 1 kWh de plus dans la batterie. On suppose ici des cycles complets et on néglige le rendement et le vieillissement dans le temps.</>,
      tache: { type: 'num', q: 'Coût du kWh stocké = prix / nombre de cycles', unite: '€/kWh', vrai: 184 / 3000, tol: 0.05, carnet: false,
        indice: 'Chaque cycle stocke 1 kWh de plus : divisez le prix au kWh par le nombre de cycles.',
        affiche: v => fmt(v, 2),
        pieges: [[184 * 3000, 'C’est le prix divisé par le nombre de cycles.']],
        expl: 'Environ 0,06 €. Pour comparer : NMC 0,11 € (114 €/kWh, 1000 cycles), plomb 0,28 € (221 €/kWh, 800 cycles), Na-ion 0,03 € (113 €/kWh, 4000 cycles). Le coût du kWh stocké dépend fortement du nombre de cycles de charge possibles : la technologie la moins chère à l’achat n’est pas toujours la moins chère à l’usage. Données indicatives (CEA-Liten / INES).' } },
    { titre: 'Le bilan', focus: [],
      texte: <>En série, les tensions s'additionnent ; en parallèle, les capacités s'additionnent ; l'énergie E = U × Q et la densité d'énergie (Wh/kg) décident de ce qui est possible.
        Seules les meilleures cellules actuelles (250 Wh/kg) permettent la mission Zoé. Avec du plomb, la même masse ne ferait
        que {fmt(Math.round(kmZoe('plomb') / 10) * 10, 0)} km… et avec des patates, {fmt(Math.round(kmZoe('patate') / 5) * 5, 0)} km ! Les cellules LFP et Na-ion, moins denses, trouvent leur place
        là où la durée de vie, la sécurité ou le coût comptent plus que la masse. Explorez librement ou relevez le défi.</>, tache: null },
  ];
  const et = atelier === 1 ? ETAPES1[Math.min(e1, ETAPES1.length - 1)] : ETAPES2[Math.min(e2, ETAPES2.length - 1)];
  const hl = id => enGuide && et.focus.includes(id);

  // ════════════════ SCHÉMA DE LA BATTERIE ════════════════
  // Chaque électrode est faite de billes de matière active baignées d'électrolyte.
  // Graphite : feuillets de carbone (hexagones C6) ; oxyde NMC : feuillets MO2. Les ions Li+ se rangent entre les
  // feuillets, comme sur des étagères, et chacun est accompagné d'un électron (électroneutralité de la bille).
  // 1 bille (9 places) par ampère-heure de capacité : plus de capacité, c'est plus de matière active
  const POS_BILLES = [[114, 126], [184, 140], [114, 196], [188, 216], [116, 264]];
  const RB = 32;
  const nBilles = Math.ceil(Qcap - 1e-9);
  const billesNeg = POS_BILLES.slice(0, nBilles);
  const billesPos = billesNeg.map(([x, y]) => [640 - x, y]);
  const sitesDe = billes => billes.flatMap(([x, y]) => [-14, 0, 14].flatMap(dy => [-13, 0, 13].map(dx => [x + dx, y + dy])));
  const N = Math.round(Qcap * 9);                         // nombre d'ions Li+ qui font l'aller-retour
  const sNeg = sitesDe(billesNeg).slice(0, N), sPos = sitesDe(billesPos).slice(0, N);
  const nNeg = Math.round(etat.soc * N);
  const enCours = marche && I > 0 && !(sens === 'decharge' && vide) && !(sens === 'charge' && pleine);
  const nTransit = Math.min(8, Math.max(1, Math.round(I * 1.3)));      // plus de courant : plus d'ions en route…
  const dureeTransit = 4 / (0.6 + I / 2);                            // … et qui vont plus vite
  const nElec = Math.min(18, Math.max(3, Math.round(I * 3)));
  const dureeElec = 5 / (0.6 + I / 2);
  const fluxDroite = sens === 'decharge';
  const cheminFil = 'M 69 96 L 69 44 L 571 44 L 571 96';
  const eclat = sens === 'decharge' && enCours ? Math.min(1, (U1 * I) / 15) : 0;
  const hexa = (cx, cy, r) => Array.from({ length: 6 }, (_, k) => {
    const a = Math.PI / 3 * k + Math.PI / 6;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  const bille = (x, y, k, graphite) => (
    <g key={`b${graphite ? 'g' : 'o'}${k}`}>
      <clipPath id={`clip${graphite ? 'g' : 'o'}${k}`}><circle cx={x} cy={y} r={RB}/></clipPath>
      <circle cx={x} cy={y} r={RB} fill={graphite ? '#f3f4f6' : '#fff7ed'} stroke={TXT} strokeWidth="2"/>
      <g clipPath={`url(#clip${graphite ? 'g' : 'o'}${k})`}>
        {[-21, -7, 7, 21].map(dy => graphite
          ? Array.from({ length: 9 }, (_, i) => (
            <polygon key={`${dy}-${i}`} points={hexa(x - RB + i * 8.5, y + dy, 4.2)} fill="none" stroke="#6b7280" strokeWidth="1"/>))
          : <rect key={dy} x={x - RB} y={y + dy - 3} width={2 * RB} height="6" fill="#c4b5fd" stroke="#7c3aed" strokeWidth="0.8"/>)}
      </g>
    </g>
  );
  const ionLi = (x, y, cle, avecElectron) => (
    <g key={cle}>
      <circle cx={x} cy={y} r="6.5" fill={COUL.li}/>
      <text x={x} y={y + 3.5} fontSize="10" fill="white" textAnchor="middle" fontWeight="700">+</text>
      {avecElectron && <circle cx={x + 7} cy={y - 5} r="3" fill={COUL.elec} stroke="#065f46" strokeWidth="0.6"/>}
    </g>
  );
  const ionsLibres = [[262, 118], [298, 214], [350, 136], [372, 262], [248, 282], [392, 178], [324, 280], [150, 290], [490, 290]];
  const anions = [[278, 160], [340, 104], [356, 214], [262, 236], [150, 100], [86, 160], [150, 238], [490, 100], [554, 160], [490, 238], [300, 132], [384, 238], [86, 290], [554, 290]];
  const schemaBatterie = (
    <svg viewBox="0 0 640 330" role="img" aria-label="Cellule lithium-ion en charge ou en décharge" className="es-schema" style={{ borderRadius: 8, border: `1px solid #cbd5e1` }}>
      <DefsEnergie/>
      <defs>
        <linearGradient id="st-cu" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#e9a46a"/><stop offset="0.5" stopColor="#c2410c"/><stop offset="1" stopColor="#9a3412"/></linearGradient>
        <linearGradient id="st-al" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#f1f5f9"/><stop offset="0.5" stopColor="#a8b3c2"/><stop offset="1" stopColor="#7b8aa0"/></linearGradient>
        <linearGradient id="st-elec" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#eaf6ff"/><stop offset="1" stopColor="#bfe0f7"/></linearGradient>
        <radialGradient id="st-lueur"><stop offset="0" stopColor="#fde047" stopOpacity="0.85"/><stop offset="1" stopColor="#fde047" stopOpacity="0"/></radialGradient>
      </defs>
      <FondLabo W={640} H={330} ySol={326}/>
      <rect x="0" y="0" width="640" height="330" fill="url(#ee-mur)"/>
      {/* circuit extérieur */}
      <path d={cheminFil} fill="none" stroke="#334155" strokeWidth="3.5" strokeLinejoin="round"/>
      <path d={cheminFil} fill="none" stroke="#94a3b8" strokeWidth="1.2" strokeLinejoin="round"/>
      {sens === 'decharge' ? (
        <g>
          <circle cx="320" cy="36" r="34" fill="url(#st-lueur)" opacity={0.9 * eclat}/>
          <rect x="311" y="48" width="18" height="12" rx="3" fill="url(#ee-metal-h)" stroke="#475569" strokeWidth="1.5"/>
          <circle cx="320" cy="36" r="16" fill="#fde047" opacity={0.25 + 0.75 * eclat} stroke="#a16207" strokeWidth="2"/>
          <text x="346" y="30" fontSize="15" fontWeight="700" fill={TXT} stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">lampe</text>
        </g>
      ) : (
        <g>
          <rect x="286" y="22" width="68" height="38" rx="8" fill="url(#ee-vert)" stroke="#14532d" strokeWidth="2"/>
          <rect x="292" y="27" width="56" height="12" rx="4" fill="#fff" opacity="0.4"/>
          <text x="320" y="51" fontSize="14" fontWeight="700" fill="#052e16" textAnchor="middle">chargeur</text>
        </g>
      )}
      {enCours && Array.from({ length: nElec }, (_, k) => (
        <circle key={`e${k}-${nElec}`} r="4" fill={COUL.elec} stroke="#065f46">
          <animateMotion dur={`${dureeElec.toFixed(2)}s`} begin={`${(-k * dureeElec / nElec).toFixed(2)}s`} repeatCount="indefinite" path={cheminFil}
            keyPoints={fluxDroite ? '0;1' : '1;0'} keyTimes="0;1" calcMode="linear"/>
        </circle>
      ))}
      {/* électrolyte : il remplit tout l'espace entre les billes, jusqu'aux collecteurs */}
      <Ombre cx={320} cy={304} rx={290} ry={6}/>
      <rect x="56" y="86" width="528" height="220" rx="10" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2.5"/>
      <rect x="76" y="92" width="488" height="208" fill="url(#st-elec)"/>
      <rect x="312" y="92" width="16" height="208" fill="#cbd5e1" opacity="0.85"/>
      {Array.from({ length: 13 }, (_, k) => <circle key={k} cx="320" cy={100 + k * 16} r="2.2" fill="white"/>)}
      {/* collecteurs */}
      <rect x="62" y="92" width="14" height="208" fill="url(#st-cu)"/>
      <rect x="564" y="92" width="14" height="208" fill="url(#st-al)"/>
      <text x="38" y="200" fontSize="26" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">−</text>
      <text x="604" y="200" fontSize="26" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">+</text>
      <text x="38" y="222" fontSize="13" fill={TXT2} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">Cu</text>
      <text x="604" y="222" fontSize="13" fill={TXT2} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">Al</text>
      {/* liant conducteur entre billes et collecteurs */}
      {billesNeg.map(([x, y], k) => {
        const [x2, y2] = k === 0 || k === 2 || k === 4 ? [76, y] : billesNeg[k - 1];
        return <g key={`li${k}`}>
          <line x1={x} y1={y} x2={x2} y2={y2} stroke={TXT} strokeWidth="3"/>
          <line x1={640 - x} y1={y} x2={640 - x2} y2={y2} stroke={TXT} strokeWidth="3"/>
        </g>;
      })}
      {billesNeg.map(([x, y], k) => bille(x, y, k, true))}
      {billesPos.map(([x, y], k) => bille(x, y, k, false))}
      {/* anions et ions Li+ libres de l'électrolyte (autant de + que de −) */}
      {anions.map(([x, y], k) => (
        <g key={`a${k}`}><circle cx={x} cy={y} r="7" fill={COUL.anion}/><text x={x} y={y + 3.5} fontSize="10" fill="white" textAnchor="middle" fontWeight="700">−</text></g>
      ))}
      {ionsLibres.map(([x, y], k) => ionLi(x, y, `l${k}`, false))}
      {/* ions Li+ rangés dans les feuillets, chacun avec son électron */}
      {sNeg.slice(0, nNeg).map(([x, y], k) => ionLi(x, y, `n${k}`, true))}
      {sPos.slice(0, N - nNeg).map(([x, y], k) => ionLi(x, y, `p${k}`, true))}
      {/* ions en transit à travers l'électrolyte et le séparateur */}
      {enCours && Array.from({ length: nTransit }, (_, k) => {
        const y = 112 + ((k * 37) % 176);
        return (
          <g key={`t${k}-${nTransit}-${sens}`}>
            <animateTransform attributeName="transform" type="translate" from={`${fluxDroite ? 226 : 414} 0`} to={`${fluxDroite ? 414 : 226} 0`}
              dur={`${dureeTransit.toFixed(2)}s`} begin={`${(-k * dureeTransit / nTransit).toFixed(2)}s`} repeatCount="indefinite"/>
            <circle cx="0" cy={y} r="6.5" fill={COUL.li} stroke="white" strokeWidth="1.5"/>
            <text x="0" y={y + 3.5} fontSize="10" fill="white" textAnchor="middle" fontWeight="700">+</text>
          </g>
        );
      })}
      <text x="160" y="323" fontSize="14" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">particules de graphite (−)</text>
      <text x="320" y="323" fontSize="13" fontWeight="700" fill={TXT2} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">séparateur</text>
      <text x="482" y="323" fontSize="14" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">particules d'oxyde NMC (+)</text>
      {/* jauge de charge, comme sur un téléphone */}
      {(() => {
        const pc = Math.round(etat.soc * 100);
        const c = pc > 50 ? '#16a34a' : pc > 20 ? '#f59e0b' : '#dc2626';
        return (
          <g transform="translate(92 6)">
            <rect x="0" y="0" width="84" height="30" rx="6" fill="url(#ee-metal)" stroke="#334155" strokeWidth="2.5"/>
            <rect x="84" y="9" width="6" height="12" rx="2" fill="#334155"/>
            <rect x="3.5" y="3.5" width={77 * etat.soc} height="23" rx="3.5" fill={c}/>
            <text x="42" y="21" fontSize="15" fontWeight="800" fill={TXT} textAnchor="middle"
              stroke="white" strokeWidth="3" paintOrder="stroke">{pc} %</text>
            {sens === 'charge' && enCours && <PicSvg n="bolt" x="97" y="6" t="20" color="#ca8a04"/>}
          </g>
        );
      })()}
      {/* légende */}
      <g transform="translate(410 12)">
        <circle cx="0" cy="0" r="6" fill={COUL.li}/><text x="10" y="5" fontSize="13.5" fill={TXT} stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">ion Li⁺</text>
        <circle cx="72" cy="0" r="3.5" fill={COUL.elec}/><text x="80" y="5" fontSize="13.5" fill={TXT} stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">électron</text>
        <circle cx="152" cy="0" r="6" fill={COUL.anion}/><text x="162" y="5" fontSize="13.5" fill={TXT} stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">anion</text>
      </g>
      <Cadre actif={hl('neg')} x={58} y={88} w={196} h={216}/>
      <Cadre actif={hl('pos')} x={386} y={88} w={196} h={216}/>
      <Cadre actif={hl('sep')} x={290} y={88} w={60} h={216}/>
      <Cadre actif={hl('lampe')} x={276} y={10} w={96} h={56}/>
    </svg>
  );
  // Demi-équations : le sens de lecture et les noms anode / cathode dépendent du régime ; les signes + et − non.
  const enDecharge = sens === 'decharge';
  const carteEq = (titre, eq, sensDroite, role, c) => (
    <div style={{ flex: '1 1 240px', background: 'white', border: `1.5px solid ${c}`, borderRadius: 8, padding: '8px 10px' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: c, marginBottom: 4 }}>{titre}</div>
      <div style={{ fontSize: 15.5, fontFamily: 'serif', color: TXT, whiteSpace: 'nowrap' }}>{eq}</div>
      <div style={{ fontSize: 13, color: TXT, marginTop: 4 }}>
        En {enDecharge ? 'décharge' : 'charge'} : sens <strong>{sensDroite ? '→' : '←'}</strong>, {role}
      </div>
    </div>
  );
  const equations = (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
      {carteEq('Électrode négative (graphite)', <>Li<sup>+</sup> + C<sub>6</sub> + e<sup>−</sup> ⇄ LiC<sub>6</sub></>, !enDecharge,
        enDecharge ? <><strong>oxydation</strong> : elle joue le rôle d'<strong>anode</strong></> : <><strong>réduction</strong> : elle joue le rôle de <strong>cathode</strong></>, COUL.neg)}
      {carteEq('Électrode positive (oxyde NMC)', <>Li<sup>+</sup> + MO<sub>2</sub> + e<sup>−</sup> ⇄ LiMO<sub>2</sub></>, enDecharge,
        enDecharge ? <><strong>réduction</strong> : elle joue le rôle de <strong>cathode</strong></> : <><strong>oxydation</strong> : elle joue le rôle d'<strong>anode</strong></>, '#7c3aed')}
      <div style={{ flexBasis: '100%', fontSize: 12, color: TXT2 }}>
        M = nickel, manganèse, cobalt (écritures simplifiées). Les bornes + et − ne changent jamais ; les noms anode et cathode, si.
      </div>
    </div>
  );

  // ════════════════ SCHÉMA DE L'ASSEMBLAGE ════════════════
  const schemaAssemblage = (() => {
    const lignes = Math.min(nP, 6), cols = Math.min(nS, 10);
    const w = Math.min(cols <= 4 ? 112 : 44, 520 / cols - 10), h = lignes <= 3 ? 52 : 22;   // plus grandes quand il y en a peu
    const x0 = 320 - (cols * (w + 10)) / 2, y0 = 140 - (lignes * (h + 8)) / 2;
    return (
      <svg viewBox="0 0 640 300" role="img" aria-label="Assemblage de cellules en série et en parallèle" className="es-schema" style={{ borderRadius: 8, border: `1px solid #cbd5e1` }}>
        <DefsEnergie/>
        <FondLabo W={640} H={300} ySol={246}/>
        <text x="320" y="26" fontSize="17" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">
          {nS} en série × {nP} en parallèle = {bat.n} cellule{bat.n > 1 ? 's' : ''} « {cel.nom} »
        </text>
        <line x1={x0 - 20} y1={y0 - 4} x2={x0 - 20} y2={y0 + lignes * (h + 8) - 8} stroke={TXT} strokeWidth="2"/>
        <line x1={x0 + cols * (w + 10) + 10} y1={y0 - 4} x2={x0 + cols * (w + 10) + 10} y2={y0 + lignes * (h + 8) - 8} stroke={TXT} strokeWidth="2"/>
        {Array.from({ length: lignes }, (_, l) => (
          <g key={l}>
            <line x1={x0 - 20} y1={y0 + l * (h + 8) + h / 2} x2={x0 + cols * (w + 10) + 10} y2={y0 + l * (h + 8) + h / 2} stroke={TXT} strokeWidth="1.5"/>
            {Array.from({ length: cols }, (_, c) => (
              <g key={c}>
                {cel.id === 'patate' ? (() => {
                  // une vraie patate, avec ses deux électrodes plantées dedans
                  const px = x0 + c * (w + 10), py = y0 + l * (h + 8);
                  return <g>
                    <path d={`M ${px + 3} ${py + h * 0.55} C ${px} ${py + 2}, ${px + w * 0.45} ${py - 2}, ${px + w * 0.62} ${py + 3} C ${px + w * 0.85} ${py + 1}, ${px + w + 2} ${py + h * 0.35}, ${px + w - 1} ${py + h * 0.62} C ${px + w - 3} ${py + h + 2}, ${px + w * 0.35} ${py + h + 3}, ${px + 3} ${py + h * 0.55} Z`}
                      fill="#c8a165" stroke="#7c5a2e" strokeWidth="1.5"/>
                    <circle cx={px + w * 0.3} cy={py + h * 0.4} r="1.3" fill="#7c5a2e"/><circle cx={px + w * 0.7} cy={py + h * 0.62} r="1.2" fill="#7c5a2e"/>
                    <line x1={px + w * 0.2} y1={py - 3} x2={px + w * 0.2} y2={py + h * 0.5} stroke="#9ca3af" strokeWidth="2.5"/>
                    <line x1={px + w * 0.8} y1={py - 3} x2={px + w * 0.8} y2={py + h * 0.5} stroke="#b45309" strokeWidth="2.5"/>
                  </g>;
                })() : <rect x={x0 + c * (w + 10)} y={y0 + l * (h + 8)} width={w} height={h} rx="5" fill={cel.c} stroke={TXT} strokeWidth="1.5"/>}
                {cel.id !== 'patate' && <g><rect x={x0 + c * (w + 10) + 2} y={y0 + l * (h + 8) + 2} width={w - 4} height={Math.max(4, h * 0.3)} rx="3" fill="#fff" opacity="0.28"/><rect x={x0 + c * (w + 10) + w - 1} y={y0 + l * (h + 8) + h * 0.3} width="4" height={h * 0.4} rx="1.5" fill="#475569"/></g>}
                <text x={x0 + c * (w + 10) + w / 2} y={y0 + l * (h + 8) + h / 2 + 4} fontSize={h > 25 ? 16 : 11} fill={cel.id === 'patate' ? '#3f2a12' : 'white'} textAnchor="middle" fontWeight="700">{fmt(cel.U, 1)} V</text>
              </g>
            ))}
          </g>
        ))}
        {(nS > 10 || nP > 6) && <text x="320" y="246" fontSize="13" fill={TXT2} textAnchor="middle">
          (dessin limité à 10 × 6 cellules)</text>}
        <text x={x0 - 26} y={y0 + lignes * (h + 8) / 2} fontSize="20" fontWeight="700" fill={TXT} textAnchor="end">−</text>
        <text x={x0 + cols * (w + 10) + 16} y={y0 + lignes * (h + 8) / 2} fontSize="20" fontWeight="700" fill={TXT}>+</text>
        <g>
          {[[`U = ${fmt(bat.U, bat.U >= 100 ? 0 : 1)} V`, '#2563eb'], [`Q = ${fmt(bat.Q, 2)} Ah`, '#16a34a'],
            ...(rev2.energie ? [[`E = ${bat.E >= 1000 ? `${fmt(bat.E / 1000, 1)} kWh` : `${fmt(bat.E, 1)} Wh`}`, '#ea580c']] : []),
            [`m = ${bat.m >= 1000 ? `${fmt(bat.m / 1000, 2)} kg` : `${fmt(bat.m, 0)} g`}`, TXT]].map(([t, c], k) => (
            <g key={k}>
              <rect x={14 + k * 156} y="256" width="148" height="30" rx="6" fill="url(#ee-ecran)" stroke="#475569" strokeWidth="2"/>
              <text x={88 + k * 156} y="277" fontSize="15" fill="white" textAnchor="middle" fontFamily="monospace" fontWeight="700">{t}</text>
              <rect x={14 + k * 156} y="256" width="6" height="30" fill={c}/>
            </g>
          ))}
        </g>
      </svg>
    );
  })();

  // ════════════════ GRAPHIQUES ════════════════
  const ptsOcv = Array.from({ length: 51 }, (_, k) => [k * 2, ocv(k / 50)]);
  const grapheBatterie = (
    <Graphe xMax={100} yMax={4.5} xLabel="État de charge (%)" yLabel="Tension de la cellule (V)"
      courbes={[{ pts: ptsOcv, color: '#2563eb', label: 'U en circuit ouvert' }]}
      points={[{ x: etat.soc * 100, y: U1, color: TXT, fill: '#fde047', r: 6.5 }]}/>
  );
  const grapheDensites = (
    <Graphe xMax={1} yMax={300} xLabel="Type de cellule" yLabel="Densité d'énergie (Wh/kg)"
      barres={CELLULES.map(c => ({ label: c.court,
        val: c.U * c.Q / (c.m / 1000), etiquette: Wh_kg(c.U * c.Q / (c.m / 1000)), color: c.c, fort: c.id === celId }))}/>
  );
  const blocGraphe = (atelier === 1 ? rev1.graphe : rev2.energie) && (
    <div style={box} data-apparait={atelier === 1 ? '7' : undefined}>
      <div style={titreBox}>{atelier === 1 ? 'Tension et état de charge' : 'Densité d’énergie des cellules'}</div>
      {atelier === 1 ? grapheBatterie : grapheDensites}
      <div style={{ fontSize: 13, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>
        {atelier === 1 ? <>Point jaune : la cellule en ce moment. En décharge, la tension mesurée est un peu plus basse que la tension en circuit ouvert
          (résistance interne) ; en charge, un peu plus haute.</>
          : <>Densités calculées avec les valeurs du tableau de l'atelier (E = U × Q, divisée par la masse). Cellule choisie en foncé.</>}
      </div>
    </div>
  );

  // ════════════════ VOLETS ════════════════
  const commandes1 = (
    <>
      {!rev1.commandes && <div style={{ fontSize: 13, color: TXT2 }}>Les commandes apparaîtront au fil du parcours.</div>}
      {rev1.commandes && <>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
          <button onClick={() => changerSens('decharge')} style={petitBtn(sens === 'decharge', '#ca8a04')}><Emo e="💡"/> Lampe (décharge)</button>
          {rev1.chargeur && <button onClick={() => changerSens('charge')} style={petitBtn(sens === 'charge', '#16a34a')}><Emo e="🔌"/> Chargeur (charge)</button>}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
          <button onClick={lancer} disabled={bloque} style={{ ...btn(!bloque, marche ? '#d97706' : '#2563eb'), opacity: bloque ? 0.5 : 1 }}>
            {marche ? <><Emo e="⏸"/> Pause</> : sens === 'decharge' ? <><Emo e="▶"/> Lancer la décharge</> : <><Emo e="▶"/> Lancer la charge</>}</button>
        </div>
        {bloque && <div style={{ fontSize: 13, color: '#b45309', marginBottom: 8 }}>
          {sens === 'decharge' ? 'La cellule est vide : il n’y a plus de lithium dans le graphite. Passez en charge.'
            : 'La cellule est pleine : tout le lithium est rangé dans le graphite. Passez en décharge.'}</div>}
        {enGuide ? <>
        <div style={{ fontSize: 12.5, color: TXT2, fontWeight: 700, marginBottom: 3 }}>Vitesse du temps</div>
        <div style={{ display: 'flex', gap: 5, marginBottom: 8 }}>
          {[60, 300, 1200].map(v => <button key={v} onClick={() => setVitesse(v)} style={petitBtn(vitesse === v, '#334155')}>× {v}</button>)}
        </div></> : menuS('Vitesse du temps (1 s réelle = … s simulées)', vitesse, v => setVitesse(+v), [60, 300, 1200].map(v => [v, `× ${v}`]))}
      </>}
      {rev1.reglages && <>
        {curseur('Capacité de la cellule (quantité de lithium)', Qcap, v => { setQcap(v); }, 1, 5, 0.5, 'Ah', 1)}
        {curseur('Intensité du courant', I, setI, 0.5, 6, 0.5, 'A', 1)}
      </>}
    </>
  );
  const mesures1 = (
    <>
      {ligne('État de charge', `${fmt(etat.soc * 100, 0)} %`, '#2563eb', 's')}
      {ligne('Tension de la cellule', `${fmt(U1, 2)} V`, '#2563eb', 'u')}
      {ligne('Intensité', marche ? `${fmt(I, 1)} A` : '0 A', COUL.elec, 'i')}
      {ligne('Durée écoulée', `${fmt(etat.t / 60, 0)} min`, TXT, 't')}
      {mode === 'explore' && <>
        {ligne('Énergie rendue à la lampe', `${fmt(etat.E, 2)} Wh`, '#ea580c', 'e')}
        {ligne(<>Énergie stockée (U<sub>nominale</sub> × Q)</>, `${fmt(E37, 1)} Wh`, '#ea580c', 'es')}
        {ligne('Masse de la cellule', `${fmt(masse1, 0)} g`, TXT, 'm')}
        {ligne('Densité d’énergie', `${fmt(E37 / (masse1 / 1000), 0)} Wh/kg`, '#7c3aed', 'd')}
        {ligne(<>Lithium échangé n = Q × 3600 / F</>, `${sci(Qcap * 3600 / ST_F)} mol`, '#2563eb', 'n')}
      </>}
    </>
  );
  const assemblage = (
    <>
      {!rev2.assemblage && <div style={{ fontSize: 13, color: TXT2 }}>L'assemblage apparaîtra au fil du parcours.</div>}
      {rev2.assemblage && <>
        {enGuide ? <>
        <div style={{ fontSize: 13.5, color: TXT2, fontWeight: 700, marginBottom: 4 }}>Type de cellule</div>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
          {CELLULES.map(c => <button key={c.id} onClick={() => setCelId(c.id)} style={petitBtn(celId === c.id, c.c)}>{c.nom}</button>)}
        </div></> : menuS('Type de cellule', celId, setCelId, CELLULES.map(c => [c.id, c.nom]))}
        <div style={{ fontSize: 12.5, color: TXT2, marginBottom: 8 }}>
          Une cellule : {fmt(cel.U, 2)} V ; {fmt(cel.Q, 2)} Ah ; {fmt(cel.m, 1)} g{cel.note ? ` (${cel.note})` : ''}.
          {cel.cycles && <> Durée de vie : environ {fmt(cel.cycles, 0)} cycles ; prix : environ {fmt(cel.prix, 0)} €/kWh (valeurs indicatives).</>}
        </div>
        {compteur('Cellules en série', nS, setNS, 200)}
        {compteur('Branches en parallèle', nP, setNP, 200)}
      </>}
    </>
  );
  const resultats2 = (
    <>
      {ligne(<>Tension U = n<sub>série</sub> × U<sub>cellule</sub></>, `${fmt(bat.U, 2)} V`, '#2563eb', 'u')}
      {ligne(<>Capacité Q = n<sub>parallèle</sub> × Q<sub>cellule</sub></>, `${fmt(bat.Q, 2)} Ah`, '#16a34a', 'q')}
      {rev2.energie && ligne('Énergie E = U × Q', bat.E >= 1000 ? `${fmt(bat.E / 1000, 2)} kWh` : `${fmt(bat.E, 2)} Wh`, '#ea580c', 'e')}
      {ligne('Masse', bat.m >= 1000 ? `${fmt(bat.m / 1000, 2)} kg` : `${fmt(bat.m, 0)} g`, TXT, 'm')}
      {rev2.energie && ligne('Densité d’énergie', `${fmt(bat.dens, 0)} Wh/kg`, '#7c3aed', 'd')}
      {rev2.umax && cel.rech && ligne(<>Tension de fin de charge U<sub>max</sub></>, `${fmt(bat.Umax, 1)} V`, '#b45309', 'um')}
    </>
  );
  const missions = (
    <>
      {enGuide ? <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
        {MISSIONS.map(x => <button key={x.id} onClick={() => setMissionId(x.id)} style={petitBtn(missionId === x.id, '#0ea5e9')}>{x.nom}</button>)}
      </div> : menuS('Mission', missionId, setMissionId, MISSIONS.map(x => [x.id, x.nom]))}
      <div style={{ fontSize: 14, color: TXT, lineHeight: 1.5 }}><strong>{mission.nom}</strong> : {mission.texte}.</div>
      <div style={{ fontSize: 15, fontWeight: 700, marginTop: 6, color: mission.ok(bat) ? '#15803d' : '#b91c1c' }}>
        {mission.ok(bat) ? <><Emo e="✅"/> Mission réussie !</> : <><Emo e="❌"/> Pas encore</>}
      </div>
      {mission.ok(bat) && (() => {
        const autres = solutionsMission(mission, 8).filter(b => !(b.cel.id === cel.id && b.s === nS && b.p === nP)).slice(0, 3);
        return autres.length > 0 && <div style={{ fontSize: 13, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>
          Il n'y a pas qu'une seule bonne réponse. D'autres assemblages conviennent aussi, par exemple :{' '}
          {autres.map((b, k) => <span key={k}>{k > 0 && ' ; '}{b.s} en série × {b.p} en parallèle de « {b.cel.nom} » ({b.m >= 1000 ? `${fmt(b.m / 1000, 1)} kg` : `${fmt(b.m, 0)} g`})</span>)}.
        </div>;
      })()}
    </>
  );

  // ════════════════ DÉFI ════════════════
  function nouveauDefi() {
    if (atelier === 1) {
      const q = [1.5, 2, 2.5, 3, 3.5, 4.5][Math.floor(Math.random() * 6)];
      const i = [0.5, 1, 1.5, 2, 2.5][Math.floor(Math.random() * 5)];
      const m = Math.round(q * 15 + (Math.random() * 10 - 5));
      setDefi({ q, i, m, reps: {}, verifie: false });
    } else {
      setDefi({ mission: MISSIONS.slice(1)[Math.floor(Math.random() * (MISSIONS.length - 1))].id, valide: null });
    }
  }
  const qDefi1 = defi && atelier === 1 && defi.q ? [
    { id: 't', q: <>Une cellule de {fmt(defi.q, 1)} Ah débite {fmt(defi.i, 1)} A. Durée de la décharge</>, unite: 'h', vrai: defi.q / defi.i,
      pieges: [[defi.i / defi.q, 'C’est Q divisé par I : la capacité (Ah) sur l’intensité (A).']],
      indice: <>Une cellule de capacité Q (en Ah) qui débite un courant I (en A) dure t = Q / I : l’ampère-heure est déjà une unité « courant × heures ».</> },
    { id: 'e', q: 'Énergie stockée (tension nominale 3,7 V)', unite: 'Wh', vrai: 3.7 * defi.q,
      indice: <>E = U × Q, avec U = 3,7 V la tension nominale et Q la capacité en Ah : le résultat est directement en Wh.</> },
    { id: 'd', q: <>Densité d'énergie (masse {defi.m} g)</>, unite: 'Wh/kg', affiche: Wh_kg, vrai: 3.7 * defi.q / (defi.m / 1000),
      suit: () => lireNombre(defi.reps.e) / (defi.m / 1000),
      pieges: [[3.7 * defi.q / defi.m, 'La masse doit être en kilogrammes : divisez les grammes par 1000.']],
      indice: <>La densité d’énergie est l’énergie stockée par kilogramme : d = E / m, avec E la valeur de la question 2 et m en <strong>kg</strong> (1 g = 10⁻³ kg).</> },
    { id: 'n', q: 'Quantité de lithium échangée', unite: 'mol', vrai: defi.q * 3600 / ST_F,
      pieges: [[defi.q / ST_F, 'Convertissez d’abord la capacité en coulombs : 1 Ah = 3 600 C.']],
      indice: <>Convertissez la capacité en coulombs (1 Ah = 3 600 C), puis n(e⁻) = Q / F avec F = 96 485 C·mol⁻¹. Chaque ion Li⁺ échange un électron : n(Li) = n(e⁻).</> },
  ] : [];
  const justeD = q => {
    const x = lireNombre(defi.reps[q.id]);
    if (!isFinite(x)) return false;
    if (proche(x, q.vrai, 0.06)) return true;
    const c = q.suit ? q.suit() : NaN;   // enchaînement cohérent avec sa propre énergie arrondie
    return isFinite(c) && proche(x, c, 0.06);
  };   // 6 % : de quoi accepter un résultat final arrondi à 2 chiffres significatifs (jusqu'à 5 % d'écart)
  const piegeD = q => {
    const x = lireNombre(defi.reps[q.id]);
    if (!isFinite(x)) return 'Entrez une valeur numérique (la virgule est acceptée ; 4,5e-6 pour 4,5 × 10⁻⁶).';
    const pg = (q.pieges || []).find(([v]) => proche(x, v, 0.08));
    if (pg) return pg[1];
    const cs = q.suit ? q.suit() : NaN;
    if (isFinite(cs) && !proche(x, cs, 0.06)) return `Refaites le calcul avec votre énergie de la question 2 : cela donne ${valeurAttendue(cs)} ${q.unite}.`;
    if (proche(x, q.vrai * 1000, 0.06) || proche(x, q.vrai / 1000, 0.06)) return 'Facteur 1000 : vérifiez les unités.';
    return x < q.vrai ? 'Votre valeur est trop petite : relisez l’indice et vos conversions.' : 'Votre valeur est trop grande : relisez l’indice et vos conversions.';
  };
  const defiRelevé = !!defi && (atelier === 1
    ? !!defi.verifie && qDefi1.length > 0 && qDefi1.every(justeD)
    : !!defi.valide && defi.valide.ok && defi.valide.leger);
  useEffect(() => { if (defiRelevé) signalerDefi('defi-stockage'); }, [defiRelevé]);
  useEffect(() => { if (mode === 'defi') ouvrirDefi('defi-stockage'); }, [mode]);
  const missionDefi = defi && defi.mission ? MISSIONS.find(x => x.id === defi.mission) : null;
  const voletDefi = !defi ? null : atelier === 1 ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: TXT }}>Défi : caractériser une cellule Li-ion</div>
      <div style={{ fontSize: 12.5, color: TXT2, lineHeight: 1.5 }}>Les données ont 2 chiffres significatifs : gardez au moins 3 chiffres dans vos calculs intermédiaires et donnez le résultat final avec 2 chiffres significatifs.</div>
      {qDefi1.map((q, k) => {
        const ok = defi.verifie && justeD(q);
        return (
          <div key={q.id} style={{ borderLeft: `3px solid ${defi.verifie ? (ok ? '#16a34a' : '#dc2626') : BORDER}`, paddingLeft: 8 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: TXT, marginBottom: 4 }}>{k + 1}. {avecIndices(q.q)}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input value={defi.reps[q.id] || ''} placeholder="?" aria-label={`Réponse ${k + 1}`}
                onChange={x => { const v = x.target.value; setDefi(d => ({ ...d, verifie: false, reps: { ...d.reps, [q.id]: v } })); }}
                style={{ fontSize: 14, padding: '4px 8px', border: `1.5px solid ${BORDER}`, borderRadius: 6, width: 120 }}/>
              <span style={{ fontSize: 13, color: TXT2 }}>{q.unite}</span>
              {defi.verifie && <span>{ok ? <><Emo e="✅"/></> : <><Emo e="❌"/></>}</span>}
            </div>
            {defi.verifie && !ok && <div style={{ fontSize: 12.5, color: '#9a3412', background: '#fff7ed', border: '1px solid #fdba74', borderRadius: 6, padding: '4px 8px', marginTop: 4 }}>{piegeD(q)}</div>}
            {defi.verifie && !ok && <div style={{ fontSize: 12.5, color: TXT2, marginTop: 3 }}>Valeur attendue : {attendu2(q.vrai)} {q.unite}</div>}
            {!ok && q.indice && <IndiceDefi>{q.indice}</IndiceDefi>}
          </div>
        );
      })}
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={() => setDefi(d => ({ ...d, verifie: true }))} style={btn(true, '#16a34a')}><Emo e="✓"/> Vérifier</button>
        <button onClick={nouveauDefi} style={btn(false)}><Emo e="🔄"/> Nouvelle cellule</button>
      </div>
    </div>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 15, color: TXT, lineHeight: 1.6 }}>
        <strong>Défi : {missionDefi.nom}.</strong> Contraintes : {missionDefi.texte}. Trouvez une solution qui respecte tout,
        avec <strong>la batterie la plus légère possible</strong>.
      </div>
      {!(defi.valide && defi.valide.ok && defi.valide.leger) && <IndiceDefi>Pour s cellules en série et p branches en parallèle : U = s × U<sub>cellule</sub>, Q = p × Q<sub>cellule</sub>, E = U × Q et m = s × p × m<sub>cellule</sub>. Fixez d’abord s pour viser la tension demandée, puis p pour atteindre l’énergie, en cherchant la cellule qui a la meilleure énergie par gramme.</IndiceDefi>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button onClick={() => {
          const ok = missionDefi.ok(bat);
          const sols = solutionsMission(missionDefi, 4);
          const best = sols.length ? sols[0].m : Infinity;
          // à 2 % près, plusieurs solutions sont aussi bonnes l'une que l'autre
          setDefi(d => ({ ...d, valide: { ok, leger: ok && bat.m <= best * 1.02, best, sols } }));
        }} style={btn(true, '#16a34a')}><Emo e="✓"/> Valider</button>
        <button onClick={nouveauDefi} style={btn(false)}><Emo e="🔄"/> Nouvelle mission</button>
      </div>
      {defi.valide && <div style={{ fontSize: 14, lineHeight: 1.55, color: defi.valide.ok && defi.valide.leger ? '#15803d' : '#b91c1c' }}>
        {!defi.valide.ok ? <><Emo e="❌"/> Une contrainte n’est pas respectée.</>
          : defi.valide.leger ? ec(`✅ Parfait : c’est la solution la plus légère (${bat.m >= 1000 ? `${fmt(bat.m / 1000, 2)} kg` : `${fmt(bat.m, 0)} g`}) ! 🎉`)
            : ec(`⚠️ Contrat rempli, mais on peut faire plus léger (meilleure solution : ${defi.valide.best >= 1000 ? `${fmt(defi.valide.best / 1000, 2)} kg` : `${fmt(defi.valide.best, 0)} g`}).`)}
        {defi.valide.ok && defi.valide.sols && <div style={{ fontSize: 13, color: TXT2, marginTop: 4 }}>
          Les assemblages les plus légers : {defi.valide.sols.slice(0, 3).map((b, k) => <span key={k}>{k > 0 && ' ; '}{b.s} × {b.p} « {b.cel.nom} » ({b.m >= 1000 ? `${fmt(b.m / 1000, 2)} kg` : `${fmt(b.m, 0)} g`})</span>)}.
          Plusieurs solutions sont très proches : il n'y a pas qu'une seule bonne réponse.
        </div>}
      </div>}
    </div>
  );

  // ════════════════ MISE EN PAGE ════════════════
  function changerMode(m) { setMode(m); if (m === 'defi') nouveauDefi(); }
  function changerAtelier(a) { setAtelier(a); setDefi(null); }
  useEffect(() => { if (mode === 'defi' && !defi) nouveauDefi(); }, [mode, atelier, defi]);
  const finParcours = (
    <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {atelier === 1 && <button onClick={() => changerAtelier(2)} style={btn(true, '#7c3aed')}>Atelier 2 <Emo e="▶"/></button>}
      <button onClick={() => changerMode('explore')} style={btn(true, '#334155')}><Emo e="🔍"/> Explorer</button>
      <button onClick={() => changerMode('defi')} style={btn(true, '#0ea5e9')}><Emo e="🎯"/> Défi</button>
    </span>
  );
  return (
    <div style={{ ...cardStyle, textAlign: 'left' }}>
      <style>{`
        .st-l1 { display: grid; gap: 12px; margin-bottom: 12px; grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); }
        .st-l2 { display: grid; gap: 12px; align-items: start; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
        @media (max-width: 900px) { .st-l1 { grid-template-columns: minmax(0, 1fr); } }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button onClick={() => changerAtelier(1)} style={btn(atelier === 1, '#2563eb')}>Atelier 1 · Dans une cellule</button>
          <button onClick={() => changerAtelier(2)} style={btn(atelier === 2, '#7c3aed')}>Atelier 2 · Assembler une batterie</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button onClick={() => changerMode('guide')} style={btn(mode === 'guide', ORANGE_GUIDE)}><Emo e="🧭"/> Parcours guidé</button>
          <button onClick={() => changerMode('explore')} style={btn(mode === 'explore', '#334155')}><Emo e="🔍"/> Exploration libre</button>
          <button onClick={() => changerMode('defi')} style={btn(mode === 'defi', '#0ea5e9')}><Emo e="🎯"/> Défi</button>
          <BoutonFiche page="stockage" couleur="#2563eb" style={btn(false, '#ea580c')} />
        </div>
      </div>
      <div className="st-l1">
        <div style={box}>
          <div style={titreBox}>{atelier === 1 ? 'Une cellule lithium-ion' : 'Votre batterie'}</div>
          <div className="es-schema-cadre">{atelier === 1 ? schemaBatterie : schemaAssemblage}</div>
          <div className="es-schema-aide">↔ Faites glisser le schéma pour le voir en entier.</div>
          {atelier === 1 && rev1.equations && equations}
          <div style={{ fontSize: 13, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>
            {atelier === 1 ? <>Dans la cellule, les ions Li⁺ traversent l'électrolyte ; à l'extérieur, les électrons parcourent le circuit.
              {enGuide ? ' L’élément encadré en orange est celui dont parle l’étape en cours.' : ''}</>
              : <>Les cellules d'une même rangée sont en série ; les rangées sont en parallèle.</>}
          </div>
        </div>
        {enGuide ? (atelier === 1
          ? <CarteParcours key="s1" cle="es1-stockage-a1" etapes={ETAPES1} etat={guide1} setEtat={setGuide1} fin={finParcours}/>
          : <CarteParcours key="s2" cle="es1-stockage-a2" etapes={ETAPES2} etat={guide2} setEtat={setGuide2} fin={finParcours}/>)
          : mode === 'defi' ? <div style={box}>{voletDefi}</div> : blocGraphe}
      </div>
      <div className="st-l2">
        {mode !== 'explore' && blocGraphe}
        {atelier === 1 ? (
          <div data-apparait="2 5 8">
            {section('commandes', 'Commandes', commandes1)}
            {rev1.commandes && section('mesures', 'Mesures', mesures1)}
          </div>
        ) : (
          <>
            <div data-apparait="2">{section('assemblage', 'Assemblage', assemblage)}</div>
            {rev2.assemblage && <div>
              {section('mesures', 'Caractéristiques de la batterie', resultats2)}
              {mode !== 'defi' && rev2.missions && section('missions', 'Missions', missions)}
            </div>}
          </>
        )}
      </div>
    </div>
  );
}
