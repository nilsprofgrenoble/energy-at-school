import { useState, useEffect, useRef } from "react";
import { cardStyle, Graphe, fmt, sci, lireNombre, proche, CarteParcours, SelecteurParcours, Formule, FormuleEnLigne, Cadre, ORANGE_GUIDE, useEtatPersistant, avecIndices, IndiceDefi, valeurAttendue, arrondiSig, modeOuverture } from "../commun";
import { BoutonFiche } from "../fiches/Fiche";
import { signalerDefi, ouvrirDefi } from "../avancement";
import { Emo, Pic } from '../Pictos';

// ====================================================
// ENERGY@SCHOOL — ATELIER PRODUCTION 1
// Conduite forcée, turbine Pelton et alternateur
// Modèle calé sur la courbe de rendement de l'activité (P_hyd = 18 W)
// ====================================================

import { DefsEnergie, FondLabo, Ombre, Cadran } from "../Decor";
const PR_Q_REF = 6.7e-5;       // m³/s, débit de référence (robinet à 80 %)
const PR_P_REF = 2.69e5;       // Pa, pression correspondante (≈ 2,7 bar)
const PR_R_JET = 1.0e-3;       // m, rayon du jet (diamètre 2,0 mm)
const PR_R_ROUE = 0.040;       // m, rayon d'impact du jet sur la roue
const PR_P = 4;                // paires de pôles de l'alternateur
const PR_N0 = 87.5;            // tr/s, vitesse à vide au débit de référence
// Courbe « courant – tension » de l'alternateur au débit de référence,
// déduite de la courbe de rendement de l'activité (P = η × 18 W, I = P / U)
const PR_UI = [[0, 0.59], [1, 0.54], [1.9, 0.497], [3, 0.447], [4, 0.398], [4.8, 0.349],
  [5.6, 0.299], [6.2, 0.25], [6.9, 0.196], [7.4, 0.139], [8.7, 0]];
const PR_COURBE_REF = [[0, 0], [1, 3.0], [1.9, 5.25], [3, 7.45], [4, 8.85], [4.8, 9.3], [5.6, 9.3],
  [6.2, 8.6], [6.9, 7.5], [7.4, 5.7], [8.7, 0]];

function iRef(u) {
  for (let k = 0; k < PR_UI.length - 1; k++) {
    const [u0, i0] = PR_UI[k], [u1, i1] = PR_UI[k + 1];
    if (u <= u1) return i0 + (i1 - i0) * (u - u0) / (u1 - u0);
  }
  return 0;
}
// Courant au point de puissance maximale (sert à régler la loi de vitesse de la turbine)
const PR_I_OPT = (() => {
  let best = [0, 0];
  for (let u = 0; u <= 8.7; u += 0.01) { const p = u * iRef(u); if (p > best[0]) best = [p, iRef(u)]; }
  return best[1];
})();

// Point de fonctionnement pour une ouverture (s = Q / Q_ref) et une résistance R
function pointFonct(s, R) {
  if (s <= 0) return { U: 0, I: 0, n: 0 };
  let uRef;
  if (R === Infinity) uRef = 8.7;
  else if (R <= 0) uRef = 0;
  else {
    const Rref = s * R;                       // similitude : U ∝ s, I ∝ s²
    let lo = 0, hi = 8.7;
    for (let k = 0; k < 50; k++) {
      const m = (lo + hi) / 2, i = iRef(m);
      if (i <= 0 || m / i > Rref) hi = m; else lo = m;
    }
    uRef = (lo + hi) / 2;
  }
  const ir = iRef(uRef);
  const n = s * PR_N0 * (1 - ir / (2 * PR_I_OPT));   // la turbine ralentit quand on lui demande du couple
  return { U: s * uRef, I: s * s * ir, n: Math.max(0, n) };
}

const COUL = { eau: '#2563eb', meca: '#7c3aed', elec: '#dc2626', chaleur: '#ea580c',
  txt: '#0f172a', txt2: '#334155', bord: '#cbd5e1', fond: '#f8fafc' };

// Charges proposées (résistance du rhéostat)
const PR_CHARGES = [0, 1, 2, 3, 5, 8, 10, 12, 15, 20, 30, 50, 100, Infinity];
// Débit de référence mesuré au seau (robinet à 80 %) : 1 L en 14,9 s ; sert au parcours 2, qui reprend les résultats du parcours 1
const T_SEAU_REF = Math.round(1 / (PR_Q_REF * 1000) * 10) / 10;
const QM_REF = 1e-3 / T_SEAU_REF;
// Éléments MathML réutilisés dans les formules
const M = {
  QV: <msub><mi>Q</mi><mi>V</mi></msub>, Phyd: <msub><mi>P</mi><mi>hyd</mi></msub>, Pel: <msub><mi>P</mi><mi>élec</mi></msub>,
  va: <msub><mi>v</mi><mi>a</mi></msub>, ve: <msub><mi>v</mi><mi>e</mi></msub>,
};
const nomCharge = R => (R === 0 ? 'court-circuit' : R === Infinity ? 'circuit ouvert' : `${R} Ω`);

export function SimulationProduction1() {
  const [mode, setMode] = useState(() => modeOuverture(['es1-production1', 'es1-production1-p2']));
  const [parcours, setParcours] = useEtatPersistant('es1-production1-choix', 1);   // 1 : de l'eau à l'électricité ; 2 : rotation et vitesses
  const [guide1, setGuide1] = useEtatPersistant('es1-production1', { etape: 0, reps: {}, verifs: {}, reussies: {} });
  const [guide2, setGuide2] = useEtatPersistant('es1-production1-p2', { etape: 0, reps: {}, verifs: {}, reussies: {} });
  const [vus, setVus] = useState({ co: false, cc: false });
  const [ouverts, setOuverts] = useState({ commandes: true, mesures: true, points: true });
  // En exploration, « Mes points / Mes mesures » est replié (un clic l'ouvre) ; parcours et défi le gardent ouvert.
  useEffect(() => { setOuverts(o => ({ ...o, points: mode !== 'explore' })); }, [mode]);
  const [ouv, setOuv] = useState(80);                 // ouverture du robinet (%)
  const [kR, setKR] = useState(6);                    // indice dans PR_CHARGES (10 Ω)
  const [onglet, setOnglet] = useState('rendement');
  const [baseT, setBaseT] = useState(2);              // ms par division de l'oscilloscope
  const [points, setPoints] = useState([]);
  const [montrerRef, setMontrerRef] = useState(false);
  // Mesure du débit au seau
  const [seau, setSeau] = useState({ actif: false, t: 0, v: 0, fini: null });
  // Défis
  const [niveau, setNiveau] = useState(null);
  const [reps, setReps] = useState({});
  const [verifie, setVerifie] = useState(false);
  const [releve, setReleve] = useState(null);

  const enGuide = mode === 'guide';
  const guide = parcours === 2 ? guide2 : guide1, setGuide = parcours === 2 ? setGuide2 : setGuide1;
  const etape = guide.etape;
  // Parcours 1 : étapes 0 à 11 ; parcours 2 : étapes 0 à 7. Chaque élément du schéma apparaît à l'étape qui s'en sert, puis reste affiché
  // (le parcours 2 reprend tout ce que le parcours 1 a fait apparaître).
  const vu = k => !enGuide || parcours === 2 || guide1.etape >= k;
  const vu2 = k => !enGuide || (parcours === 2 && guide2.etape >= k);
  const revele = { seau: vu(2), mano: vu(4), charge: vu(5), graphe: vu(9), oscillo: !enGuide || vu2(1), vitesses: mode === 'explore' || vu2(6) || (mode === 'defi' && verifie), poles: !enGuide || (parcours === 2 && guide2.etape >= 3) };
  const s = ouv / 80;
  const cacherEta = mode === 'defi' && niveau === 2 && !verifie;
  const R = PR_CHARGES[kR];
  const Q = PR_Q_REF * s, p = PR_P_REF * s * s, Phyd = p * Q;
  const pt = pointFonct(s, R);
  // Circuit ouvert et court-circuit : seuls comptent les essais faits pendant l'étape « Brancher la charge »
  const ETAPE_CHARGE = 5;
  const surEtapeCharge = mode === 'guide' && parcours === 1 && etape === ETAPE_CHARGE;
  useEffect(() => {
    if (surEtapeCharge) setVus({ co: false, cc: false });
  }, [surEtapeCharge]);
  useEffect(() => {
    if (!surEtapeCharge) return;
    if (R === Infinity) setVus(v => (v.co ? v : { ...v, co: true }));
    if (R === 0) setVus(v => (v.cc ? v : { ...v, cc: true }));
  }, [R, surEtapeCharge]);
  const Pel = pt.U * pt.I, eta = Phyd > 0 ? Pel / Phyd : 0;
  const f = PR_P * pt.n, T = f > 0 ? 1 / f : Infinity;
  const vJet = Q / (Math.PI * PR_R_JET ** 2), vAuget = 2 * Math.PI * PR_R_ROUE * pt.n;

  // ── Remplissage du seau de 1 L ──
  const refQ = useRef(Q); refQ.current = Q;
  useEffect(() => {
    if (!seau.actif) return;
    let prec = performance.now(), id;
    const pas = now => {
      const dt = Math.min(0.1, (now - prec) / 1000); prec = now;
      let fin = false;
      setSeau(e => {
        const v = e.v + refQ.current * 1000 * dt;   // L
        if (v >= 1) { fin = true; const tf = e.t + dt * (1 - e.v) / (v - e.v); return { actif: false, t: tf, v: 1, fini: tf }; }
        return { ...e, t: e.t + dt, v };
      });
      if (!fin) id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [seau.actif]);
  const lancerSeau = () => setSeau({ actif: true, t: 0, v: 0, fini: null });

  // ── Styles ──
  const { txt: TXT, txt2: TXT2, bord: BORDER, fond: BG } = COUL;
  const box = { background: BG, borderRadius: 10, padding: '10px 12px', border: `1px solid ${BORDER}` };
  const titreBox = { fontWeight: 700, fontSize: 15, color: TXT, marginBottom: 6 };
  const btn = (actif, c = '#0284c7') => ({ padding: '7px 14px', borderRadius: 999, cursor: 'pointer',
    fontWeight: 700, fontSize: 14, border: `1.5px solid ${actif ? c : BORDER}`,
    background: actif ? c : 'white', color: actif ? 'white' : TXT2 });
  const petitBtn = (actif, c) => ({ ...btn(actif, c), padding: '5px 10px', fontSize: 13 });
  const inp = { fontSize: 14, padding: '4px 8px', border: `1.5px solid ${BORDER}`, borderRadius: 6, background: 'white', color: TXT };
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
  const afficheur = (x, y, texte, c, w = 96) => (
    <g>
      <rect x={x} y={y} width={w} height="26" rx="5" fill="url(#ee-ecran)" stroke="#475569" strokeWidth="2"/>
      <text x={x + w / 2} y={y + 19} fontSize="16" fill={c} textAnchor="middle" fontFamily="monospace" fontWeight="700">{texte}</text>
    </g>
  );

  // ════════════════ PARCOURS GUIDÉS ════════════════
  const tS = seau.fini ? Math.round(seau.fini * 10) / 10 : null;
  const Qm = tS ? 1e-3 / tS : null;
  const pB = Math.round(PR_P_REF / 1e5 * 100) / 100;
  const Phm = Qm ? pB * 1e5 * Qm : null;
  const p10 = pointFonct(1, 10), U10 = Math.round(p10.U * 100) / 100, I10 = Math.round(p10.I * 1000) / 1000, P10 = U10 * I10;
  const prochesOpt = [12, 15, 20].includes(R);
  const Phref = pB * 1e5 * QM_REF;                  // valeurs du parcours 1 rappelées au parcours 2 (robinet à 80 %)
  const ve_ref = QM_REF / (Math.PI * PR_R_JET ** 2);
  const retablirOpt = { label: 'Rétablir : robinet à 80 %, charge de 15 Ω', faire: () => { setOuv(80); setKR(PR_CHARGES.indexOf(15)); } };
  const retablir10 = { label: 'Rétablir : charge de 10 Ω', faire: () => setKR(PR_CHARGES.indexOf(10)) };
  const ETAPES1 = [
    { titre: 'Une petite centrale hydroélectrique', focus: ['conduite', 'roue', 'alternateur'],
      texte: <>Dans une centrale de montagne, l'eau d'un barrage descend dans une <strong>conduite forcée</strong>, sort en jet
        et fait tourner une <strong>turbine Pelton</strong>, qui entraîne un <strong>alternateur</strong>. La maquette reproduit
        cette chaîne en petit. Dans ce parcours, vous mesurez la puissance reçue de l'eau, la puissance électrique produite
        et le rendement.</>, tache: null },
    { titre: 'La chaîne énergétique', focus: ['jet', 'alternateur'],
      texte: <>Suivez l'eau : elle arrive sous pression par la conduite, puis sort très vite par l'injecteur. La turbine fait tourner l'arbre de l'alternateur.</>,
      tache: { type: 'qcm', q: 'Quelle énergie le jet apporte-t-il à la turbine ?',
        options: ['De l’énergie cinétique, car l’eau va vite', 'De l’énergie électrique, car l’eau conduit', 'De l’énergie thermique, car l’eau chauffe'], bonne: 0,
        indice: 'Qu’est-ce qui change entre la conduite (eau sous pression) et la sortie de l’injecteur (jet) ?',
        expl: 'La pression de l’eau est convertie en vitesse dans l’injecteur. La turbine transmet ensuite l’énergie de rotation à l’alternateur, qui la convertit en énergie électrique.' } },
    { titre: 'Mesurer le débit', focus: ['seau'],
      texte: <>Pour connaître le débit, on mesure la durée nécessaire pour remplir un seau de <strong>1 L</strong>.</>,
      tache: { type: 'action', label: '🪣 Remplir le seau', faire: lancerSeau, ok: !!seau.fini,
        attente: seau.actif ? 'Remplissage en cours…' : null } },
    { titre: 'Calculer le débit', focus: ['seau'],
      texte: <>Le seau de 1,0 L a été rempli en <strong>{tS ? fmt(tS, 1) : '?'} s</strong>. Le débit volumique est le volume écoulé par seconde :
        <Formule>{M.QV}<mo>=</mo><mfrac><mi>V</mi><mrow><mi>Δ</mi><mi>t</mi></mrow></mfrac></Formule>
        avec V en m³ (1 L = 10⁻³ m³) et Δt en secondes.</>,
      tache: { type: 'num', q: <>Débit volumique Q<sub>V</sub></>, carnet: 'Débit Q_V', unite: 'm³·s⁻¹', vrai: Qm, tol: 0.05,
        indice: ['Le débit est un volume divisé par une durée.', 'Convertissez d’abord le volume : 1 L = 10⁻³ m³. Gardez la durée en secondes.'],
        pieges: Qm ? [[1 / tS, '1 L = 10⁻³ m³ : convertissez le volume.']] : [], aide: 'Notation scientifique acceptée : pour 4,5 × 10⁻⁶, tapez 4,5e-6.' } },
    { titre: 'La puissance hydraulique', focus: ['mano'],
      texte: <>Le manomètre est apparu : il indique la pression dans la conduite forcée, <strong>{fmt(pB, 2)} bar</strong> (1 bar = 10⁵ Pa).
        La puissance apportée par l'eau vaut <FormuleEnLigne>{M.Phyd}<mo>=</mo><mi>p</mi><mo>×</mo>{M.QV}</FormuleEnLigne>, avec p en Pa et Q<sub>V</sub> en m³·s⁻¹.
        Le débit trouvé à l'étape précédente est Q<sub>V</sub> = {Qm ? sci(Qm) : '?'} m³·s⁻¹.</>,
      tache: { type: 'num', q: <>Puissance hydraulique P<sub>hyd</sub></>, carnet: 'Puissance hydraulique P_hyd', unite: 'W', vrai: Phm, tol: 0.05,
        indice: ['Multipliez la pression par le débit.', 'La pression doit être en pascals : 1 bar = 10⁵ Pa.'],
        pieges: Qm ? [[pB * Qm, '1 bar = 10⁵ Pa : convertissez la pression.']] : [] } },
    { titre: 'Brancher la charge', focus: ['charge'],
      texte: <>L'alternateur alimente une <strong>charge</strong> réglable. Le curseur « Charge » est apparu sous le schéma, avec un voltmètre et un ampèremètre :
        essayez les deux extrêmes, <em>circuit ouvert</em> puis <em>court-circuit</em>, et regardez U et I.</>,
      tache: { type: 'action', ok: vus.co && vus.cc, consigne: `${vus.co ? '✅' : '⬜'} circuit ouvert   ${vus.cc ? '✅' : '⬜'} court-circuit` } },
    { titre: 'Une puissance nulle aux deux extrêmes', focus: ['charge'],
      texte: <>La puissance électrique est P = U × I (valeurs efficaces, charge résistive). Vous venez de voir que, aux deux extrêmes, elle est nulle.</>,
      tache: { type: 'qcm', q: 'Quelle explication est correcte ?',
        options: ['Circuit ouvert : I = 0 A. Court-circuit : U = 0 V. Donc P = 0 W', 'Circuit ouvert : U = 0 V. Court-circuit : I = 0 A. Donc P = 0 W', 'Aux deux extrêmes, la puissance est la plus grande'], bonne: 0,
        indice: ['Relisez les valeurs affichées par le voltmètre et l’ampèremètre pour chacun des deux extrêmes.'],
        expl: 'Aucun courant ne circule en circuit ouvert ; en court-circuit, la tension entre les bornes est nulle. Entre les deux, la puissance passe donc par un maximum.' } },
    { titre: 'La puissance électrique', focus: ['charge'],
      texte: <>Réglez la charge sur <strong>10 Ω</strong>, relevez U et I sur les appareils, et calculez
        <FormuleEnLigne>{M.Pel}<mo>=</mo><mi>U</mi><mo>×</mo><mi>I</mi></FormuleEnLigne>.</>,
      tache: { type: 'num', q: <>Puissance électrique P<sub>élec</sub></>, carnet: 'Puissance électrique P_élec (10 Ω)', unite: 'W', vrai: P10, tol: 0.05,
        indice: ['Multipliez la tension (en V) par l’intensité (en A).', 'La charge doit être sur 10 Ω : lisez U et I à cette valeur.'],
        bloque: R !== 10 ? 'Réglez d’abord la charge sur 10 Ω.' : null, retablir: retablir10 } },
    { titre: 'Le rendement', focus: ['charge', 'conduite'],
      texte: <>Le rendement compare la puissance utile à la puissance absorbée :
        <Formule><mi>r</mi><mo>=</mo><mfrac>{M.Pel}{M.Phyd}</mfrac></Formule>
        Reprenez vos deux résultats : P<sub>hyd</sub> = {Phm ? fmt(Phm, 1) : '?'} W (étape 5) et P<sub>élec</sub> = {fmt(P10, 2)} W (étape 8, charge de 10 Ω).</>,
      tache: { type: 'num', q: 'Rendement r', carnet: false, unite: '%', vrai: Phm ? P10 / Phm * 100 : null, tol: 0.06,
        indice: ['La puissance utile est la puissance électrique ; la puissance absorbée est la puissance hydraulique.', 'Exprimez le rapport en pourcentage (× 100).'],
        pieges: Phm ? [[Phm / P10 * 100, 'C’est l’inverse : puissance utile sur puissance absorbée.'], [P10 / Phm, 'Exprimez le rendement en pourcentage (× 100).']] : [] } },
    { titre: 'Tracer la courbe de rendement', focus: ['charge'],
      texte: <>Le graphique est apparu. Changez la charge, du court-circuit au circuit ouvert, et ajoutez un point à chaque
        réglage (menu « Mes points »).</>,
      tache: { type: 'action', ok: points.length >= 6, consigne: `Points ajoutés : ${points.length} / 6` } },
    { titre: 'Le point optimal', focus: [],
      texte: <>Observez votre courbe : le rendement est le plus grand à son sommet.</>,
      tache: { type: 'qcm', q: 'Pour quelle tension environ le rendement est-il le plus grand ?',
        options: ['vers 1 V', 'vers 5 V', 'vers 8,7 V (circuit ouvert)'], bonne: 1,
        indice: ['Repérez le point le plus haut de votre courbe et lisez sa valeur sur l’axe horizontal (tension U).'] } },
    { titre: 'Le bilan', focus: [],
      texte: <>Vous avez caractérisé la centrale : un débit Q<sub>V</sub> = {Qm ? sci(Qm) : '?'} m³·s⁻¹, une puissance hydraulique P<sub>hyd</sub> = {Phm ? fmt(Phm, 1) : '?'} W,
        une puissance électrique de {fmt(P10, 2)} W avec la charge de 10 Ω, soit un rendement de {Phm ? fmt(P10 / Phm * 100, 0) : '?'} %. Le rendement est maximal pour une charge intermédiaire,
        vers 5 V : ni circuit ouvert, ni court-circuit. Suite : le <strong>parcours 2</strong> explique pourquoi, en étudiant la rotation de la turbine
        (fréquence, vitesses de l'auget et du jet).</>, tache: null },
  ];
  const ETAPES2 = [
    { titre: 'Se placer au meilleur réglage', focus: ['charge'],
      texte: <>Dans le parcours 1, vous avez trouvé que le rendement est maximal pour une charge intermédiaire (tension vers 5 V). On se place à ce réglage :
        robinet à 80 % et charge de <strong>12, 15 ou 20 Ω</strong>. Ce parcours étudie la rotation de la turbine à ce point de fonctionnement.</>,
      tache: { type: 'action', label: 'Rétablir : robinet à 80 %, charge de 15 Ω', faire: retablirOpt.faire, ok: ouv === 80 && prochesOpt,
        consigne: `${ouv === 80 ? '✅' : '⬜'} robinet à 80 %   ${prochesOpt ? '✅' : '⬜'} charge de 12, 15 ou 20 Ω` } },
    { titre: 'L’oscilloscope', focus: ['alternateur'],
      texte: <>L'onglet <strong>Oscilloscope</strong> est apparu. La tension de l'alternateur est alternative : mesurez sa période T en comptant les divisions
        (durée d'une division : voir « Base de temps »), puis calculez
        <FormuleEnLigne><mi>f</mi><mo>=</mo><mfrac><mn>1</mn><mi>T</mi></mfrac></FormuleEnLigne>.</>,
      tache: { type: 'num', q: 'Fréquence f du signal', carnet: 'Fréquence f', unite: 'Hz', vrai: f, tol: 0.08,
        indice: ['Comptez le nombre de divisions d’une période complète, puis multipliez par la durée d’une division.', 'Convertissez T en secondes : 1 ms = 10⁻³ s. Puis f = 1 / T.'],
        bloque: !prochesOpt ? 'Réglez d’abord la charge sur 12, 15 ou 20 Ω.' : null, retablir: retablirOpt,
        pieges: [[1 / f * 1000, 'Vous avez donné T en ms : f = 1 / T, avec T en secondes.'], [f / 1000, 'T doit être en secondes : 1 ms = 10⁻³ s.']] } },
    { titre: 'Les paires de pôles', focus: ['alternateur'],
      texte: <>La fréquence est liée à la vitesse de rotation n de la turbine (en tours par seconde) et au nombre p de paires de pôles de l'alternateur :
        <Formule><mi>f</mi><mo>=</mo><mi>n</mi><mo>×</mo><mi>p</mi></Formule>
        À basse vitesse, on a mesuré : la turbine fait <strong>10 tours en 4 s</strong>, et le signal a une période <strong>T = 100 ms</strong>.</>,
      tache: { type: 'num', q: <>Nombre de paires de pôles p</>, carnet: 'Paires de pôles p', affiche: v => fmt(v, 0), unite: '', vrai: 4, tol: 0.01,
        indice: ['Calculez d’abord n = 10 tours / 4 s, puis f = 1 / T avec T en secondes.', 'Puis p = f / n.'],
        pieges: [[0.25, 'C’est p = f / n, et non n / f.'], [1, 'n = 10 / 4 = 2,5 tr·s⁻¹ et f = 1 / 0,100 = 10 Hz.']] } },
    { titre: 'La vitesse de rotation', focus: ['roue'],
      texte: <>Au meilleur réglage, vous avez mesuré f ≈ {fmt(f, 0)} Hz (étape 2). L'alternateur a p = 4 paires de pôles (étape précédente), indiqué maintenant sur le schéma.
        <Formule><mi>n</mi><mo>=</mo><mfrac><mi>f</mi><mi>p</mi></mfrac></Formule></>,
      tache: { type: 'num', q: 'Vitesse de rotation n', carnet: 'Vitesse de rotation n', unite: 'tr·s⁻¹', vrai: pt.n, tol: 0.06,
        indice: ['f = n × p, donc n = f / p.'],
        bloque: !prochesOpt ? 'Gardez la charge sur 12, 15 ou 20 Ω.' : null, retablir: retablirOpt, pieges: [[f * PR_P, 'C’est n = f / p (et non f × p).']] } },
    { titre: 'La vitesse de l’auget', focus: ['roue'],
      texte: <>Le jet frappe les augets à r = <strong>4,0 cm</strong> de l'axe. Un auget décrit un cercle : sa vitesse vaut
        <FormuleEnLigne>{M.va}<mo>=</mo><mi>r</mi><mo>×</mo><mi>ω</mi><mo>=</mo><mi>r</mi><mo>×</mo><mn>2</mn><mi>π</mi><mi>n</mi></FormuleEnLigne>
        (n en tr·s⁻¹). Reprenez n ≈ {fmt(pt.n, 1)} tr·s⁻¹ (étape précédente).</>,
      tache: { type: 'num', q: <>Vitesse de l'auget v<sub>a</sub></>, carnet: 'Vitesse de l’auget v_a', unite: 'm·s⁻¹', vrai: 2 * Math.PI * PR_R_ROUE * pt.n, tol: 0.06,
        indice: ['Un tour complet de rayon r représente une distance de 2π r.', 'r doit être en mètres : 4,0 cm = 0,040 m.'],
        bloque: !prochesOpt ? 'Gardez la charge sur 12, 15 ou 20 Ω.' : null, retablir: retablirOpt,
        pieges: [[PR_R_ROUE * pt.n, 'N’oubliez pas 2π : 1 tr·s⁻¹ = 2π rad·s⁻¹.'], [2 * Math.PI * 4 * pt.n, 'r doit être en mètres : 4,0 cm = 0,040 m.']] } },
    { titre: 'La vitesse du jet', focus: ['jet'],
      texte: <>Le jet a un diamètre de <strong>2,0 mm</strong>. Avec le débit mesuré au parcours 1 (Q<sub>V</sub> = {sci(QM_REF)} m³·s⁻¹, seau de 1 L rempli en {fmt(T_SEAU_REF, 1)} s) :
        <Formule>{M.ve}<mo>=</mo><mfrac>{M.QV}<mi>S</mi></mfrac></Formule>
        où <FormuleEnLigne><mi>S</mi><mo>=</mo><mi>π</mi><msup><mi>r</mi><mn>2</mn></msup></FormuleEnLigne> est l'aire de la section du jet.</>,
      tache: { type: 'num', q: <>Vitesse du jet v<sub>e</sub></>, carnet: 'Vitesse du jet v_e', unite: 'm·s⁻¹', vrai: ve_ref, tol: 0.05,
        indice: ['Le rayon du jet est la moitié de son diamètre : r = 1,0 mm = 1,0 × 10⁻³ m.', 'S = π r² (en m²), puis v_e = Q_V / S.'],
        pieges: [[ve_ref / 4, 'S = π r², avec le rayon r = 1,0 mm (pas le diamètre).'], [ve_ref * 1e-6, 'Le rayon doit être en mètres.']] } },
    { titre: 'Le secret de la turbine Pelton', focus: ['roue', 'jet'],
      texte: <>L'onglet <strong>Vitesses</strong> est apparu. Comparez la vitesse de l'auget v<sub>a</sub> = {fmt(2 * Math.PI * PR_R_ROUE * pt.n, 1)} m·s⁻¹ et celle du jet v<sub>e</sub> = {fmt(ve_ref, 1)} m·s⁻¹ (vos deux résultats), au point de rendement maximal.</>,
      tache: { type: 'qcm', q: 'Au rendement maximal, la vitesse de l’auget vaut environ…',
        options: ['la vitesse du jet', 'la moitié de la vitesse du jet', 'le double de la vitesse du jet'], bonne: 1,
        indice: ['Calculez le rapport v_a / v_e à partir de vos deux résultats.'],
        expl: 'Si la roue va aussi vite que le jet, l’eau ne la pousse plus ; si elle est bloquée, elle ne récupère rien. Le meilleur compromis est à mi-chemin.' } },
    { titre: 'Le bilan', focus: [],
      texte: <>Au meilleur réglage, la turbine tourne à {fmt(pt.n, 1)} tr·s⁻¹ ; l'auget va à {fmt(2 * Math.PI * PR_R_ROUE * pt.n, 1)} m·s⁻¹, soit environ la moitié de la vitesse du jet
        ({fmt(ve_ref, 1)} m·s⁻¹) : c'est le « secret » de la turbine Pelton. Explorez maintenant la maquette librement (changez l'ouverture du robinet…) ou relevez le défi.</>, tache: null },
  ];
  const ETAPES = parcours === 2 ? ETAPES2 : ETAPES1;
  const et = ETAPES[Math.min(etape, ETAPES.length - 1)];
  function hl(id) { return enGuide && et.focus.includes(id); }

  // ════════════════ SCHÉMA ════════════════
  const cx = 300, cy = 140, rRoue = 64;
  const tourVisuel = pt.n > 0.5 ? Math.max(0.35, 12 / pt.n) : 0;   // animation volontairement ralentie
  const angleRob = -90 + 90 * ouv / 100;
  const aiguille = (valeur, max) => -120 + 240 * Math.min(1, valeur / max);
  const aMano = aiguille(p / 1e5, 4) * Math.PI / 180;
  const seauH = 60 * seau.v;
  const schema = (
    <svg className="es-schema" viewBox="0 0 640 320" role="img" aria-label="Conduite forcée, turbine Pelton et alternateur"
      style={{ borderRadius: 8, border: `1px solid ${BORDER}` }}>
      <DefsEnergie/>
      <FondLabo W={640} H={320} ySol={300}/>
      <Ombre cx={305} cy={300} rx={260} ry={7}/>
      {/* Robinet et conduite forcée */}
      <rect x="20" y="22" width="62" height="20" rx="5" fill="url(#ee-metal)" stroke="#475569" strokeWidth="1.8"/>
      <rect x="14" y="19" width="10" height="26" rx="3" fill="url(#ee-metal-h)" stroke="#475569" strokeWidth="1.5"/>
      <rect x="78" y="19" width="10" height="26" rx="3" fill="url(#ee-metal-h)" stroke="#475569" strokeWidth="1.5"/>
      <g transform="translate(50 22)">
        <line x1="0" y1="0" x2={22 * Math.cos(angleRob * Math.PI / 180)} y2={-12 + 12 * Math.sin(angleRob * Math.PI / 180)}
          stroke="#dc2626" strokeWidth="5" strokeLinecap="round"/>
        <circle cx={22 * Math.cos(angleRob * Math.PI / 180)} cy={-12 + 12 * Math.sin(angleRob * Math.PI / 180)} r="5" fill="url(#ee-rouge)" stroke="#7f1d1d" strokeWidth="1.2"/>
      </g>
      <text x="50" y="66" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">Robinet</text>
      <path d="M 80 31 L 150 31 Q 170 31 170 51 L 170 180 Q 170 200 190 200 L 214 200" fill="none" stroke="#475569" strokeWidth="17"/>
      <path d="M 80 31 L 150 31 Q 170 31 170 51 L 170 180 Q 170 200 190 200 L 214 200" fill="none" stroke="#b6c3d4" strokeWidth="13"/>
      <path d="M 80 31 L 150 31 Q 170 31 170 51 L 170 180 Q 170 200 190 200 L 214 200" fill="none" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" transform="translate(-3 -3)" opacity="0.8"/>
      <path d="M 80 31 L 150 31 Q 170 31 170 51 L 170 180 Q 170 200 190 200 L 214 200" fill="none" stroke="#3b82f6" strokeWidth="7"
        strokeDasharray={ouv > 0 ? '8 8' : 'none'}>
        {ouv > 0 && <animate attributeName="stroke-dashoffset" from="0" to="-32" dur={`${Math.max(0.3, 1.6 / s)}s`} repeatCount="indefinite"/>}
      </path>
      <text x="188" y="120" fontSize="15" fontWeight="700" fill={TXT} transform="rotate(90 188 120)" textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">conduite forcée</text>
      {/* Manomètre (apparaît à l'étape qui l'utilise) */}
      {revele.mano && <g>
      <line x1="170" y1="90" x2="130" y2="90" stroke="#64748b" strokeWidth="4"/>
      <Cadran cx={110} cy={90} r={24} angle={aMano}/>
      <text x="110" y="135" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">{fmt(p / 1e5, 2)} bar</text>
      <text x="110" y="153" fontSize="15" fill={TXT2} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">manomètre</text>
      </g>}
      {/* Injecteur et jet */}
      <polygon points="212,191 234,198 234,202 212,209" fill="url(#ee-metal)" stroke="#334155" strokeWidth="1.5"/>
      {ouv > 0 && (
        <line x1="232" y1="200" x2={cx - 8} y2="200" stroke="#2563eb" strokeWidth={2 + 2 * s} strokeDasharray="6 4">
          <animate attributeName="stroke-dashoffset" from="0" to="-20" dur="0.25s" repeatCount="indefinite"/>
        </line>
      )}
      <text x="250" y="226" fontSize="16" fontWeight="700" fill="#1d4ed8" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">jet</text>
      {/* Roue Pelton */}
      <g transform={`translate(${cx} ${cy})`}>
        <g>
          <circle r={rRoue - 14} fill="url(#ee-metal)" stroke="#475569" strokeWidth="2.5"/>
          <circle r={rRoue - 22} fill="none" stroke="#fff" strokeWidth="2" opacity="0.5"/>
          {Array.from({ length: 12 }, (_, k) => (
            <g key={k} transform={`rotate(${k * 30})`}>
              <path d={`M -9 ${rRoue - 16} Q 0 ${rRoue + 8} 9 ${rRoue - 16} Z`} fill="url(#ee-rouge)" stroke="#7f1d1d" strokeWidth="1.3"/>
            </g>
          ))}
          <line x1="-38" y1="0" x2="38" y2="0" stroke="#64748b" strokeWidth="4" strokeLinecap="round"/><line x1="0" y1="-38" x2="0" y2="38" stroke="#64748b" strokeWidth="4" strokeLinecap="round"/>
          {tourVisuel > 0 && <animateTransform attributeName="transform" type="rotate" from="0" to="-360"
            dur={`${tourVisuel}s`} repeatCount="indefinite"/>}
        </g>
        <circle r="9" fill="url(#ee-bille)" stroke="#334155" strokeWidth="2"/>
      </g>
      <text x={cx} y="36" fontSize="17" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">Turbine Pelton</text>
      {/* Chute d'eau dans le bac */}
      <rect x="226" y="252" width="158" height="48" rx="6" fill="#f1f5f9" stroke="#64748b" strokeWidth="2.5"/>
      <rect x="232" y="266" width="146" height="30" rx="3" fill="url(#ee-eau)"/>
      <rect x="236" y="256" width="6" height="38" rx="3" fill="#fff" opacity="0.6"/>
      {ouv > 0 && [0, 1, 2].map(k => (
        <circle key={k} cx={cx - 20 + k * 20} cy="230" r="3" fill="#2563eb">
          <animate attributeName="cy" from="210" to="262" dur={`${0.5 + k * 0.15}s`} repeatCount="indefinite"/>
        </circle>
      ))}
      {/* Arbre et alternateur */}
      <line x1={cx} y1={cy} x2="410" y2={cy} stroke="#334155" strokeWidth="7"/><line x1={cx} y1={cy - 2} x2="410" y2={cy - 2} stroke="#cbd5e1" strokeWidth="2"/>
      <Ombre cx={448} cy={182} rx={44} ry={5}/>
      <rect x="410" y="104" width="76" height="72" rx="10" fill="url(#ee-bleu)" stroke="#312e81" strokeWidth="2.2"/>
      {[0, 1, 2, 3, 4].map(k => <line key={k} x1={418 + k * 14} y1="108" x2={418 + k * 14} y2="172" stroke="#fff" strokeWidth="1.5" opacity="0.45"/>)}
      <rect x="414" y="108" width="68" height="10" rx="5" fill="#fff" opacity="0.35"/>
      <rect x="420" y="124" width="56" height="40" rx="6" fill="#fff" opacity="0.85"/>
      <text x="448" y="141" fontSize="14" fontWeight="700" fill={TXT} textAnchor="middle">Alter-</text>
      <text x="448" y="157" fontSize="14" fontWeight="700" fill={TXT} textAnchor="middle">nateur</text>
      {revele.poles && <text x="448" y="198" fontSize="15" fill={TXT2} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">4 paires de pôles</text>}
      {revele.charge && <g>
      {/* Charge (rhéostat) */}
      <polyline points="486,120 540,120 540,96" fill="none" stroke={COUL.elec} strokeWidth="2.5"/>
      <polyline points="486,160 600,160 600,96" fill="none" stroke={COUL.elec} strokeWidth="2.5"/>
      <rect x="530" y="52" width="80" height="44" rx="6" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2"/><rect x="536" y="58" width="68" height="32" rx="3" fill="#fff" stroke="#94a3b8"/>
      <text x="570" y="79" fontSize={R === 0 || R === Infinity ? 12 : 15} fontWeight="700" fill={TXT} textAnchor="middle">{nomCharge(R)}</text>
      <text x="570" y="42" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">Charge</text>
      {afficheur(512, 176, `${fmt(pt.U, 2)} V`, '#93c5fd', 110)}
      {afficheur(512, 208, `${fmt(pt.I, 3)} A`, '#fca5a5', 110)}
      <text x="567" y="252" fontSize="15" fill={TXT2} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">valeurs efficaces</text>
      </g>}
      {revele.seau && <g>
      {/* Seau de 1 L pour mesurer le débit */}
      <path d="M 26 236 L 32 300 L 88 300 L 94 236 Z" fill="url(#ee-verre)" stroke="#475569" strokeWidth="2.5"/>
      <ellipse cx="60" cy="236" rx="34" ry="5" fill="#e2e8f0" stroke="#475569" strokeWidth="2"/>
      <clipPath id="prSeau"><path d="M 26 236 L 32 300 L 88 300 L 94 236 Z"/></clipPath>
      <rect x="20" y={300 - seauH} width="80" height={seauH} fill="url(#ee-eau-fonce)" opacity="0.85" clipPath="url(#prSeau)"/>
      <line x1="24" y1="240" x2="96" y2="240" stroke="#1d4ed8" strokeWidth="1" strokeDasharray="3 3"/>
      <text x="104" y="246" fontSize="15" fill="#1d4ed8" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">1 L</text>
      <text x="60" y="224" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">
        {seau.fini ? `${fmt(seau.fini, 1)} s` : seau.actif ? `${fmt(seau.t, 1)} s` : 'seau'}
      </text>
      </g>}
      <Cadre actif={hl('conduite')} x={14} y={10} w={186} h={196}/>
      <Cadre actif={hl('mano') && revele.mano} x={80} y={60} w={64} h={100}/>
      <Cadre actif={hl('roue')} x={cx - 80} y={cy - 84} w={160} h={168}/>
      <Cadre actif={hl('jet')} x={206} y={184} w={96} h={50}/>
      <Cadre actif={hl('alternateur')} x={402} y={96} w={92} h={110}/>
      <Cadre actif={hl('charge')} x={504} y={30} w={128} h={230}/>
      <Cadre actif={hl('seau')} x={14} y={208} w={110} h={104}/>
    </svg>
  );

  // ════════════════ OSCILLOSCOPE ════════════════
  const oscillo = (() => {
    const W = 340, H = 260, nx = 10, ny = 8, dx = W / nx, dy = H / ny;
    const sensV = 5;                      // V par division
    const Umax = pt.U * Math.SQRT2;
    const dureeEcran = baseT * nx / 1000; // s
    const pts = [];
    for (let k = 0; k <= 400; k++) {
      const t = dureeEcran * k / 400;
      const u = f > 0 ? Umax * Math.sin(2 * Math.PI * f * t) : 0;
      pts.push(`${(t / dureeEcran * W).toFixed(1)},${(H / 2 - u / sensV * dy).toFixed(1)}`);
    }
    return (
      <div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Écran de l'oscilloscope : tension alternative en fonction du temps" style={{ width: '100%', maxWidth: 480, height: 'auto', display: 'block', margin: '0 auto', background: '#0b1f17', borderRadius: 8 }}>
          {Array.from({ length: nx + 1 }, (_, k) => <line key={`v${k}`} x1={k * dx} y1="0" x2={k * dx} y2={H} stroke="#1f5f45" strokeWidth={k === nx / 2 ? 1.5 : 0.8}/>)}
          {Array.from({ length: ny + 1 }, (_, k) => <line key={`h${k}`} x1="0" y1={k * dy} x2={W} y2={k * dy} stroke="#1f5f45" strokeWidth={k === ny / 2 ? 1.5 : 0.8}/>)}
          <polyline points={pts.join(' ')} fill="none" stroke="#facc15" strokeWidth="2.2"/>
        </svg>
        <div style={{ fontSize: 13.5, color: TXT2, marginTop: 6 }}>Sensibilité verticale : <strong>{sensV} V/div</strong> (5 V par carreau).</div>
        <label style={{ display: 'block', fontSize: 13.5, color: TXT2, fontWeight: 700, marginTop: 8 }}>Base de temps (durée d'un carreau horizontal)
          <select value={baseT} onChange={e => setBaseT(+e.target.value)} aria-label="Base de temps"
            style={{ display: 'block', width: '100%', maxWidth: 260, minHeight: 42, marginTop: 3, fontSize: 15, padding: '6px 8px', border: `1.5px solid ${BORDER}`, borderRadius: 8, background: 'white', color: TXT }}>
            {[0.5, 1, 2, 5, 10, 20].map(b => <option key={b} value={b}>{fmt(b, b < 1 ? 1 : 0)} ms par division</option>)}
          </select>
        </label>
      </div>
    );
  })();

  // ════════════════ GRAPHIQUES ════════════════
  const ptsTries = [...points].sort((a, b) => a.U - b.U);
  // Onglets disponibles : seuls ceux déjà introduits par une étape (ou tous, en exploration). Si l'onglet choisi n'existe plus, on revient au premier.
  const onglets = [['rendement', 'Rendement', revele.graphe], ['oscillo', 'Oscilloscope', revele.oscillo], ['vitesses', 'Vitesses', revele.vitesses]].filter(o => o[2]);
  const ongletAff = onglets.some(o => o[0] === onglet) ? onglet : (onglets[0] ? onglets[0][0] : 'rendement');
  // La barre « vₑ / 2 » donne la réponse de l'étape « Le secret de la turbine Pelton » : elle n'apparaît qu'après cette étape, ou en exploration
  const montreMoitie = mode === 'explore' || (enGuide && parcours === 2 && !!(guide2.reussies || {})[6]);
  const graphe = ongletAff === 'rendement' && cacherEta ? (
    <div style={{ fontSize: 14, color: TXT2, padding: '40px 12px', textAlign: 'center', lineHeight: 1.6 }}>
      Au niveau 2, c'est vous qui calculez le rendement : le graphique s'affichera après la vérification.
    </div>
  ) : ongletAff === 'oscillo' ? oscillo : ongletAff === 'vitesses' ? (
    <Graphe xMax={1} yMax={Math.max(30, Math.ceil(vJet / 5) * 5 + 5)} xLabel="" yLabel="Vitesse (m·s⁻¹)"
      barres={[{ label: 'jet vₑ', val: vJet, color: '#2563eb', fort: true },
        { label: 'auget vₐ', val: vAuget, color: '#dc2626', fort: true },
        ...(montreMoitie ? [{ label: 'vₑ / 2', val: vJet / 2, color: '#94a3b8', fort: false }] : [])]}/>
  ) : (
    <Graphe xMax={Math.max(10, Math.ceil(8.7 * s))} yMax={12} xLabel="Tension U (V)" yLabel="Rendement (%)"
      courbes={[...(montrerRef ? [{ pts: PR_COURBE_REF, color: '#94a3b8', dash: '5 4', label: 'courbe de l’activité' }] : []),
        ...(ptsTries.length > 1 ? [{ pts: ptsTries.map(q => [q.U, q.eta]), color: '#0284c7', label: 'mes mesures' }] : [])]}
      points={[...ptsTries.map(q => ({ x: q.U, y: q.eta, color: '#0284c7', fill: 'white', r: 4.5 })),
        { x: pt.U, y: eta * 100, color: TXT, fill: '#fde047', r: 6.5 }]}/>
  );
  const legende = {
    rendement: <>Point jaune : réglage actuel. Ajoutez des points (menu « Mes points ») pour tracer votre courbe de rendement.</>,
    oscillo: <>La tension produite est alternative : comptez les divisions d'une période pour trouver T, puis f = 1 / T.</>,
    vitesses: <>Comparez la vitesse de l'auget et celle du jet. Que remarquez-vous quand le rendement est maximal ?</>,
  }[ongletAff];

  // ════════════════ VOLETS ════════════════
  const commandes = (
    <>
      {!enGuide && <div style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: TXT2, fontWeight: 700 }}>
          <span>Ouverture du robinet</span><span style={{ color: TXT }}>{ouv} %</span>
        </div>
        <input type="range" min={0} max={100} step={5} value={ouv} onChange={e => setOuv(+e.target.value)}
          aria-label="Ouverture du robinet" style={{ width: '100%', accentColor: '#0284c7' }}/>
        <div style={{ fontSize: 12.5, color: TXT2 }}>Règle le débit d'eau envoyé à la turbine (100 % : robinet grand ouvert).</div>
      </div>}
      {revele.charge && <div style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: TXT2, fontWeight: 700 }}>
          <span>Charge branchée sur l'alternateur</span><span style={{ color: TXT }}>{nomCharge(R)}</span>
        </div>
        <input type="range" min={0} max={PR_CHARGES.length - 1} step={1} value={kR} onChange={e => setKR(+e.target.value)}
          aria-label="Charge branchée sur l'alternateur" style={{ width: '100%', accentColor: COUL.elec }}/>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: TXT2 }}>
          <span>court-circuit</span><span>circuit ouvert</span>
        </div>
        {!enGuide && <div style={{ fontSize: 12.5, color: TXT2 }}>Résistance de l'appareil que l'alternateur alimente : elle fixe la tension U et l'intensité I.</div>}
      </div>}
      {revele.seau ? <><button onClick={lancerSeau} disabled={seau.actif || ouv === 0} style={{ ...btn(!seau.actif, '#2563eb'), opacity: seau.actif || ouv === 0 ? 0.6 : 1 }}>
        <Emo e="🪣"/> Mesurer le débit (seau de 1 L)
      </button>
      <div style={{ fontSize: 12, color: TXT2, marginTop: 5 }}>
        {seau.fini ? <>Seau rempli en <strong>{fmt(seau.fini, 1)} s</strong>.</> : seau.actif ? 'Remplissage en cours…' : 'Le chronomètre s’arrête quand le seau est plein.'}
      </div></> : null}
    </>
  );
  const enDefi = mode !== 'explore';
  const mesures = (
    <>
      {revele.mano && ligne('Pression dans la conduite', `${fmt(p / 1e5, 2)} bar`, COUL.eau, 'p')}
      {!enDefi && ligne(<>Débit Q<sub>V</sub></>, `${sci(Q)} m³·s⁻¹`, COUL.eau, 'q')}
      {!enDefi && ligne(<>Puissance hydraulique P<sub>hyd</sub> = p × Q<sub>V</sub></>, `${fmt(Phyd, 1)} W`, COUL.eau, 'ph')}
      {enGuide && revele.seau && ligne('Seau de 1 L rempli en', seau.fini ? `${fmt(seau.fini, 1)} s` : '—', COUL.eau, 'seau')}
      {revele.charge && ligne('Tension U (efficace)', `${fmt(pt.U, 2)} V`, COUL.elec, 'u')}
      {revele.charge && ligne('Intensité I (efficace)', `${fmt(pt.I, 3)} A`, COUL.elec, 'i')}
      {!enDefi && ligne(<>Puissance électrique P<sub>élec</sub> = U × I</>, `${fmt(Pel, 2)} W`, COUL.elec, 'pe')}
      {!enDefi && ligne(<>Rendement P<sub>élec</sub> / P<sub>hyd</sub></>, `${fmt(eta * 100, 1)} %`, COUL.chaleur, 'eta')}
      {!enDefi && ligne('Fréquence du signal f', `${fmt(f, 1)} Hz`, COUL.meca, 'f')}
      {!enDefi && ligne('Vitesse de rotation n = f / p', `${fmt(pt.n, 1)} tr·s⁻¹`, COUL.meca, 'n')}
      {!enDefi && ligne(<>Vitesse du jet v<sub>e</sub> ; de l'auget v<sub>a</sub></>, `${fmt(vJet, 1)} ; ${fmt(vAuget, 1)} m·s⁻¹`, COUL.meca, 'v')}
    </>
  );
  const mesPoints = (
    <>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        <button onClick={() => setPoints(l => [...l.filter(q => Math.abs(q.U - pt.U) > 0.02), { U: pt.U, I: pt.I, eta: eta * 100 }])}
          disabled={ouv === 0} style={petitBtn(true, '#0284c7')}><Emo e="➕"/> Ajouter ce point</button>
        <button onClick={() => setPoints([])} style={petitBtn(false)}>Effacer</button>
        <button onClick={() => setMontrerRef(v => !v)} style={petitBtn(montrerRef, '#94a3b8')}>Courbe de l'activité</button>
      </div>
      {points.length === 0 ? (
        <div style={{ fontSize: 12.5, color: TXT2, lineHeight: 1.5 }}>
          Changez la charge, du court-circuit au circuit ouvert, et ajoutez un point à chaque fois :
          la courbe de rendement se construit dans l'onglet « Rendement ».
        </div>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr>{(cacherEta ? ['U (V)', 'I (A)'] : ['U (V)', 'I (A)', 'P (W)', 'η (%)']).map(h => (
            <th key={h} style={{ textAlign: 'right', padding: '3px 5px', borderBottom: `1.5px solid ${BORDER}`, color: TXT2 }}>{h}</th>))}</tr></thead>
          <tbody>{ptsTries.map((q, i) => (
            <tr key={i}>{(cacherEta ? [fmt(q.U, 2), fmt(q.I, 3)] : [fmt(q.U, 2), fmt(q.I, 3), fmt(q.U * q.I, 2), fmt(q.eta, 1)]).map((c, j) => (
              <td key={j} style={{ textAlign: 'right', padding: '3px 5px', fontFamily: 'monospace' }}>{c}</td>))}</tr>
          ))}</tbody>
        </table>
      )}
    </>
  );
  const comprendre = (
    <div style={{ fontSize: 14, color: TXT, lineHeight: 1.6 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginBottom: 8, fontSize: 13 }}>
        {[['eau sous pression', COUL.eau], ['→ turbine →', null], ['rotation', COUL.meca], ['→ alternateur →', null], ['électricité', COUL.elec]].map(([t, c], i) => (
          c ? <span key={i} style={{ background: `${c}18`, color: c, border: `1px solid ${c}`, borderRadius: 6, padding: '2px 6px', fontWeight: 700 }}>{t}</span>
            : <span key={i} style={{ color: TXT2, fontWeight: 700 }}>{t}</span>
        ))}
      </div>
      <div>Puissance hydraulique (p en Pa, Q<sub>V</sub> en m³·s⁻¹) : <FormuleEnLigne>{M.Phyd}<mo>=</mo><mi>p</mi><mo>×</mo>{M.QV}</FormuleEnLigne></div>
      <div>Puissance électrique (valeurs efficaces, charge résistive) : <FormuleEnLigne>{M.Pel}<mo>=</mo><mi>U</mi><mo>×</mo><mi>I</mi></FormuleEnLigne></div>
      <div>Rendement : <FormuleEnLigne><mi>η</mi><mo>=</mo><mfrac>{M.Pel}{M.Phyd}</mfrac></FormuleEnLigne>. Le reste part en chaleur, en frottements et en éclaboussures.</div>
      <div style={{ marginTop: 6 }}>Fréquence : <FormuleEnLigne><mi>f</mi><mo>=</mo><mi>n</mi><mo>×</mo><mi>p</mi></FormuleEnLigne> (p = 4 paires de pôles).
        Vitesse de l'auget : <FormuleEnLigne>{M.va}<mo>=</mo><mi>r</mi><mo>×</mo><mn>2</mn><mi>π</mi><mi>n</mi></FormuleEnLigne>.</div>
      <div style={{ marginTop: 6, color: TXT2 }}>
        En circuit ouvert, la roue tourne presque aussi vite que le jet : elle ne freine pas l'eau et ne récupère rien.
        Bloquée (court-circuit), elle ne bouge presque plus. Le meilleur compromis est atteint quand l'auget va environ deux fois
        moins vite que le jet.
      </div>
      <div style={{ marginTop: 8, padding: '6px 9px', background: 'white', border: `1px solid ${BORDER}`, borderRadius: 8, fontSize: 13.5, color: TXT2 }}>
        <strong style={{ color: TXT }}>Hypothèses de travail.</strong> Le modèle est calé sur la courbe de rendement mesurée pendant l'activité (P<sub>hyd</sub> ≈ 18 W à 80 % d'ouverture) ;
        les autres ouvertures sont déduites par similitude (U proportionnelle au débit, I au carré du débit). La charge est résistive, les valeurs sont efficaces.
        Le jet est supposé de section circulaire (diamètre 2,0 mm) et la pression mesurée en amont de l'injecteur. L'animation de la roue est volontairement ralentie.
      </div>
    </div>
  );

  // ════════════════ DÉFIS ════════════════
  const NIVEAUX = [
    { n: 1, nom: 'Découverte', c: '#16a34a', desc: 'La chaîne énergétique et le fonctionnement, sans calcul.' },
    { n: 2, nom: 'Calculs', c: '#0ea5e9', desc: 'Débit, puissances et rendement à partir de vos mesures.' },
    { n: 3, nom: 'Expert', c: '#dc2626', desc: 'Oscilloscope, vitesse de rotation, vitesses du jet et de l’auget.' },
  ];
  const ENERGIES = ['Énergie cinétique de l’eau', 'Énergie mécanique de rotation', 'Énergie électrique', 'Énergie thermique'];
  const questions = (() => {
    if (niveau === 1) return [
      { id: 'e1', type: 'choix', q: 'Chaîne énergétique : quelle énergie arrive à la turbine par la conduite forcée ?', options: ENERGIES, bonne: 0 },
      { id: 'e2', type: 'choix', q: 'Quelle énergie la turbine transmet-elle à l’alternateur par l’arbre ?', options: ENERGIES, bonne: 1 },
      { id: 'e3', type: 'choix', q: 'Quelle énergie l’alternateur fournit-il à la charge ?', options: ENERGIES, bonne: 2 },
      { id: 'mes', type: 'choix', q: 'Quelles grandeurs faut-il mesurer en sortie de l’alternateur pour connaître la puissance électrique ?',
        options: ['Pression et débit', 'Tension et intensité', 'Fréquence seule'], bonne: 1 },
      { id: 'co', type: 'choix', q: 'Réglez la charge sur « circuit ouvert ». Pourquoi la puissance électrique est-elle nulle ?',
        options: ['I = 0 A donc P = 0 W', 'U = 0 V donc P = 0 W'], bonne: 0 },
      { id: 'cc', type: 'choix', q: 'Réglez la charge sur « court-circuit ». Pourquoi la puissance électrique est-elle nulle ?',
        options: ['I = 0 A donc P = 0 W', 'U = 0 V donc P = 0 W'], bonne: 1 },
      { id: 'umax', type: 'choix', q: 'Faites varier la charge. Pour quelle tension environ le rendement est-il le plus grand ?',
        options: ['vers 1 V', 'vers 5 V', 'vers 8,7 V (circuit ouvert)'], bonne: 1 },
      { id: 'vit', type: 'choix', q: 'Au rendement maximal (onglet « Vitesses »), la vitesse de l’auget vaut environ…',
        options: ['la vitesse du jet', 'la moitié de la vitesse du jet', 'le double de la vitesse du jet'], bonne: 1 },
    ];
    if (!releve) return [];
    const { t, pBar, U, I, f: fr, oq } = releve;
    const Qm = 1e-3 / t, Ph = pBar * 1e5 * Qm, Pe = U * I;
    if (niveau === 2) return [
      { id: 'Q', type: 'num', q: <>Débit <FormuleEnLigne>{M.QV}<mo>=</mo><mfrac><mi>V</mi><mrow><mi>Δ</mi><mi>t</mi></mrow></mfrac></FormuleEnLigne> (le seau de 1 L est rempli en {fmt(t, 1)} s)</>, unite: 'm³·s⁻¹', vrai: Qm, tol: 0.05,
        indice: <>Le débit volumique est le volume écoulé par unité de temps : Q<sub>V</sub> = V / Δt. Convertissez 1 L en m³ (1 L = 10⁻³ m³) et gardez Δt en secondes.</>,
        pieges: [[1 / t, '1 L = 10⁻³ m³ : convertissez le volume en m³.']], aide: 'Notation scientifique acceptée : pour 4,5 × 10⁻⁶, tapez 4,5e-6.' },
      { id: 'Ph', type: 'num', q: <>Puissance hydraulique P<sub>hyd</sub> = p × Q<sub>V</sub> (manomètre : {fmt(pBar, 2)} bar)</>, unite: 'W', vrai: Ph, tol: 0.05,
        suit: () => pBar * 1e5 * lireNombre(reps.Q),
        indice: <>P<sub>hyd</sub> = p × Q<sub>V</sub> avec p en pascals (1 bar = 10⁵ Pa) et Q<sub>V</sub> en m³·s⁻¹ (question 1).</>,
        pieges: [[pBar * Qm, '1 bar = 10⁵ Pa : convertissez la pression en pascals.']] },
      { id: 'Pe', type: 'num', q: <>Puissance électrique P<sub>élec</sub> = U × I (U = {fmt(U, 2)} V ; I = {fmt(I, 3)} A)</>, unite: 'W', vrai: Pe, tol: 0.05,
        indice: <>La puissance électrique est le produit de la tension par l’intensité : P<sub>élec</sub> = U × I (U en V, I en A, résultat en W).</> },
      { id: 'eta', type: 'num', q: <>Rendement <FormuleEnLigne><mi>η</mi><mo>=</mo><mfrac>{M.Pel}{M.Phyd}</mfrac></FormuleEnLigne></>, unite: '%', vrai: Pe / Ph * 100, tol: 0.05,
        suit: () => lireNombre(reps.Pe) / lireNombre(reps.Ph) * 100,
        indice: <>η = puissance utile / puissance reçue = P<sub>élec</sub> / P<sub>hyd</sub> (questions 2 et 3), multiplié par 100 pour l’exprimer en %.</>,
        pieges: [[Ph / Pe * 100, 'C’est l’inverse : puissance utile (électrique) sur puissance reçue (hydraulique).'], [Pe / Ph, 'Exprimez le rendement en pourcentage (× 100).']] },
    ];
    const Qm3 = arrondiSig(PR_Q_REF * oq / 80, 2), n = fr / PR_P, va = 2 * Math.PI * PR_R_ROUE * n, ve = Qm3 / (Math.PI * PR_R_JET ** 2);
    return [
      { id: 'pp', type: 'num', q: 'À basse vitesse, la turbine fait 10 tours en 4 s et le signal a une période T = 100 ms. Nombre de paires de pôles p = f / n',
        unite: '', vrai: 4, tol: 0,
        indice: <>La fréquence électrique est f = 1 / T = 1 / 0,100 s = 10 Hz et la vitesse de rotation n = 10 tours / 4 s = 2,5 tr·s⁻¹. Puis p = f / n.</>, pieges: [[0.25, 'C’est p = f / n, et non n / f.'], [1, 'n = 10 tours / 4 s = 2,5 tr·s⁻¹ et f = 1 / T = 10 Hz.']] },
      { id: 'f', type: 'num', q: <>Sur l'oscilloscope, mesurez la période T puis calculez f = 1 / T</>, unite: 'Hz', vrai: fr, tol: 0.10,
        indice: <>Lisez la période T sur l’oscilloscope (nombre de divisions × durée d’une division), convertissez-la en secondes, puis f = 1 / T.</>,
        pieges: [[1 / fr * 1000, 'Vous avez donné T en ms : la fréquence est f = 1 / T, avec T en secondes.'], [fr / 1000, 'T doit être en secondes : 1 ms = 10⁻³ s.']] },
      { id: 'n', type: 'num', q: 'Vitesse de rotation n = f / p', unite: 'tr·s⁻¹', vrai: n, tol: 0.10,
        suit: () => lireNombre(reps.f) / PR_P,
        indice: <>La fréquence f des tensions vaut n × p (p = 4 paires de pôles), donc n = f / p, avec f la fréquence de la question précédente.</>,
        pieges: [[fr * PR_P, 'C’est n = f / p (et non f × p).']] },
      { id: 'va', type: 'num', q: <>Vitesse de l'auget <FormuleEnLigne>{M.va}<mo>=</mo><mi>r</mi><mo>×</mo><mn>2</mn><mi>π</mi><mi>n</mi></FormuleEnLigne> (r = 4,0 cm)</>, unite: 'm·s⁻¹', vrai: va, tol: 0.10,
        suit: () => 2 * Math.PI * PR_R_ROUE * lireNombre(reps.n),
        indice: <>L’auget décrit un cercle de rayon r = 0,040 m à n tours par seconde : v<sub>a</sub> = r × ω = r × 2π × n, avec n en tr·s⁻¹ (question 3) et r en mètres.</>,
        pieges: [[va / (2 * Math.PI), 'N’oubliez pas 2π : 1 tr·s⁻¹ = 2π rad·s⁻¹.'], [va * 100, 'r doit être en mètres : 4,0 cm = 0,040 m.']] },
      { id: 've', type: 'num', q: <>Vitesse du jet <FormuleEnLigne>{M.ve}<mo>=</mo><mfrac>{M.QV}<mi>S</mi></mfrac></FormuleEnLigne> (jet de 2,0 mm de diamètre ; Q<sub>V</sub> = {sci(Qm3, 2)} m³·s⁻¹)</>, unite: 'm·s⁻¹', vrai: ve, tol: 0.05,
        indice: <>Le débit traverse la section du jet : Q<sub>V</sub> = v<sub>e</sub> × S, donc v<sub>e</sub> = Q<sub>V</sub> / S avec S = π r² et r = 1,0 mm = 1,0 × 10⁻³ m (le diamètre vaut 2,0 mm).</>,
        pieges: [[ve / 4, 'S = π r² avec r = 1,0 mm (le rayon, pas le diamètre).'], [ve * 1e-6, 'Le rayon doit être en mètres : 1,0 mm = 1,0 × 10⁻³ m.']] },
      { id: 'rap', type: 'num', q: <>Rapport <FormuleEnLigne><mfrac>{M.va}{M.ve}</mfrac></FormuleEnLigne></>, unite: '', vrai: va / ve, tol: 0.12,
        suit: () => lireNombre(reps.va) / lireNombre(reps.ve),
        indice: <>Divisez la vitesse de l’auget (question 4) par la vitesse du jet (question 5). Ce rapport n’a pas d’unité : on attend environ 0,5 au rendement maximal.</> },
    ];
  })();

  // Un élève qui arrondit correctement à 2 chiffres significatifs (écart relatif jusqu'à 5 % pour un résultat en 1,0…) doit être jugé juste.
  const TOL_MIN_2CS = 0.05;
  const juste = q => {
    const r = reps[q.id];
    if (q.type === 'choix') return r === q.bonne;
    const x = lireNombre(r);
    if (!isFinite(x)) return false;
    if (q.tol === 0 ? Math.round(x) === q.vrai : proche(x, q.vrai, Math.max(q.tol, TOL_MIN_2CS))) return true;
    const c = q.suit ? q.suit() : NaN;   // enchaînement cohérent avec ses propres réponses arrondies
    return isFinite(c) && proche(x, c, Math.max(q.tol, TOL_MIN_2CS));
  };
  const piege = q => {
    const x = lireNombre(reps[q.id]);
    if (!isFinite(x)) return 'Entrez une valeur numérique.';
    const pg = (q.pieges || []).find(([v]) => proche(x, v, Math.max(q.tol, 0.04)));
    if (pg) return pg[1];
    const cs = q.suit ? q.suit() : NaN;
    if (isFinite(cs) && !proche(x, cs, 0.05)) return `Refaites le calcul avec vos propres réponses précédentes : cela donne ${valeurAttendue(cs)} ${q.unite}.`;
    if (proche(x, q.vrai * 1000, 0.05) || proche(x, q.vrai / 1000, 0.05)) return 'Facteur 1000 : vérifiez les unités.';
    return x < q.vrai ? 'Votre valeur est trop petite : relisez l’indice et vos conversions.' : 'Votre valeur est trop grande : relisez l’indice et vos conversions.';
  };
  const score = questions.filter(juste).length;
  // Défi relevé (compte pour le niveau, voir avancement.js)
  const defiRelevé = mode === 'defi' && niveau >= 2 && verifie && questions.length > 0 && score === questions.length;
  useEffect(() => { if (defiRelevé) signalerDefi('defi-production1'); }, [defiRelevé]);
  useEffect(() => { if (mode === 'defi') ouvrirDefi('defi-production1'); }, [mode]);
  function demarrer(nv) { setNiveau(nv); setReps({}); setVerifie(false); setReleve(null); }
  const releveOk = !!seau.fini && ouv > 0 && R !== Infinity && R !== 0;
  function relever() {
    const r2 = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
    setReleve({ t: r2(seau.fini, 1), pBar: r2(p / 1e5, 2), U: r2(pt.U, 2), I: r2(pt.I, 3), f, oq: ouv, R });
    setReps({}); setVerifie(false);
  }

  const panneauReleve = niveau >= 2 && (
    <div style={{ ...box, background: 'white', marginBottom: 10 }}>
      <div style={{ fontSize: 13.5, color: TXT, lineHeight: 1.55, marginBottom: 6 }}>
        <strong>Votre manip :</strong> choisissez l'ouverture du robinet, mesurez le débit au seau, puis réglez une charge
        {niveau === 3 ? ' qui donne le rendement maximal (tracez votre courbe !)' : ''}. Relevez alors vos mesures.
        <strong> Ne touchez plus au robinet ensuite.</strong>
      </div>
      <button onClick={relever} disabled={!releveOk} style={{ ...btn(releveOk, '#0ea5e9'), opacity: releveOk ? 1 : 0.5 }}><Emo e="📋"/> Relever mes mesures</button>
      {!releveOk && <div style={{ fontSize: 12, color: TXT2, marginTop: 5 }}>
        Il faut avoir mesuré le débit au seau, et une charge qui n'est ni un court-circuit ni un circuit ouvert.
      </div>}
      {releve && (releve.oq !== ouv) && <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 5 }}>
        Attention : l'ouverture du robinet a changé depuis votre relevé ({releve.oq} %).
      </div>}
      {releve && <div style={{ fontSize: 13, marginTop: 6, fontFamily: 'monospace', lineHeight: 1.6 }}>
        seau : {fmt(releve.t, 1)} s ; p = {fmt(releve.pBar, 2)} bar<br/>U = {fmt(releve.U, 2)} V ; I = {fmt(releve.I, 3)} A ; charge {nomCharge(releve.R)}
      </div>}
    </div>
  );

  const listeQuestions = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {questions.map((q, k) => {
        const ok = verifie && juste(q);
        return (
          <div key={q.id} style={{ borderLeft: `3px solid ${verifie ? (ok ? '#16a34a' : '#dc2626') : BORDER}`, paddingLeft: 8 }}>
            <div style={{ fontSize: 14, color: TXT, fontWeight: 700, marginBottom: 5 }}>{k + 1}. {avecIndices(q.q)}</div>
            {q.type === 'choix' ? (
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {q.options.map((o, i) => <button key={i} onClick={() => { setReps(pr => ({ ...pr, [q.id]: i })); setVerifie(false); }}
                  style={petitBtn(reps[q.id] === i, '#0ea5e9')}>{o}</button>)}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input value={reps[q.id] || ''} placeholder="?" aria-label={`Réponse ${k + 1}`}
                  onChange={e => { const v = e.target.value; setReps(pr => ({ ...pr, [q.id]: v })); setVerifie(false); }} style={{ ...inp, width: 120 }}/>
                <span style={{ fontSize: 13, color: TXT2 }}>{q.unite}</span>
                {verifie && <span>{ok ? <><Emo e="✅"/></> : <><Emo e="❌"/></>}</span>}
              </div>
            )}
            {verifie && q.type === 'choix' && <span style={{ fontSize: 13 }}>{ok ? <> <Emo e="✅"/></> : <> <Emo e="❌"/></>}</span>}
            {q.type === 'num' && !ok && q.indice && <IndiceDefi>{q.indice}</IndiceDefi>}
            {q.aide && !verifie && <div style={{ fontSize: 12, color: TXT2, marginTop: 3 }}>{q.aide}</div>}
            {verifie && q.type === 'num' && !ok && piege(q) && (
              <div style={{ fontSize: 12.5, color: '#9a3412', background: '#fff7ed', border: '1px solid #fdba74', borderRadius: 6, padding: '4px 8px', marginTop: 4 }}>{piege(q)}</div>
            )}
            {verifie && q.type === 'num' && !ok && (reps[`vu_${q.id}`]
              ? <div style={{ fontSize: 12.5, color: TXT2, marginTop: 3 }}>Valeur attendue : {valeurAttendue(q.vrai)} {q.unite}</div>
              : <button onClick={() => setReps(pr => ({ ...pr, [`vu_${q.id}`]: true }))} style={{ fontSize: 12, marginTop: 3, background: 'none',
                  border: 'none', color: TXT2, textDecoration: 'underline', cursor: 'pointer', padding: 0 }}>voir la valeur attendue</button>)}
          </div>
        );
      })}
      {questions.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => setVerifie(true)} style={btn(true, '#16a34a')}><Emo e="✓"/> Vérifier</button>
          {verifie && <strong style={{ color: score === questions.length ? '#15803d' : TXT }}>{score} / {questions.length}{score === questions.length ? <> <Emo e="🎉"/></> : ''}</strong>}
        </div>
      )}
      {niveau === 2 && releve && <div style={{ fontSize: 12.5, color: TXT2 }}>
        Vos mesures ont 3 chiffres significatifs : donnez vos résultats avec 2 ou 3 chiffres significatifs.
      </div>}
      {niveau === 3 && releve && <div style={{ fontSize: 12.5, color: TXT2 }}>
        Rappels : 1 tr·s⁻¹ = 2π rad·s⁻¹ ; aire d'un disque S = π r². Donnez vos résultats avec 2 ou 3 chiffres significatifs.
      </div>}
    </div>
  );
  const nivInfo = NIVEAUX.find(x => x.n === niveau);
  const voletDefi = !niveau ? (
    <div>
      <div style={{ fontSize: 14, color: TXT, fontWeight: 700, marginBottom: 8 }}>Choisissez un niveau</div>
      {NIVEAUX.map(nv => (
        <button key={nv.n} onClick={() => demarrer(nv.n)} style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 8,
          padding: '9px 12px', borderRadius: 10, border: `1.5px solid ${nv.c}`, background: 'white', cursor: 'pointer' }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: nv.c }}>{nv.n}. {nv.nom}</div>
          <div style={{ fontSize: 13, color: TXT2, marginTop: 2 }}>{nv.desc}</div>
        </button>
      ))}
    </div>
  ) : (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'white', background: nivInfo.c, borderRadius: 6, padding: '3px 8px' }}>Niveau {niveau} : {nivInfo.nom}</span>
        <button onClick={() => setNiveau(null)} style={petitBtn(false)}>Changer de niveau</button>
      </div>
      {panneauReleve}
      {(niveau === 1 || releve) && listeQuestions}
    </>
  );

  // ════════════════ MISE EN PAGE ════════════════
  function changerMode(m) {
    setMode(m); if (m === 'guide') setOuv(80);
    // Exploration : tout est accessible mais replié (le titre de chaque volet résume l'état) ; défi et parcours : volets ouverts
    setOuverts(m === 'explore' ? { commandes: true, mesures: false, points: false, comprendre: false } : { commandes: true, mesures: true, points: true });
  }
  const choisirParcours = id => { setParcours(id); setOuv(80); setMode('guide'); };
  const finParcours = (
    <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {parcours === 1 && <button onClick={() => choisirParcours(2)} style={btn(true, ORANGE_GUIDE)}>Parcours 2 <Emo e="▶"/></button>}
      <button onClick={() => changerMode('explore')} style={btn(true, '#334155')}><Emo e="🔍"/> Explorer</button>
      <button onClick={() => changerMode('defi')} style={btn(true, '#0ea5e9')}><Emo e="🎯"/> Défi</button>
    </span>
  );
  const blocGraphe = (
    <div style={box}>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
        {onglets.map(([k, l]) => <button key={k} onClick={() => setOnglet(k)} style={petitBtn(ongletAff === k, '#334155')}>{l}</button>)}
      </div>
      {graphe}
      <div style={{ fontSize: 13, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>{legende}</div>
    </div>
  );
  return (
    <div style={{ ...cardStyle, textAlign: 'left' }}>
      <style>{`
        .pr-l1 { display: grid; gap: 12px; margin-bottom: 12px; grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); }
        .pr-l2 { display: grid; gap: 12px; align-items: start; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
        .pr-l2-defi { display: grid; gap: 12px; align-items: start; grid-template-columns: minmax(280px, 1fr) minmax(0, 2fr); }
        .pr-ex { display: grid; gap: 12px; align-items: start; grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); }
        @media (max-width: 900px) { .pr-l1, .pr-l2-defi, .pr-ex { grid-template-columns: minmax(0, 1fr); } }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <h2 style={{ margin: 0, fontSize: 18, color: TXT }}>Production 1 · Conduite forcée, turbine Pelton et alternateur</h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button onClick={() => changerMode('guide')} style={btn(mode === 'guide', ORANGE_GUIDE)}><Emo e="🧭"/> Parcours guidé</button>
          <button onClick={() => changerMode('explore')} style={btn(mode === 'explore', '#334155')}><Emo e="🔍"/> Exploration libre</button>
          <button onClick={() => changerMode('defi')} style={btn(mode === 'defi', '#0ea5e9')}><Emo e="🎯"/> Défi</button>
          <BoutonFiche page="production-1" couleur="#0284c7" style={btn(false, '#ea580c')} />
        </div>
      </div>

      <div className="pr-l1">
        <div style={box}>
          <div style={titreBox}>La maquette : de l'eau à l'électricité</div>
          <div className="es-schema-cadre">{schema}</div>
          <div className="es-schema-aide">↔ Faites glisser le schéma pour le voir en entier.</div>
          <div style={{ fontSize: 13, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>
            {enGuide ? <>L'élément encadré en orange est celui dont parle l'étape en cours. L'animation de la roue est très ralentie.</>
              : <>L'eau sous pression sort en jet et fait tourner la roue ; l'arbre entraîne l'alternateur, qui alimente la charge.
                L'animation de la roue est très ralentie : en vrai, elle fait plusieurs dizaines de tours par seconde.</>}
          </div>
        </div>
        {enGuide ? <div>
          <SelecteurParcours parcours={[[1, 'De l\u2019eau à l\u2019électricité'], [2, 'Rotation et vitesses']]} choix={parcours} setChoix={choisirParcours}/>
          <CarteParcours key={parcours} cle={parcours === 2 ? 'es1-production1-p2' : 'es1-production1'} etapes={ETAPES} etat={guide} setEtat={setGuide} fin={finParcours}/>
        </div> : mode === 'explore' ? <div>{section('commandes', `Commandes · robinet ${ouv} % · charge ${nomCharge(R)}`, commandes)}</div> : <div style={box}>{voletDefi}</div>}
      </div>

      {enGuide ? (
        <div className="pr-l2">
          {revele.graphe && blocGraphe}
          <div>
            {revele.seau && section('commandes', 'Commandes', commandes)}
            {revele.seau && section('mesures', 'Mesures', mesures)}
          </div>
          {revele.graphe && section('points', 'Mes points', mesPoints)}
        </div>
      ) : mode === 'explore' ? (
        <div className="pr-ex">
          {blocGraphe}
          <div>
            {section('mesures', 'Mesures', mesures)}
            {section('points', `Mes points (${points.length})`, mesPoints)}
            {section('comprendre', 'Comprendre et hypothèses', comprendre)}
          </div>
        </div>
      ) : (
        <div className="pr-l2-defi">
          <div>
            {section('commandes', 'Commandes', commandes)}
            {section('mesures', 'Mesures', mesures)}
            {section('points', 'Mes points', mesPoints)}
          </div>
          {blocGraphe}
        </div>
      )}
    </div>
  );
}
