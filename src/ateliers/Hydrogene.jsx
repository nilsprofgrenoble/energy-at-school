import { useState, useEffect, useRef, useMemo } from "react";
import { cardStyle, Graphe, fmt, sci, lireNombre, proche, CarteParcours, Cadre, ORANGE_GUIDE, useEtatPersistant, avecIndices, IndiceDefi, valeurAttendue, arrondiSig, FormuleEnLigne, modeOuverture } from "../commun";
import { BoutonFiche } from "../fiches/Fiche";
import { signalerDefi, ouvrirDefi } from "../avancement";
import { Emo, Pic } from '../Pictos';

// ====================================================
// ENERGY@SCHOOL — ATELIER HYDROGÈNE (ENSE3)
// Atelier 1 : la maquette « de l'eau à l'hydrogène »
// Atelier 2 : le banc de la pile à combustible
// Modèles calés sur les mesures des annexes A et B de l'atelier.
// ====================================================

import { DefsEnergie, FondLabo, Ombre } from "../Decor";
const H2_F = 96485;        // C/mol
const H2_VM = 24;          // L/mol, gaz à 20 °C
const H2_DH = 285e3;       // J/mol (enthalpie de formation de l'eau liquide)
const H2_ETA_F = 0.72;     // rendement faradique de l'électrolyseur de la maquette
const H2_TUBE = 20;        // mL, capacité d'un tube de stockage

const COUL = {
  h2: '#16a34a', o2: '#ca8a04', elec: '#2563eb', pile: '#dc2626', chaleur: '#ea580c',
  txt: '#0f172a', txt2: '#334155', bord: '#cbd5e1', fond: '#f8fafc',
};

// ── Maquette : électrolyseur alimenté par le panneau solaire ──
const I_EL_MAX = 0.17;                         // A, à pleine lumière (annexe A)
const iElec = ecl => I_EL_MAX * ecl / 100;
const uElec = i => (i > 0 ? 1.45 + 0.4 * i : 0); // 1,52 V pour 0,17 A (annexe A)

// ── Maquette : caractéristique de la petite pile, modèle lissé ajusté sur les points de l'annexe A ──
// U = E0 − A·ln(1 + i/i0) − R·i − m·(exp(n·i) − 1) : pertes d'activation, pertes ohmiques, pertes de transport de matière
const PAC_PTS = [[0, 0.77], [0.003, 0.76], [0.007, 0.75], [0.014, 0.73], [0.064, 0.65],
  [0.079, 0.41], [0.080, 0.23], [0.082, 0.09], [0.083, 0]];
const PAC = { E0: 0.77204, A: 0.070538, i0: 0.016419, R: 0.0047701, m: 2.6284e-9, n: 233.17 };
function uPac(i) {
  if (i <= 0) return PAC.E0;
  return Math.max(0, PAC.E0 - PAC.A * Math.log(1 + i / PAC.i0) - PAC.R * i - PAC.m * (Math.exp(PAC.n * i) - 1));
}
// Point de fonctionnement : intersection de U = f(I) et de la droite U = R·I
function pointPac(R) {
  let lo = 0, hi = 0.083;
  for (let k = 0; k < 50; k++) {
    const m = (lo + hi) / 2;
    if (uPac(m) - R * m > 0) lo = m; else hi = m;
  }
  const i = (lo + hi) / 2;
  return { i, u: R * i, p: R * i * i };
}
const CHARGES = [
  { id: '200', R: 200, nom: '200 Ω' }, { id: '100', R: 100, nom: '100 Ω' },
  { id: '50', R: 50, nom: '50 Ω' }, { id: '10', R: 10, nom: '10 Ω' },
  { id: '5', R: 5, nom: '5 Ω' }, { id: '3', R: 3, nom: '3 Ω' },
  { id: '1', R: 1, nom: '1 Ω' }, { id: 'moteur', R: 40.6, nom: 'Moteur' },
];

// ── Banc : pile de 10 cellules de 25 cm², modèle ajusté sur l'annexe B ──
const BANC_N = 10, BANC_S = 25;
const uBanc = i => 8.775 - 0.6688 * Math.log(1 + i / 0.1474) - 0.0377 * i;
const BANC_MESURES = [[0, 8.8], [0.2, 8.1], [0.52, 7.76], [0.72, 7.6], [1, 7.4], [2, 6.93], [3.01, 6.64],
  [4, 6.38], [5, 6.18], [6, 6], [7, 5.87], [8, 5.8], [9, 5.7], [10, 5.6]];
const U_TH = 1.48; // V : tension correspondant à ΔH = 285 kJ/mol (ΔH / 2F)

const MODULES = [
  { id: 'reservoir', nom: "Réservoir d'hydrure",
    role: "Stocke le dihydrogène, piégé dans un alliage métallique." },
  { id: 'detendeur', nom: 'Détendeur',
    role: 'Abaisse la pression du dihydrogène avant son entrée dans la pile.' },
  { id: 'capteurs', nom: 'Capteurs',
    role: 'Mesurent les paramètres de fonctionnement (débit, température…).' },
  { id: 'pac', nom: 'Pile à combustible',
    role: "Lieu de la réaction qui produit l'électricité (10 cellules empilées)." },
  { id: 'ventilateur', nom: 'Ventilateur',
    role: "Apporte le dioxygène de l'air et refroidit la pile." },
  { id: 'charge', nom: 'Charge électronique',
    role: 'Consomme le courant choisi et affiche I, U et P.' },
];

// ════════════════ COMPOSANT PRINCIPAL ════════════════
export function SimulationHydrogene() {
  const [atelier, setAtelier] = useState(1);        // 1 : maquette, 2 : banc
  const [mode, setMode] = useState(() => modeOuverture(['es1-hydrogene-a1', 'es1-hydrogene-a2']));        // 'guide' | 'explore' | 'defi'
  const [guide1, setGuide1] = useEtatPersistant('es1-hydrogene-a1', { etape: 0, reps: {}, verifs: {}, reussies: {} });
  const [guide2, setGuide2] = useEtatPersistant('es1-hydrogene-a2', { etape: 0, reps: {}, verifs: {}, reussies: {} });
  const [releveG, setReleveG] = useState(null);
  const [tDebutElec, setTDebutElec] = useState(null);   // instant du chronomètre en arrivant sur l'étape « Lancer l'électrolyse »
  useEffect(() => { if (mode === 'guide' && guide1.etape === 1) setTDebutElec(etat.t); }, [guide1.etape, mode]);
  const [modulesVus, setModulesVus] = useState([]);   // éléments du banc cliqués pendant l'étape « Les éléments du banc »
  useEffect(() => { if (mode === 'guide' && guide2.etape === 1) setModulesVus([]); }, [guide2.etape, mode]);
  const [ouverts, setOuverts] = useState({ commandes: true, mesures: true, module: true });

  // ── Maquette ──
  const [ecl, setEcl] = useState(100);
  const [elecOn, setElecOn] = useState(true);
  const [pacOn, setPacOn] = useState(false);
  const [chargeId, setChargeId] = useState('10');
  const [vitesse, setVitesse] = useState(10);
  const [marche, setMarche] = useState(false);
  const [etat, setEtat] = useState({ t: 0, vH2: 0, vO2: 0, eEl: 0, ePac: 0, hist: [[0, 0, 0]] });
  const [ongletG1, setOngletG1] = useState('volumes');

  // ── Banc ──
  const [iBanc, setIBanc] = useState(5);
  const [module, setModule] = useState(null);
  const [ongletG2, setOngletG2] = useState('ui');
  const [pCible, setPCible] = useState(1000);
  const [uCible, setUCible] = useState(24);

  // ── Défis ──
  const [niveau, setNiveau] = useState(null);
  const [reps, setReps] = useState({});
  const [verifie, setVerifie] = useState(false);
  const [releve, setReleve] = useState(null);       // mesures relevées par l'élève (maquette)
  const [cibleDefi, setCibleDefi] = useState({ P: 1000, U: 24 });

  const charge = CHARGES.find(c => c.id === chargeId);
  const iEl = elecOn ? iElec(ecl) : 0;
  const uEl = uElec(iEl);
  // Alimentation de la pile en gaz. Tubes presque vides : la pile ne peut consommer que ce que
  // l'électrolyseur produit au même moment (courant « équivalent » H2_ETA_F × I), sa tension chute.
  // Ce régime est stable : il évite le clignotement entre « pile en marche » et « pas de gaz ».
  const stock = etat.vH2 > 0.05 && etat.vO2 > 0.025;
  const iAppro = elecOn && etat.vH2 < H2_TUBE ? H2_ETA_F * iEl : 0;
  const gazDispo = stock || iAppro > 0;
  const affame = pacOn && !stock && iAppro > 0 && pointPac(charge.R).i > iAppro;
  const pt = !pacOn ? { i: 0, u: stock ? 0.77 : 0, p: 0 }
    : stock ? pointPac(charge.R)
    : iAppro > 0 ? (() => { const p0 = pointPac(charge.R), i = Math.min(p0.i, iAppro); return { i, u: charge.R * i, p: charge.R * i * i }; })()
    : { i: 0, u: 0, p: 0 };

  // ── Boucle de simulation (maquette) ──
  const refs = useRef({});
  refs.current = { iEl, uEl, pt, pacOn };
  useEffect(() => {
    if (!marche) return;
    let prec = performance.now(), id;
    const pas = now => {
      const dt = Math.min(0.1, (now - prec) / 1000) * vitesse; prec = now;
      const { iEl: ie, uEl: ue, pt: p } = refs.current;
      setEtat(e => {
        const prodH2 = ie > 0 && e.vH2 < H2_TUBE ? H2_ETA_F * ie / (2 * H2_F) * H2_VM * 1000 : 0; // mL/s
        const consH2 = Math.min(p.i / (2 * H2_F) * H2_VM * 1000, prodH2 + e.vH2 / dt); // on ne consomme pas plus que ce qu'il y a
        const vH2 = Math.max(0, Math.min(H2_TUBE, e.vH2 + (prodH2 - consH2) * dt));
        const vO2 = Math.max(0, Math.min(H2_TUBE, e.vO2 + (prodH2 - consH2) / 2 * dt));
        const t = e.t + dt;
        const hist = t - e.hist[e.hist.length - 1][0] >= 5 ? [...e.hist.slice(-400), [t, vH2, vO2]] : e.hist;
        return { t, vH2, vO2, eEl: e.eEl + ue * ie * dt, ePac: e.ePac + p.p * dt, hist };
      });
      id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [marche, vitesse]);

  function reinitialiser() {
    setMarche(false);
    setEtat({ t: 0, vH2: 0, vO2: 0, eEl: 0, ePac: 0, hist: [[0, 0, 0]] });
  }

  // Bilan d'énergie de l'électrolyse (gaz réellement stocké)
  const nH2 = etat.vH2 / 1000 / H2_VM;
  const eStock = nH2 * H2_DH;

  // Banc
  const uB = uBanc(iBanc), pB = uB * iBanc, uCell = uB / BANC_N, jB = iBanc / BANC_S, etaB = uCell / U_TH;
  const debitH2 = BANC_N * iBanc / (2 * H2_F) * H2_VM * 60; // L/min

  // ── Styles ──
  const { txt: TXT, txt2: TXT2, bord: BORDER, fond: BG } = COUL;
  const box = { background: BG, borderRadius: 10, padding: '10px 12px', border: `1px solid ${BORDER}` };
  const titreBox = { fontWeight: 700, fontSize: 14, color: TXT, marginBottom: 6 };
  const btn = (actif, c = '#16a34a') => ({ padding: '7px 14px', borderRadius: 999, cursor: 'pointer',
    fontWeight: 700, fontSize: 14, border: `1.5px solid ${actif ? c : BORDER}`,
    background: actif ? c : 'white', color: actif ? 'white' : TXT2 });
  const petitBtn = (actif, c) => ({ ...btn(actif, c), padding: '5px 10px', fontSize: 13 });
  const inp = { fontSize: 13, padding: '4px 8px', border: `1.5px solid ${BORDER}`, borderRadius: 6,
    background: 'white', color: TXT };
  const ligne = (k, v, c) => (
    <div key={typeof k === 'string' ? k : undefined} style={{ display: 'flex', justifyContent: 'space-between', gap: 8,
      padding: '5px 0', borderBottom: `1px dashed ${BORDER}`, fontSize: 14 }}>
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
        <input type="range" min={min} max={max} step={step} value={valeur}
          onChange={e => set(parseFloat(e.target.value))} style={{ width: '100%', accentColor: '#16a34a' }}/>
      </div>
    );
  }

  // ════════════════ PARCOURS GUIDÉS ════════════════
  const enGuide = mode === 'guide';
  const etape1 = guide1.etape, etape2 = guide2.etape;
  const vu1 = k => !enGuide || etape1 >= k, vu2 = k => !enGuide || etape2 >= k;
  const rev1 = { chrono: vu1(1), lampe: vu1(3), pile: vu1(10), caract: vu1(12), puissance: vu1(12) };
  const rev2 = { courant: vu2(3), ui: vu2(8), eta: vu2(9) };
  const rg = releveG;
  const Pg = rg ? rg.u * rg.i : null, Eg = rg ? Pg * rg.t : null, ng = rg ? rg.v / 1000 / H2_VM : null, Esg = ng != null ? ng * H2_DH : null;
  const releveGOk = etat.t >= 180 && iEl > 0 && ecl === 100 && !pacOn && etat.vH2 < H2_TUBE;
  const p10g = pointPac(10);
  const pile10 = pacOn && chargeId === '10' && stock;
  // Durée d'électrolyse depuis l'arrivée sur l'étape (si les tubes sont vidés entre-temps, on repart de zéro)
  const dureeElec = tDebutElec == null ? 0 : etat.t < tDebutElec ? etat.t : etat.t - tDebutElec;
  const ETAPES1 = [
    { titre: 'Stocker l’énergie du Soleil', focus: ['lampe', 'electro', 'pile'],
      texte: <>Le Soleil ne brille pas toujours quand on a besoin d'électricité. Une solution : utiliser l'électricité solaire
        pour fabriquer du <strong>dihydrogène</strong>, le stocker, puis le transformer à nouveau en électricité plus tard.
        La maquette fait tout le trajet : la <strong>lampe</strong> éclaire un <strong>panneau solaire</strong>, qui alimente un
        <strong> électrolyseur</strong> ; les gaz sont stockés dans deux tubes, puis une <strong>pile à combustible</strong> les
        recombine pour faire tourner un moteur.</>, tache: null },
    { titre: 'Lancer l’électrolyse', focus: ['electro'],
      texte: <>Le dihydrogène n'existe pas pur dans la nature : c'est un <strong>vecteur d'énergie</strong>, comme une batterie, il transporte et stocke l'énergie sans la créer.
        Les commandes sont apparues sous le schéma. Lancez le chronomètre (vous pouvez accélérer le temps × 60) et
        laissez l'électrolyse tourner au moins <strong>3 minutes</strong>. Regardez les bulles monter dans les tubes.</>,
      tache: { type: 'action', ok: dureeElec >= 180 && etat.vH2 > 0, consigne: `Durée : ${fmt(dureeElec / 60, 1)} min / 3 min` } },
    { titre: 'Deux gaz, une proportion', focus: ['tubes'],
      texte: <>L'électrolyse décompose l'eau : 2 H<sub>2</sub>O → 2 H<sub>2</sub> + O<sub>2</sub>. Comparez les deux tubes (onglet « Volumes de gaz » du graphique).</>,
      tache: { type: 'qcm', q: 'Quel tube se remplit le plus vite, et dans quelle proportion ?',
        options: ['Le tube de H₂ : V(H₂) ≈ 2 × V(O₂)', 'Le tube de O₂ : V(O₂) ≈ 2 × V(H₂)', 'Les deux au même rythme : V(H₂) ≈ V(O₂)'], bonne: 0,
        indice: ['Regardez les coefficients devant H₂ et O₂ dans l’équation.', 'Des volumes de gaz mesurés dans les mêmes conditions sont proportionnels aux quantités de matière.'],
        expl: 'L’équation l’annonce : 2 molécules de H₂ pour 1 molécule de O₂.' } },
    { titre: 'Le rôle de la lumière', focus: ['lampe'],
      texte: <>Le réglage de l'éclairement est apparu. Diminuez-le et observez l'intensité et la production de gaz.</>,
      tache: { type: 'qcm', q: 'Quand on diminue l’éclairement, la production de gaz…', options: ['augmente', 'diminue', 'ne change pas'], bonne: 1,
        indice: 'Regardez l’intensité I du courant quand la lumière baisse : le panneau solaire fournit-il plus ou moins de courant ?',
        expl: 'Moins de lumière, moins de courant : moins d’électrons pour décomposer l’eau.' } },
    { titre: 'Votre manip', focus: ['electro', 'tubes'],
      texte: <>Remettez la lampe à <strong>100 %</strong>, videz les tubes, puis relancez l'électrolyse au moins
        <strong> 3 minutes</strong> (pile débranchée). Relevez alors vos mesures : elles serviront aux calculs suivants.</>,
      tache: { type: 'action', label: '📋 Relever mes mesures', ok: !!rg && !releveGOk ? !!rg : !!rg,
        faire: () => setReleveG({ u: Math.round(uEl * 100) / 100, i: Math.round(iEl * 1000) / 1000, t: Math.round(etat.t), v: Math.round(etat.vH2 * 10) / 10 }),
        bloque: !rg && !releveGOk ? 'Conditions : lampe à 100 %, pile débranchée, au moins 3 min d’électrolyse, tube non plein.' : null,
        consigne: rg ? `U = ${fmt(rg.u, 2)} V ; I = ${fmt(rg.i, 3)} A ; Δt = ${rg.t} s ; V(H₂) = ${fmt(rg.v, 1)} mL` : null } },
    { titre: 'La puissance reçue', focus: ['electro'],
      texte: <>Avec vos mesures : U = {rg ? fmt(rg.u, 2) : '?'} V et I = {rg ? fmt(rg.i, 3) : '?'} A.</>,
      tache: { type: 'num', q: 'Puissance reçue par l’électrolyseur P = U × I', carnet: 'Puissance reçue P', unite: 'W', vrai: Pg, tol: 0.05,
        indice: 'Multipliez la tension U (en V) par l’intensité I (en A) : le résultat est en watts.' } },
    { titre: 'L’énergie consommée', focus: ['electro'],
      texte: <>L'électrolyse a duré Δt = {rg ? rg.t : '?'} s, avec une puissance P = {Pg != null ? fmt(Pg, 3) : '?'} W (étape précédente). L'énergie reçue vaut E = P × Δt.</>,
      tache: { type: 'num', q: 'Énergie électrique consommée E', carnet: 'Énergie consommée E', unite: 'J', vrai: Eg, tol: 0.05,
        indice: ['E = P × Δt, avec Δt en secondes pour obtenir des joules.', 'Une puissance de 1 W pendant 1 s donne 1 J.'],
        pieges: Eg ? [[Eg / 60, 'Δt doit être en secondes.']] : [] } },
    { titre: 'La quantité de dihydrogène', focus: ['tubes'],
      texte: <>Vous avez obtenu V(H<sub>2</sub>) = {rg ? fmt(rg.v, 1) : '?'} mL. À 20 °C, un gaz occupe V<sub>m</sub> = 24 L·mol⁻¹ :
        n = V / V<sub>m</sub>, avec V en litres (hypothèse : gaz parfait, à la pression atmosphérique).</>,
      tache: { type: 'num', q: <>Quantité de H<sub>2</sub> produite</>, carnet: 'Quantité de H₂ produite', unite: 'mol', vrai: ng, tol: 0.05,
        indice: ['Convertissez d’abord le volume en litres : 1 mL = 10⁻³ L.', <>n = <FormuleEnLigne><mfrac><mi>V</mi><msub><mi>V</mi><mi>m</mi></msub></mfrac></FormuleEnLigne>, avec V en L et V<sub>m</sub> = 24 L·mol⁻¹.</>],
        pieges: rg ? [[ng * 1000, 'Le volume doit être en litres : 1 mL = 10⁻³ L.'], [rg.v / 1000 / 22.4, '22,4 L·mol⁻¹ vaut à 0 °C ; à 20 °C, Vₘ = 24 L·mol⁻¹.']] : [],
        aide: 'Notation scientifique acceptée : pour 4,5 × 10⁻⁶, tapez 4,5e-6.' } },
    { titre: 'L’énergie stockée', focus: ['tubes'],
      texte: <>Chaque mole de dihydrogène stocke 285 kJ (c'est l'énergie que libère sa réaction avec le dioxygène). Vous avez produit n = {ng != null ? sci(ng) : '?'} mol (étape précédente).</>,
      tache: { type: 'num', q: <>Énergie stockée E<sub>stockée</sub> = n × 285 000 J·mol⁻¹</>, carnet: 'Énergie stockée', unite: 'J', vrai: Esg, tol: 0.05,
        indice: 'Multipliez la quantité de matière n (en mol) par 285 000 J par mole.',
        pieges: Esg ? [[Esg / 1000, '285 kJ·mol⁻¹ = 285 000 J·mol⁻¹.']] : [] } },
    { titre: 'Le rendement de l’électrolyseur', focus: ['electro'],
      texte: <>Le rendement compare l'énergie stockée à l'énergie consommée :{' '}
        <FormuleEnLigne><mi>η</mi><mo>=</mo><mfrac><msub><mi>E</mi><mtext>stockée</mtext></msub><msub><mi>E</mi><mtext>consommée</mtext></msub></mfrac></FormuleEnLigne>. Reprenez vos deux résultats : E<sub>stockée</sub> = {Esg != null ? fmt(Esg, 1) : '?'} J et
        E<sub>consommée</sub> = {Eg != null ? fmt(Eg, 1) : '?'} J.</>,
      tache: { type: 'num', q: 'Rendement de l’électrolyseur', carnet: false, unite: '%', vrai: Eg ? Esg / Eg * 100 : null, tol: 0.06,
        indice: ['Divisez l’énergie stockée par l’énergie consommée.', 'Multipliez par 100 pour obtenir un pourcentage.'],
        expl: 'Le reste de l’énergie électrique n’est pas perdu : l’énergie se conserve, ce qui n’est pas stocké dans le dihydrogène est dissipé en chaleur.',
        pieges: Eg ? [[Eg / Esg * 100, 'C’est l’inverse : énergie stockée sur énergie consommée.'], [Esg / Eg, 'Exprimez le rendement en pourcentage.']] : [] } },
    { titre: 'Rendre l’énergie : la pile', focus: ['pile', 'charge'],
      texte: <>Les commandes de la pile sont apparues. Branchez la pile (interrupteur) sur la charge de <strong>10 Ω</strong>.</>,
      tache: { type: 'action', ok: pile10, consigne: pile10 ? null : `${pacOn ? '✅' : '⬜'} pile branchée   ${chargeId === '10' ? '✅' : '⬜'} charge 10 Ω   ${stock ? '✅' : '⬜'} gaz en réserve` } },
    { titre: 'La puissance de la pile', focus: ['pile'],
      texte: <>Relevez la tension et l'intensité de la pile.</>,
      tache: { type: 'num', q: 'Puissance fournie par la pile P = U × I', unite: 'W', vrai: p10g.p, tol: 0.06,
        indice: ['Relevez U et I dans les mesures de la pile.', 'P = U × I, en watts (1 mW = 10⁻³ W).'],
        bloque: !pile10 ? 'La pile doit être branchée sur 10 Ω, avec du gaz en réserve.' : null,
        pieges: [[p10g.p * 1000, 'La réponse est demandée en W (1 mW = 10⁻³ W).']] } },
    { titre: 'La meilleure charge', focus: ['charge'],
      texte: <>Branchez la pile successivement sur 200 Ω, 50 Ω, 10 Ω puis 1 Ω et observez l'onglet « Pile : U = f(I) » : quand la résistance diminue, la pile débite plus de courant et sa tension baisse.
        L'onglet « Puissance » compare la puissance fournie pour chaque résistance.</>,
      tache: { type: 'qcm', q: 'Pour quelle charge la pile fournit-elle la plus grande puissance ?', options: ['200 Ω', '50 Ω', '10 Ω', '1 Ω'], bonne: 2,
        indice: ['Cherchez la barre la plus haute dans l’onglet « Puissance ».', 'Avec 200 Ω le courant est faible ; avec 1 Ω la tension s’effondre.'],
        expl: 'Avec 200 Ω le courant est trop faible, avec 1 Ω la tension s’effondre : le maximum est entre les deux.' } },
    { titre: 'Le bilan', focus: [],
      texte: <>La lampe éclaire un panneau solaire qui alimente l'électrolyseur : l'eau se décompose en H<sub>2</sub> (stocké) et O<sub>2</sub>. Rendement de l'électrolyseur : <FormuleEnLigne><mi>η</mi><mo>=</mo><mfrac><msub><mi>E</mi><mtext>stockée</mtext></msub><msub><mi>E</mi><mtext>consommée</mtext></msub></mfrac></FormuleEnLigne>, le reste part en chaleur.
        La pile à combustible rend l'énergie en recombinant H<sub>2</sub> et O<sub>2</sub> ; sa puissance est maximale pour une charge bien choisie (ici 10 Ω).
        Explorez librement la maquette, passez à l'atelier 2 (le banc de la pile) ou relevez le défi.</>, tache: null },
  ];
  const U10b = Math.round(uBanc(10) * 100) / 100;
  const ETAPES2 = [
    { titre: 'Une vraie pile à combustible', focus: ['pac'],
      texte: <>Le banc de l'ENSE3 utilise une pile de <strong>10 cellules</strong> empilées, alimentée en dihydrogène par un
        réservoir et en dioxygène par l'air. Votre objectif : mesurer ses performances et comprendre comment on la dimensionne.</>, tache: null },
    { titre: 'Les éléments du banc', focus: ['reservoir', 'detendeur', 'capteurs', 'ventilateur', 'charge'],
      texte: <>Cliquez sur au moins <strong>4 éléments</strong> du schéma pour découvrir leur rôle (le rôle s'affiche sous le schéma).</>,
      tache: { type: 'action', ok: modulesVus.length >= 4, consigne: `Éléments découverts : ${modulesVus.length} / 4` } },
    { titre: 'Le ventilateur', focus: ['ventilateur'],
      texte: <>Le ventilateur est au-dessus de la pile.</>,
      tache: { type: 'qcm', q: 'À quoi sert-il ?', options: ['À apporter le dioxygène de l’air et refroidir la pile', 'À pousser le dihydrogène', 'À mesurer le courant'], bonne: 0,
        indice: 'La pile consomme du dioxygène, qu’elle trouve dans l’air, et elle chauffe en fonctionnant.' } },
    { titre: 'Faire débiter la pile', focus: ['charge'],
      texte: <>Le réglage du courant est apparu. Demandez <strong>10 A</strong> à la pile.</>,
      tache: { type: 'action', ok: Math.abs(iBanc - 10) < 0.05, consigne: `Courant actuel : ${fmt(iBanc, 1)} A` } },
    { titre: 'La tension d’une cellule', focus: ['pac'],
      texte: <>La charge électronique affiche la tension de toute la pile : <strong>{fmt(U10b, 2)} V</strong> pour 10 cellules en série.</>,
      tache: { type: 'num', q: 'Tension aux bornes d’une cellule', carnet: 'Tension d’une cellule', unite: 'V', vrai: U10b / 10, tol: 0.05,
        bloque: Math.abs(iBanc - 10) >= 0.05 ? 'Remettez le courant à 10 A.' : null, pieges: [[U10b, 'Divisez par le nombre de cellules.']],
        indice: 'Les 10 cellules sont en série : leurs tensions s’additionnent. Divisez la tension totale par 10.' } },
    { titre: 'La densité de courant', focus: ['pac'],
      texte: <>Chaque cellule a une surface de <strong>25 cm²</strong>. On compare les piles avec la densité de courant J = I / S.</>,
      tache: { type: 'num', q: 'Densité de courant J', carnet: false, unite: 'A·cm⁻²', vrai: 0.4, tol: 0.05, pieges: [[2.5, 'C’est I / S, pas S / I.']],
        indice: ['J = I ÷ S, avec I = 10 A.', 'Chaque cellule a une surface S = 25 cm².'] } },
    { titre: 'La puissance', focus: ['charge'],
      texte: <>La pile débite 10 A sous {fmt(U10b, 2)} V.</>,
      tache: { type: 'num', q: 'Puissance électrique P = U × I', carnet: false, unite: 'W', vrai: U10b * 10, tol: 0.05,
        indice: 'P = U × I, avec la tension totale de la pile et I = 10 A.' } },
    { titre: 'Le rendement', focus: ['pac'],
      texte: <>Une cellule parfaite, qui transformerait toute l'énergie de la réaction en électricité, aurait une tension de
        <strong> 1,48 V</strong> (on le démontre avec la loi de Faraday). Le rendement vaut donc η = U<sub>cellule</sub> / 1,48 V. Reprenez la tension d'une cellule calculée plus haut : {fmt(U10b / 10, 3)} V.
        (Pourquoi 1,48 V et pas 1,23 V ? L'onglet « Comprendre » de l'exploration libre en discute.)</>,
      tache: { type: 'num', q: 'Rendement de la pile à 10 A', unite: '%', vrai: U10b / 10 / U_TH * 100, tol: 0.05,
        indice: ['η = U de la cellule ÷ 1,48 V.', 'Multipliez par 100 pour obtenir un pourcentage.'],
        pieges: [[U10b / U_TH * 100, 'Utilisez la tension d’une seule cellule.'], [U10b / 10 / U_TH, 'Exprimez le rendement en pourcentage.']] } },
    { titre: 'La caractéristique de la pile', focus: ['charge'],
      texte: <>Le graphique U = f(I) est apparu, avec les vraies mesures du banc. Faites varier le courant de 0 à 10 A.</>,
      tache: { type: 'qcm', q: 'Quand le courant augmente, la tension de la pile…', options: ['augmente', 'diminue', 'reste constante'], bonne: 1,
        indice: 'Faites varier le curseur de courant et regardez la courbe U = f(I).' } },
    { titre: 'Rendement ou puissance ?', focus: [],
      texte: <>Regardez les onglets « Rendement » et « P = f(I) ».</>,
      tache: { type: 'qcm', q: 'Le rendement de la pile est meilleur…', options: ['à faible courant', 'à fort courant', 'il ne dépend pas du courant'], bonne: 0,
        indice: 'Le rendement est proportionnel à la tension d’une cellule : quand est-elle la plus grande ?',
        expl: 'Mais à faible courant, la puissance est faible : il faut choisir entre rendement et puissance.' } },
    { titre: 'Le bilan', focus: [],
      texte: <>Une pile à combustible de 10 cellules en série : la tension totale est la somme des tensions des cellules. Le rendement <FormuleEnLigne><mi>η</mi><mo>=</mo><mfrac><msub><mi>U</mi><mtext>cellule</mtext></msub><mn>1,48 V</mn></mfrac></FormuleEnLigne> diminue quand le courant augmente, alors que la puissance augmente :
        il faut choisir entre rendement et puissance. Pour aller plus loin, l'exploration libre permet de dimensionner une pile réelle (nombre de cellules, surface) pour une puissance et une tension voulues.</>, tache: null },
  ];
  const et1 = ETAPES1[Math.min(etape1, ETAPES1.length - 1)], et2 = ETAPES2[Math.min(etape2, ETAPES2.length - 1)];
  const hl = id => enGuide && (atelier === 1 ? et1 : et2).focus.includes(id);

  // ════════════════ SCHÉMA : MAQUETTE ════════════════
  const afficheur = (x, y, texte, c) => (
    <g>
      <rect x={x} y={y} width="92" height="26" rx="5" fill="url(#ee-ecran)" stroke="#475569" strokeWidth="2"/>
      <text x={x + 46} y={y + 19} fontSize="16" fill={c} textAnchor="middle" fontFamily="monospace" fontWeight="700">{texte}</text>
    </g>
  );
  const interrupteur = (x, y, ferme, onClick, horizontal = false) => (
    <g onClick={onClick} style={{ cursor: 'pointer' }}>
      <rect x={x - 16} y={y - 16} width="32" height="32" fill="transparent"/>
      <circle cx={horizontal ? x - 10 : x} cy={horizontal ? y : y - 10} r="4.5" fill="url(#ee-bille)" stroke="#334155" strokeWidth="1.5"/>
      <circle cx={horizontal ? x + 10 : x} cy={horizontal ? y : y + 10} r="4.5" fill="url(#ee-bille)" stroke="#334155" strokeWidth="1.5"/>
      <line x1={horizontal ? x - 10 : x} y1={horizontal ? y : y - 10}
        x2={horizontal ? (ferme ? x + 10 : x + 7) : (ferme ? x : x + 9)}
        y2={horizontal ? (ferme ? y : y - 9) : (ferme ? y + 10 : y + 6)} stroke={ferme ? '#16a34a' : '#b91c1c'} strokeWidth="4" strokeLinecap="round"/>
    </g>
  );
  const tube = (x, v, couleur, nom, gauche) => {
    const yH = 40, hT = 108, hGaz = (v / H2_TUBE) * hT;
    return (
      <g>
        <rect x={x} y={yH} width="28" height={hT} fill="url(#ee-eau)" rx="4"/>
        <rect x={x} y={yH} width="28" height={hGaz} fill="#fff" opacity="0.7" rx="4"/>
        <rect x={x} y={yH + hGaz - 3} width="28" height="3" fill={couleur} opacity="0.7"/>
        <rect x={x} y={yH} width="28" height={hT} fill="url(#ee-verre)" rx="4"/>
        <rect x={x} y={yH} width="28" height={hT} fill="none" stroke="#475569" strokeWidth="2.2" rx="4"/>
        <rect x={x - 2} y={yH - 4} width="32" height="6" rx="3" fill="url(#ee-metal)" stroke="#475569" strokeWidth="1.3"/>
        {[0, 5, 10, 15, 20].map(g => (
          <line key={g} x1={x} y1={yH + (g / H2_TUBE) * hT} x2={x + 7} y2={yH + (g / H2_TUBE) * hT} stroke={TXT} strokeWidth="1"/>
        ))}
        {marche && iEl > 0 && v < H2_TUBE && [0, 1, 2].map(k => (
          <circle key={k} cx={x + 9 + k * 5} cy={yH + hT - 8} r="2.2" fill="white" stroke={couleur}>
            <animate attributeName="cy" from={yH + hT - 4} to={yH + hGaz + 4} dur={`${1.2 + k * 0.4}s`} repeatCount="indefinite"/>
          </circle>
        ))}
        <text x={gauche ? x - 6 : x + 34} y={yH + 22} fontSize="18" fontWeight="700" fill={couleur}
          textAnchor={gauche ? 'end' : 'start'} stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">{nom}</text>
        <text x={gauche ? x - 6 : x + 34} y={yH + 40} fontSize="15" fontWeight="700" fill={couleur}
          textAnchor={gauche ? 'end' : 'start'} stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">{fmt(v, 1)} mL</text>
      </g>
    );
  };
  const eclat = ecl / 100;
  const schemaMaquette = (
    <svg viewBox="0 0 640 300" role="img" aria-label="Maquette de la lampe à la pile à combustible"
      className="es-schema" style={{ borderRadius: 8, border: `1px solid ${BORDER}` }}>
      <DefsEnergie/>
      <defs><radialGradient id="hy-lampe"><stop offset="0" stopColor="#fffbeb"/><stop offset="0.6" stopColor="#fde047"/><stop offset="1" stopColor="#f59e0b"/></radialGradient>
        <linearGradient id="hy-pv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3b82f6"/><stop offset="1" stopColor="#1e3a8a"/></linearGradient>
        <radialGradient id="hy-lueur"><stop offset="0" stopColor="#fde047" stopOpacity="0.8"/><stop offset="1" stopColor="#fde047" stopOpacity="0"/></radialGradient></defs>
      <FondLabo W={640} H={300} ySol={272}/>
      <Ombre cx={320} cy={272} rx={310} ry={6}/>
      {/* Lampe */}
      <circle cx="42" cy="70" r="46" fill="url(#hy-lueur)" opacity={0.9 * eclat}/>
      <rect x="36" y="92" width="12" height="22" rx="3" fill="url(#ee-metal-h)" stroke="#475569" strokeWidth="1.5"/>
      <circle cx="42" cy="70" r="24" fill="url(#hy-lampe)" opacity={0.25 + 0.75 * eclat} stroke="#a16207" strokeWidth="2"/>
      {eclat > 0 && [0, 1, 2, 3, 4].map(k => {
        const a = (-40 + k * 20) * Math.PI / 180;
        return <line key={k} x1={42 + 30 * Math.cos(a)} y1={70 + 30 * Math.sin(a)} x2={42 + (30 + 22 * eclat) * Math.cos(a)}
          y2={70 + (30 + 22 * eclat) * Math.sin(a)} stroke="#eab308" strokeWidth="3" strokeLinecap="round"/>;
      })}
      <text x="42" y="132" fontSize="17" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">Lampe</text>
      {/* Panneau solaire */}
      <g transform="translate(100 52)">
        <rect x="-3" y="-3" width="70" height="86" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2" rx="5"/>
        <rect width="64" height="80" fill="url(#hy-pv)" rx="3"/>
        {[1, 2, 3].map(k => <line key={`h${k}`} x1="0" y1={k * 20} x2="64" y2={k * 20} stroke="#bfdbfe" strokeWidth="1.2"/>)}
        <line x1="32" y1="0" x2="32" y2="80" stroke="#bfdbfe" strokeWidth="1.2"/>
        <polygon points="0,0 28,0 0,34" fill="#fff" opacity="0.22"/>
      </g>
      <text x="132" y="150" fontSize="17" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">Panneau</text>
      <text x="132" y="167" fontSize="17" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">solaire</text>

      {/* Câbles panneau → électrolyseur */}
      <polyline points="164,80 205,80 205,128" fill="none" stroke={COUL.elec} strokeWidth="2.5"/>
      {interrupteur(205, 142, elecOn, () => setElecOn(v => !v))}
      <polyline points="205,156 205,190 226,190" fill="none" stroke={COUL.elec} strokeWidth="2.5"/>
      <polyline points="132,132 132,180 150,180 150,222 226,222" fill="none" stroke={COUL.elec} strokeWidth="2.5"/>
      {/* Électrolyseur et tubes */}
      {tube(236, etat.vH2, COUL.h2, 'H₂', true)}
      {tube(296, etat.vO2, COUL.o2, 'O₂')}
      <rect x="226" y="152" width="112" height="84" rx="8" fill="url(#ee-eau)" stroke="#475569" strokeWidth="2.2"/>
      <rect x="226" y="152" width="112" height="84" rx="8" fill="url(#ee-verre)"/>
      <rect x="236" y="164" width="92" height="46" rx="5" fill="#fff" opacity="0.88"/>
      <text x="282" y="184" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">Électro-</text>
      <text x="282" y="202" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">lyseur</text>
      {afficheur(186, 244, `${fmt(uEl, 2)} V`, '#93c5fd')}
      {afficheur(286, 244, `${fmt(iEl, 3)} A`, '#93c5fd')}

      {/* Tuyaux de gaz vers la pile */}
      <polyline points="250,40 250,20 474,20 474,152" fill="none" stroke={COUL.h2} strokeWidth="5" opacity="0.8"/>
      <polyline points="310,40 310,30 434,30 434,152" fill="none" stroke={COUL.o2} strokeWidth="5" opacity="0.8"/>
      {/* Pile à combustible */}
      <rect x="400" y="152" width="110" height="84" rx="8" fill="url(#ee-rouge)" stroke="#7f1d1d" strokeWidth="2.2"/>
      {Array.from({ length: 9 }, (_, k) => <line key={k} x1={410 + k * 11} y1="156" x2={410 + k * 11} y2="232" stroke="#fff" strokeWidth="1.3" opacity="0.4"/>)}
      <rect x="408" y="164" width="94" height="46" rx="5" fill="#fff" opacity="0.9"/>
      <text x="455" y="184" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">Pile à</text>
      <text x="455" y="202" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">combustible</text>
      {afficheur(404, 244, `${fmt(pt.u, 2)} V`, '#fca5a5')}
      {afficheur(504, 244, `${fmt(pt.i, 3)} A`, '#fca5a5')}
      {/* Câbles pile → charge */}
      <polyline points="500,172 520,172" fill="none" stroke={COUL.pile} strokeWidth="2.5"/>
      {interrupteur(536, 172, pacOn, () => setPacOn(v => !v), true)}
      <polyline points="552,172 572,172 572,178" fill="none" stroke={COUL.pile} strokeWidth="2.5"/>
      <polyline points="500,222 606,222 606,214" fill="none" stroke={COUL.pile} strokeWidth="2.5"/>
      {/* Charge */}
      {charge.id === 'moteur' ? (
        <g>
          <circle cx="589" cy="196" r="22" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2.2"/><circle cx="589" cy="196" r="16" fill="#fff" stroke="#94a3b8"/>
          <text x="589" y="202" fontSize="17" fontWeight="700" fill={TXT} textAnchor="middle">M</text>
          <g transform="translate(589 140)">
            <g>
              {[0, 120, 240].map(a => <ellipse key={a} cx="0" cy="-14" rx="5.5" ry="14" fill="url(#ee-metal-h)" stroke="#64748b" strokeWidth="1" transform={`rotate(${a})`}/>)}
              {pt.i > 0.005 && <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="0.6s" repeatCount="indefinite"/>}
            </g>
            <circle r="5" fill="url(#ee-bille)" stroke="#334155" strokeWidth="1.5"/>
          </g>
        </g>
      ) : (
        <g>
          <rect x="566" y="178" width="46" height="36" rx="5" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2"/><rect x="571" y="183" width="36" height="26" rx="3" fill="#fff"/>
          <text x="589" y="201" fontSize="15" fontWeight="700" fill={TXT} textAnchor="middle">{charge.nom}</text>
        </g>
      )}
      <text x="589" y="110" fontSize="17" fontWeight="700" fill={TXT} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">Charge</text>
      
      <text x="320" y="292" fontSize="14.5" fill={TXT2} textAnchor="middle" stroke="#fffaf3" strokeWidth="3" paintOrder="stroke">
        Chronomètre : {fmt(etat.t / 60, 1)} min{marche ? ` (accéléré × ${vitesse})` : ''}
      </text>
      <Cadre actif={hl('lampe')} x={10} y={36} w={170} h={140}/>
      <Cadre actif={hl('tubes')} x={180} y={12} w={190} h={142}/>
      <Cadre actif={hl('electro')} x={180} y={12} w={190} h={272}/>
      <Cadre actif={hl('pile')} x={394} y={146} w={122} h={130}/>
      <Cadre actif={hl('charge')} x={552} y={104} w={82} h={136}/>
    </svg>
  );

  // ════════════════ SCHÉMA : BANC ════════════════
  const actifM = id => module === id;
  const cadreModule = (id, x, y, w, h) => (
    <rect x={x} y={y} width={w} height={h} rx="8" fill={actifM(id) ? '#fef9c3' : 'transparent'}
      stroke={actifM(id) ? '#ca8a04' : 'transparent'} strokeWidth="2.5" strokeDasharray="6 3"
      onClick={() => { setModule(m => (m === id ? null : id)); if (enGuide && atelier === 2 && etape2 === 1) setModulesVus(l => (l.includes(id) ? l : [...l, id])); }} style={{ cursor: 'pointer' }}/>
  );
  const dureeHelice = iBanc > 0.05 ? Math.max(0.2, 2.5 - iBanc * 0.22) : 0;
  const schemaBanc = (
    <svg viewBox="0 0 400 366" role="img" aria-label="Banc de la pile à combustible"
      className="es-schema-compact" style={{ background: 'linear-gradient(#fffaf3, #f1e6d6)', borderRadius: 8, border: `1px solid ${BORDER}` }}>
      <DefsEnergie/>
      {cadreModule('reservoir', 6, 34, 108, 88)}
      {cadreModule('detendeur', 130, 34, 68, 88)}
      {cadreModule('capteurs', 214, 34, 118, 88)}
      {cadreModule('ventilateur', 192, 138, 92, 78)}
      {cadreModule('pac', 284, 138, 112, 134)}
      {cadreModule('charge', 6, 138, 152, 172)}
      <g pointerEvents="none">
        {/* Tuyau H2 : réservoir → détendeur → capteurs → haut de la pile */}
        <line x1="104" y1="62" x2="130" y2="62" stroke="#dc2626" strokeWidth="6"/>
        <line x1="182" y1="62" x2="356" y2="62" stroke="#dc2626" strokeWidth="6"/>
        <line x1="356" y1="62" x2="356" y2="134" stroke="#dc2626" strokeWidth="6"/>
        <polygon points="348,128 356,142 364,128" fill="#dc2626"/>
        <text x="190" y="52" fontSize="16" fontWeight="700" fill="#dc2626">H₂</text>
        {/* Réservoir */}
        <rect x="14" y="44" width="90" height="36" rx="16" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2"/>
        <rect x="14" y="44" width="16" height="36" rx="6" fill="url(#ee-rouge)" stroke="#7f1d1d" strokeWidth="1.5"/>
        <rect x="88" y="44" width="16" height="36" rx="6" fill="url(#ee-rouge)" stroke="#7f1d1d" strokeWidth="1.5"/>
        <rect x="34" y="48" width="50" height="6" rx="3" fill="#fff" opacity="0.7"/>
        <text x="60" y="104" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">Réservoir</text>
        {/* Détendeur */}
        <circle cx="156" cy="62" r="19" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2"/><circle cx="156" cy="62" r="14" fill="url(#ee-cadran)" stroke="#94a3b8"/>
        <line x1="156" y1="62" x2="166" y2="54" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round"/><circle cx="156" cy="62" r="2.5" fill="#0f172a"/>
        <text x="156" y="104" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">Détendeur</text>
        {/* Capteurs */}
        <rect x="228" y="46" width="90" height="32" rx="6" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2"/><rect x="233" y="50" width="80" height="24" rx="3" fill="#fff" opacity="0.9"/>
        <text x="273" y="68" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">débit, T</text>
        <text x="273" y="104" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">Capteurs</text>
        {/* Ventilateur */}
        <g transform="translate(238 168)">
          <circle r="24" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2"/><circle r="19" fill="#f8fafc" stroke="#94a3b8"/>
          <g>
            {[0, 90, 180, 270].map(a => <ellipse key={a} cx="0" cy="-10" rx="5" ry="10" fill="#60a5fa" stroke="#1d4ed8" strokeWidth="1" transform={`rotate(${a})`}/>)}
            {dureeHelice > 0 && <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur={`${dureeHelice}s`} repeatCount="indefinite"/>}
          </g>
        </g>
        <line x1="262" y1="168" x2="284" y2="168" stroke="#60a5fa" strokeWidth="4"/>
        <text x="238" y="208" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">Ventilateur</text>
        {/* Pile : 10 cellules */}
        <rect x="296" y="142" width="96" height="82" rx="5" fill="url(#ee-rouge)" stroke="#7f1d1d" strokeWidth="2.2"/>
        {Array.from({ length: BANC_N + 1 }, (_, k) => (
          <line key={k} x1={302 + k * 8.4} y1="146" x2={302 + k * 8.4} y2="220" stroke="#fff" strokeWidth="1.8" opacity="0.55"/>
        ))}
        <text x="352" y="244" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">Pile</text>
        <text x="352" y="262" fontSize="16" fill={TXT2} textAnchor="middle">10 cellules</text>
        {/* Câbles pile → charge */}
        <polyline points="308,224 308,274 82,274 82,258" fill="none" stroke={COUL.pile} strokeWidth="2.5"/>
        <polyline points="296,220 158,220" fill="none" stroke={COUL.elec} strokeWidth="2.5"/>
        {/* Charge électronique */}
        <rect x="14" y="146" width="136" height="112" rx="8" fill="url(#ee-metal)" stroke="#475569" strokeWidth="2.2"/>
        {afficheur(36, 154, `${fmt(iBanc, 2)} A`, '#fca5a5')}
        {afficheur(36, 186, `${fmt(uB, 2)} V`, '#93c5fd')}
        {afficheur(36, 218, `${fmt(pB, 1)} W`, '#86efac')}
        <text x="82" y="300" fontSize="16" fontWeight="700" fill={TXT} textAnchor="middle">Charge</text>
        <text x="200" y="336" fontSize="16" fill={TXT2} textAnchor="middle">Cliquez sur un élément du banc</text>
        <text x="200" y="356" fontSize="16" fill={TXT2} textAnchor="middle">pour savoir à quoi il sert.</text>
      </g>
    </svg>
  );

  // ════════════════ GRAPHIQUES ════════════════
  const ptsPac = Array.from({ length: 401 }, (_, k) => [k * 0.0835 / 400, uPac(k * 0.0835 / 400)]);   // pas fin : la chute finale est raide
  const grapheMaquette = (() => {
    if (ongletG1 === 'volumes') {
      const tMax = Math.max(10, Math.ceil(etat.t / 60 / 5) * 5);
      const pts = [...etat.hist, [etat.t, etat.vH2, etat.vO2]];
      return <Graphe xMax={tMax} yMax={H2_TUBE} xLabel="t (min)" yLabel="Volume de gaz (mL)"
        courbes={[{ pts: pts.map(p => [p[0] / 60, p[1]]), color: COUL.h2, label: 'dihydrogène H₂' },
          { pts: pts.map(p => [p[0] / 60, p[2]]), color: COUL.o2, label: 'dioxygène O₂' }]}/>;
    }
    if (ongletG1 === 'caract') {
      const R = charge.R, iMax = 0.09;
      const pOp = pointPac(R);
      return <Graphe xMax={iMax} yMax={0.9} xLabel="I (A)" yLabel="U (V)"
        courbes={[{ pts: ptsPac, color: COUL.pile, label: 'pile (modèle)' },
          { pts: [[0, 0], [Math.min(iMax, 0.9 / R), Math.min(0.9, R * iMax)]], color: TXT2, dash: '5 4', label: `charge : U = R × I` }]}
        points={[...PAC_PTS.map(([i, u]) => ({ x: i, y: u, color: TXT, fill: 'white', r: 3.5 })),
          ...(pacOn && pt.i > 0 ? [{ x: pt.i, y: pt.u, color: TXT, fill: '#fde047', r: 6 }] : [])]}/>;
    }
    const barres = CHARGES.filter(c => c.id !== 'moteur').map(c => ({
      label: c.nom, val: pointPac(c.R).p * 1000, color: COUL.pile, fort: c.id === chargeId }));
    return <Graphe xMax={1} yMax={50} xLabel="Résistance de charge" yLabel="Puissance de la pile (mW)" barres={barres}/>;
  })();

  const ptsBanc = Array.from({ length: 101 }, (_, k) => k / 10);
  const grapheBanc = (() => {
    const zones = [{ x0: 0, x1: 2, color: '#7c3aed', label: 'activation' }, { x0: 2, x1: 10, color: '#2563eb', label: 'zone ohmique' }];
    if (ongletG2 === 'ui') return <Graphe xMax={10} yMax={10} xLabel="I (A)" yLabel="U de la pile (V)" zones={zones}
      courbes={[{ pts: ptsBanc.map(i => [i, uBanc(i)]), color: COUL.pile, label: 'modèle' }]}
      points={[...BANC_MESURES.map(([i, u]) => ({ x: i, y: u, color: TXT, fill: 'white', r: 3.5 })),
        { x: iBanc, y: uB, color: TXT, fill: '#fde047', r: 6.5 }]}/>;
    if (ongletG2 === 'pi') return <Graphe xMax={10} yMax={60} xLabel="I (A)" yLabel="P (W)"
      courbes={[{ pts: ptsBanc.map(i => [i, i * uBanc(i)]), color: '#16a34a', label: 'P = U × I' },
        { pts: [[0, 0], [10, 10 * uBanc(0.01) ]], color: '#94a3b8', dash: '5 4', label: 'si U restait constante' }]}
      points={[{ x: iBanc, y: pB, color: TXT, fill: '#fde047', r: 6.5 }]}/>;
    return <Graphe xMax={10} yMax={70} xLabel="I (A)" yLabel="Rendement de la pile (%)"
      courbes={[{ pts: ptsBanc.map(i => [i, uBanc(i) / BANC_N / U_TH * 100]), color: '#7c3aed', label: 'η = U cellule / 1,48 V' }]}
      points={[{ x: iBanc, y: etaB * 100, color: TXT, fill: '#fde047', r: 6.5 }]}/>;
  })();

  // ════════════════ VOLETS D'EXPLORATION ════════════════
  const menuH = (libelle, valeur, onChange, options) => (
    <label style={{ display: 'block', fontSize: 13.5, color: TXT2, fontWeight: 700, marginBottom: 8 }}>{libelle}
      <select value={valeur} onChange={e => onChange(e.target.value)}
        style={{ display: 'block', width: '100%', minHeight: 42, marginTop: 3, fontSize: 15, padding: '6px 8px', border: `1.5px solid ${BORDER}`, borderRadius: 8, background: 'white', color: TXT }}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
  const commandesMaquette = (
    <>
      {!rev1.chrono && <div style={{ fontSize: 13, color: TXT2 }}>Les commandes apparaîtront au fil du parcours.</div>}
      {rev1.lampe && curseur("Éclairement de la lampe", ecl, setEcl, 0, 100, 5, '%')}
      {rev1.chrono && <><div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
        <button onClick={() => setMarche(m => !m)} style={btn(true, marche ? '#d97706' : '#16a34a')}>
          {marche ? <><Emo e="⏸"/> Pause</> : <><Emo e="▶"/> Lancer le chrono</>}
        </button>
        <button onClick={reinitialiser} style={btn(false)}>↺ Vider les tubes</button>
      </div>
      {enGuide ? <>
      <div style={{ fontSize: 12, color: TXT2, fontWeight: 700, marginBottom: 3 }}>Vitesse du temps</div>
      <div style={{ display: 'flex', gap: 5, marginBottom: 10 }}>
        {[1, 10, 60].map(v => <button key={v} onClick={() => setVitesse(v)} style={petitBtn(vitesse === v)}>× {v}</button>)}
      </div></> : menuH('Vitesse du temps (1 s réelle = … s simulées)', vitesse, v => setVitesse(+v), [1, 10, 60].map(v => [v, `× ${v}`]))}
      </>}
      {rev1.pile && <><div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 10 }}>
        <button onClick={() => setElecOn(v => !v)} style={petitBtn(elecOn, COUL.elec)}>
          {elecOn ? <><Emo e="🔌"/> Électrolyseur branché</> : <><Emo e="🔌"/> Électrolyseur débranché</>}
        </button>
        <button onClick={() => setPacOn(v => !v)} style={petitBtn(pacOn, COUL.pile)}>
          {pacOn ? <><Emo e="🔌"/> Pile branchée sur la charge</> : <><Emo e="🔌"/> Pile débranchée</>}
        </button>
      </div>
      {enGuide ? <>
      <div style={{ fontSize: 12, color: TXT2, fontWeight: 700, marginBottom: 3 }}>Charge branchée sur la pile</div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {CHARGES.map(c => <button key={c.id} onClick={() => setChargeId(c.id)}
          style={{ ...petitBtn(chargeId === c.id, COUL.pile), padding: '3px 8px' }}>{c.nom}</button>)}
      </div></> : menuH('Charge branchée sur la pile', chargeId, setChargeId, CHARGES.map(c => [c.id, c.nom]))}
      </>}
      {pacOn && affame && (
        <div style={{ fontSize: 12.5, color: '#b45309', marginTop: 8 }}>
          Les tubes sont presque vides : la pile ne consomme que le gaz produit à l'instant par l'électrolyseur,
          sa tension et sa puissance sont réduites.
        </div>
      )}
      {pacOn && !gazDispo && (
        <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 8 }}>
          La pile n'a pas de gaz : produisez d'abord du dihydrogène et du dioxygène.
        </div>
      )}
    </>
  );
  const mesuresMaquette = (
    <>
      {ligne('Durée', `${fmt(etat.t, 0)} s (${fmt(etat.t / 60, 1)} min)`)}
      {ligne(<>Électrolyseur : tension U</>, `${fmt(uEl, 2)} V`, COUL.elec)}
      {ligne(<>Électrolyseur : intensité I</>, `${fmt(iEl, 3)} A`, COUL.elec)}
      {!enGuide && ligne(<>Électrolyseur : puissance P = U × I</>, `${fmt(uEl * iEl, 3)} W`, COUL.elec)}
      {ligne(<>Volume de H<sub>2</sub></>, `${fmt(etat.vH2, 1)} mL`, COUL.h2)}
      {ligne(<>Volume de O<sub>2</sub></>, `${fmt(etat.vO2, 1)} mL`, COUL.o2)}
      {rev1.pile && ligne(<>Pile : tension U</>, `${fmt(pt.u, 2)} V`, COUL.pile)}
      {rev1.pile && ligne(<>Pile : intensité I</>, `${fmt(pt.i, 3)} A`, COUL.pile)}
      {!enGuide && ligne(<>Pile : puissance P = U × I</>, `${fmt(pt.p * 1000, 1)} mW`, COUL.pile)}
    </>
  );
  const bilanMaquette = (
    <>
      {ligne("Énergie électrique consommée par l'électrolyseur", `${fmt(etat.eEl, 0)} J`, COUL.elec)}
      {ligne(<>Quantité de H<sub>2</sub> stockée n = V / V<sub>m</sub></>, `${sci(nH2)} mol`, COUL.h2)}
      {ligne(<>Énergie chimique stockée n × 285 kJ·mol⁻¹</>, `${fmt(eStock, 0)} J`, COUL.h2)}
      {ligne("Rendement de l'électrolyseur", etat.eEl > 1 ? `${fmt(eStock / etat.eEl * 100, 0)} %` : '—', COUL.chaleur)}
      {ligne('Énergie électrique rendue par la pile', `${fmt(etat.ePac, 1)} J`, COUL.pile)}
      <div style={{ fontSize: 11.5, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>
        L'énergie qui manque n'a pas disparu : elle est partie en chaleur dans l'électrolyseur et dans la pile.
        V<sub>m</sub> = 24 L·mol⁻¹ pour un gaz à 20 °C.
      </div>
    </>
  );
  const comprendreMaquette = (
    <div style={{ fontSize: 12.5, color: TXT, lineHeight: 1.65 }}>
      <div><strong>Électrolyse</strong> (on stocke) : 2 H<sub>2</sub>O → 2 H<sub>2</sub> + O<sub>2</sub></div>
      <div style={{ paddingLeft: 10, color: TXT2 }}>
        cathode (–) : 2 H⁺ + 2 e⁻ → H<sub>2</sub> ; anode (+) : H<sub>2</sub>O → 2 H⁺ + ½ O<sub>2</sub> + 2 e⁻
      </div>
      <div style={{ marginTop: 4 }}><strong>Pile</strong> (on restitue) : 2 H<sub>2</sub> + O<sub>2</sub> → 2 H<sub>2</sub>O</div>
      <div style={{ marginTop: 6, color: TXT2 }}>
        Il faut 2 électrons pour produire une molécule de H<sub>2</sub>, et 4 pour une molécule de O<sub>2</sub> :
        c'est pourquoi on obtient deux fois plus de dihydrogène que de dioxygène.
        Loi de Faraday : n(e⁻) = I × Δt / F, avec F = 96 485 C·mol⁻¹.
      </div>
      <div style={{ marginTop: 6, color: TXT2 }}>
        Le dihydrogène n'est pas une source d'énergie : c'est un <strong>vecteur</strong>. Il stocke l'énergie
        électrique du panneau solaire pour la rendre plus tard, grâce à la pile.
      </div>
    </div>
  );

  const commandesBanc = (
    <>
      {rev2.courant ? curseur('Courant demandé à la pile', iBanc, setIBanc, 0, 10, 0.1, 'A', 1)
        : <div style={{ fontSize: 13, color: TXT2, marginBottom: 6 }}>Le réglage du courant apparaîtra au fil du parcours.</div>}
      {ligne('Courant I', `${fmt(iBanc, 1)} A`, COUL.pile)}
      {ligne('Tension de la pile U', `${fmt(uB, 2)} V`, COUL.elec)}
      {!enGuide && <>
      {ligne('Puissance P = U × I', `${fmt(pB, 1)} W`, '#16a34a')}
      {ligne('Tension par cellule (10 cellules)', `${fmt(uCell, 3)} V`)}
      {ligne('Densité de courant J = I / 25 cm²', `${fmt(jB, 2)} A·cm⁻²`)}
      {ligne('Rendement de la pile', `${fmt(etaB * 100, 0)} %`, '#7c3aed')}
      {ligne(<>Consommation de H<sub>2</sub></>, `${fmt(debitH2, 2)} L·min⁻¹`, COUL.h2)}
      <div style={{ fontSize: 12.5, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>
        Rendement = tension d'une cellule / 1,48 V : voir « D'où vient 1,48 V ? ».
      </div></>}
    </>
  );
  const origine148 = (
    <div style={{ fontSize: 13.5, color: TXT, lineHeight: 1.65 }}>
      <div>Pendant une durée Δt, une cellule débite le courant I, donc la charge I × Δt.</div>
      <div><strong>Loi de Faraday</strong> : 2 électrons par molécule de H<sub>2</sub>, donc
        n(H<sub>2</sub>) = I × Δt / (2F) consommé.</div>
      <div><strong>Énergie chimique</strong> libérée par la réaction : E<sub>chim</sub> = n(H<sub>2</sub>) × ΔH = I × Δt × ΔH / (2F).</div>
      <div><strong>Énergie électrique</strong> fournie : E<sub>élec</sub> = U<sub>cellule</sub> × I × Δt.</div>
      <div style={{ margin: '6px 0', padding: '6px 10px', background: 'white', border: `1px solid ${BORDER}`, borderRadius: 6 }}>
        η = E<sub>élec</sub> / E<sub>chim</sub> = U<sub>cellule</sub> / (ΔH / 2F), avec
        ΔH / 2F = 285 000 / (2 × 96 485) ≈ <strong>1,48 V</strong>.
      </div>
      <div style={{ color: TXT2 }}>
        I × Δt se simplifie : 1,48 V est la tension qu'aurait une cellule qui transformerait toute l'énergie
        de la réaction en électricité. La tension réelle, plus faible, dit directement quelle part est récupérée.
      </div>
      <div style={{ color: TXT2, marginTop: 6 }}>
        Une précaution : on suppose que tout le dihydrogène consommé réagit (pas de fuite ni de purge).
      </div>
      <div style={{ marginTop: 10, fontWeight: 700 }}>Pour aller plus loin : 1,48 V ou 1,23 V ?</div>
      <div>L'énergie de la réaction H<sub>2</sub> + ½ O<sub>2</sub> → H<sub>2</sub>O se décompose en deux parts :
        ΔH = ΔG + TΔS.</div>
      <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
        <li><strong>ΔH = 285 kJ/mol</strong> (eau formée liquide) : toute l'énergie de la réaction. ΔH / 2F = <strong>1,48 V</strong>.
          C'est aussi le pouvoir calorifique supérieur (PCS) du dihydrogène.</li>
        <li><strong>ΔG = 237 kJ/mol</strong> : la part qui peut être échangée sous forme électrique. ΔG / 2F = <strong>1,23 V</strong>.</li>
        <li><strong>TΔS = 48 kJ/mol</strong> : le reste, échangé sous forme de chaleur.</li>
      </ul>
      <div>Pour la <strong>pile</strong>, même parfaite, on ne pourrait récupérer en électricité que ΔG, soit 1,23 / 1,48 ≈ 83 % de ΔH :
        le reste part forcément en chaleur. Pour l'<strong>électrolyseur</strong>, 1,23 V est la tension minimale ; entre 1,23 et 1,48 V,
        il doit prendre de la chaleur à son environnement ; au-delà de 1,48 V (la tension « thermoneutre »), il en dégage.</div>
      <div style={{ color: TXT2, marginTop: 6 }}>
        On divise ici par 1,48 V, car on compare l'électricité obtenue à toute l'énergie du dihydrogène consommé. Diviser par 1,23 V
        donne un rendement plus élevé, qui compare à l'électricité maximale théorique. Attention à une confusion fréquente : le
        pouvoir calorifique inférieur (PCI, eau formée à l'état de vapeur, 242 kJ/mol) correspond à 1,25 V, et non à 1,23 V.
      </div>
    </div>
  );
  const moduleInfo = MODULES.find(m => m.id === module);
  const infoModule = moduleInfo ? (
    <div style={{ fontSize: 13, color: TXT, lineHeight: 1.55 }}>
      <strong>{moduleInfo.nom}</strong> : {moduleInfo.role}
    </div>
  ) : <div style={{ fontSize: 12.5, color: TXT2 }}>Cliquez sur un élément du schéma.</div>;
  const uCellD = uCell || 1e-9, jD = jB || 1e-9;
  const nCell = Math.ceil(uCible / uCellD), iDim = pCible / uCible, sDim = iDim / jD;
  const dimension = (
    <>
      <div style={{ fontSize: 12, color: TXT2, marginBottom: 8, lineHeight: 1.5 }}>
        On garde le point de fonctionnement choisi avec le curseur (U cellule = {fmt(uCell, 3)} V,
        J = {fmt(jB, 2)} A·cm⁻²).
      </div>
      {curseur('Puissance voulue', pCible, setPCible, 100, 5000, 100, 'W')}
      {curseur('Tension voulue', uCible, setUCible, 6, 96, 6, 'V')}
      {iBanc < 0.1 ? <div style={{ fontSize: 12, color: '#b91c1c' }}>Choisissez un courant non nul.</div> : <>
        {ligne('Nombre de cellules N = U / U cellule', `${nCell}`, '#7c3aed')}
        {ligne('Courant I = P / U', `${fmt(iDim, 1)} A`)}
        {ligne('Surface d’une cellule S = I / J', `${fmt(sDim, 0)} cm²`, '#7c3aed')}
        <div style={{ fontSize: 11.5, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>
          À faible courant, la pile a un meilleur rendement mais il faut des cellules plus grandes :
          c'est plus lourd et plus cher. D'où le choix entre rendement (usage fixe) et puissance (voiture).
        </div>
      </>}
    </>
  );

  // ════════════════ DÉFIS ════════════════
  const NIVEAUX = [
    { n: 1, nom: 'Découverte', c: '#16a34a', desc: 'Observer et raisonner, sans calcul.' },
    { n: 2, nom: 'Calculs', c: '#0ea5e9', desc: atelier === 1 ? "Puissance, énergie et rendement à partir de vos mesures." : 'Lire le banc et calculer U cellule, J, P, rendement.' },
    { n: 3, nom: 'Expert', c: '#dc2626', desc: atelier === 1 ? 'Loi de Faraday, tableau d’avancement et rendement de toute la maquette.' : 'Dimensionner une pile réelle.' },
  ];
  const pp0 = pointPac(10), pm0 = pointPac(CHARGES.find(c => c.id === 'moteur').R);
  // Valeurs de la pile arrondies comme à l'affichage (U : 2 décimales, I : 3 décimales) : le corrigé part des mêmes nombres que l'élève
  const arr = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
  const pp = { u: arr(pp0.u, 2), i: arr(pp0.i, 3) }, pm = { u: arr(pm0.u, 2), i: arr(pm0.i, 3) };
  pp.p = pp.u * pp.i; pm.p = pm.u * pm.i;
  // Questions : type 'qcm' (options, bonne) ou 'num' (vrai, unite, tol, pieges [valeur, message], aide)
  const questions = (() => {
    if (!niveau) return [];
    if (atelier === 1 && niveau === 1) return [
      { id: 'q1', type: 'qcm', indice: 'Pensez à l’équation 2 H₂O → 2 H₂ + O₂ : combien de molécules de H₂ pour une de O₂ ?', q: "Lancez l'électrolyse quelques minutes. Quel tube se remplit le plus vite ?",
        options: ['Le tube de H₂', 'Le tube de O₂', 'Les deux au même rythme'], bonne: 0,
        expl: "L'eau H₂O contient deux fois plus d'atomes d'hydrogène que d'oxygène." },
      { id: 'q2', type: 'qcm', indice: 'Comparez les graduations des deux tubes ; reliez avec les coefficients de l’équation 2 H₂O → 2 H₂ + O₂.', q: 'Comparez les deux volumes. Que constatez-vous ?',
        options: ['V(H₂) ≈ 2 × V(O₂)', 'V(H₂) ≈ V(O₂)', 'V(O₂) ≈ 2 × V(H₂)'], bonne: 0,
        expl: '2 H₂O → 2 H₂ + O₂ : deux molécules de H₂ pour une de O₂.' },
      { id: 'q3', type: 'qcm', indice: 'Moins de lumière : le panneau solaire fournit-il plus ou moins de courant ? Et le courant fait-il plus ou moins d’électrolyse ?', q: "Diminuez l'éclairement de la lampe. La production de gaz…",
        options: ['augmente', 'diminue', 'ne change pas'], bonne: 1,
        expl: 'Moins de lumière, moins de courant : moins d’électrons pour décomposer l’eau.' },
      { id: 'q4', type: 'qcm', indice: 'Essayez les deux charges et lisez la tension de la pile à chaque fois : la pile a une résistance interne, elle perd de la tension quand le courant augmente.', q: 'Branchez la pile sur 200 Ω, puis sur 1 Ω. Quand la résistance diminue, la tension de la pile…',
        options: ['augmente', 'diminue', 'reste la même'], bonne: 1,
        expl: 'La pile débite plus de courant et perd plus de tension dans sa propre résistance interne.' },
      { id: 'q5', type: 'qcm', indice: 'Placez la pile successivement sur chaque charge et comparez la puissance P = U × I (onglet « Puissance »).', q: 'Pour quelle charge la pile fournit-elle la plus grande puissance ? (onglet « Puissance »)',
        options: ['200 Ω', '50 Ω', '10 Ω', '1 Ω'], bonne: 2,
        expl: 'Avec 200 Ω le courant est trop faible, avec 1 Ω la tension s’effondre : le maximum est entre les deux.' },
      { id: 'q6', type: 'qcm', indice: 'Pensez à la conservation de l’énergie : que devient l’énergie électrique qui n’est pas stockée sous forme chimique ?', q: "Toute l'énergie électrique donnée à l'électrolyseur n'est pas stockée. Où est passé le reste ?",
        options: ['Elle a disparu', 'En chaleur', 'Dans le panneau solaire'], bonne: 1,
        expl: "L'énergie se conserve : ce qui n'est pas stocké est dissipé en chaleur." },
    ];
    if (atelier === 1 && releve) {
      const { u, i, t, v } = releve;
      const P = u * i, E = P * t, n = v / 1000 / H2_VM, Es = n * H2_DH;
      const ne = i * t / H2_F, nth = ne / 2, vth = nth * H2_VM * 1000;
      if (niveau === 2) return [
        { id: 'P', type: 'num', indice: <>P = U × I, avec U en volts et I en ampères (valeurs relevées dans « Votre manip »).</>, q: <>Puissance reçue par l'électrolyseur P = U × I</>, unite: 'W', vrai: P, tol: 0.06,
          aide: 'Multipliez la tension par l’intensité relevées.' },
        { id: 'E', type: 'num', indice: <>E = P × Δt, avec Δt en <strong>secondes</strong> (1 min = 60 s) : 1 W × 1 s = 1 J.</>, q: <>Énergie électrique consommée E = P × Δt</>, unite: 'J', vrai: E, tol: 0.06,
          suit: () => lireNombre(reps.P) * t,
          pieges: [[E / 60, 'Δt doit être en secondes, pas en minutes.']], aide: 'Δt en secondes.' },
        { id: 'n', type: 'num', indice: <>n = V / V<sub>m</sub> : convertissez d’abord le volume en litres (1 mL = 10⁻³ L), puis divisez par V<sub>m</sub> = 24 L·mol⁻¹.</>, q: <>Quantité de H<sub>2</sub> produite n = V / V<sub>m</sub> (V<sub>m</sub> = 24 L·mol⁻¹)</>, unite: 'mol', vrai: n, tol: 0.06,
          pieges: [[n * 1000, 'Le volume doit être en litres : 1 mL = 10⁻³ L.'],
            [v / 1000 / 22.4, '22,4 L·mol⁻¹ vaut à 0 °C ; à 20 °C, Vₘ = 24 L·mol⁻¹.']],
          aide: 'Convertissez le volume en litres. Notation scientifique acceptée : pour 4,5 × 10⁻⁶, tapez 4,5e-6.' },
        { id: 'Es', type: 'num', indice: <>Chaque mole de H₂ formée stocke 285 000 J : E<sub>stockée</sub> = n × 285 000, avec n la quantité trouvée à la question précédente.</>, q: <>Énergie stockée E<sub>stockée</sub> = n × 285 000 J·mol⁻¹</>, unite: 'J', vrai: Es, tol: 0.06,
          suit: () => lireNombre(reps.n) * H2_DH,
          pieges: [[Es / 1000, '285 kJ·mol⁻¹ = 285 000 J·mol⁻¹.']] },
        { id: 'eta', type: 'num', indice: <>η = énergie utile / énergie reçue = E<sub>stockée</sub> / E<sub>consommée</sub>, puis × 100 pour l’exprimer en %.</>, q: <>Rendement de l'électrolyseur η = E<sub>stockée</sub> / E<sub>consommée</sub></>, unite: '%', vrai: Es / E * 100, tol: 0.06,
          suit: () => lireNombre(reps.Es) / lireNombre(reps.E) * 100,
          pieges: [[E / Es * 100, 'C’est l’inverse : énergie utile (stockée) sur énergie reçue.'],
            [Es / E, 'Exprimez le rendement en pourcentage (× 100).']] },
      ];
      if (niveau === 3) return [
        { id: 'ne', type: 'num', indice: <>n(e⁻) = I × Δt / F avec I en A, Δt en s et F = 96 485 C·mol⁻¹ (charge d’une mole d’électrons).</>, q: <>Quantité d'électrons n(e⁻) = I × Δt / F</>, unite: 'mol', vrai: ne, tol: 0.06,
          pieges: [[ne / 60, 'Δt doit être en secondes.']] },
        { id: 'nth', type: 'num', indice: <>À la cathode : 2 H⁺ + 2 e⁻ → H₂. Il faut donc 2 électrons par molécule de H₂ : n(H₂) = n(e⁻) / 2.</>, q: <>Quantité de H<sub>2</sub> attendue (2 e⁻ par molécule)</>, unite: 'mol', vrai: nth, tol: 0.06,
          suit: () => lireNombre(reps.ne) / 2,
          pieges: [[ne, 'Il faut 2 électrons pour une molécule de H₂ : divisez par 2.'], [ne / 4, 'Divisez par 2, pas par 4 (4 e⁻ par molécule de O₂).']] },
        { id: 'vth', type: 'num', indice: <>V = n × V<sub>m</sub> (V<sub>m</sub> = 24 L·mol⁻¹), en litres ; multipliez par 1000 pour l’exprimer en mL.</>, q: <>Volume de H<sub>2</sub> attendu</>, unite: 'mL', vrai: vth, tol: 0.06,
          suit: () => lireNombre(reps.nth) * H2_VM * 1000,
          pieges: [[vth / 1000, 'La réponse est demandée en mL.']] },
        { id: 'etaF', type: 'num', indice: <>Le rendement faradique compare le volume recueilli au volume prévu par la loi de Faraday : η<sub>F</sub> = V<sub>mesuré</sub> / V<sub>attendu</sub>, puis × 100 pour des %.</>, q: <>Rendement faradique = V<sub>mesuré</sub> / V<sub>attendu</sub></>, unite: '%', vrai: v / vth * 100, tol: 0.06,
          suit: () => v / lireNombre(reps.vth) * 100,
          pieges: [[vth / v * 100, 'C’est le volume mesuré divisé par le volume attendu.']] },
        { id: 'xf', type: 'num', indice: <>Dans H₂O → H₂ + ½ O₂, le coefficient de H₂ est 1 : x<sub>f</sub> = n(H₂) = V / V<sub>m</sub> (V en litres).</>, q: <>Tableau d'avancement de H<sub>2</sub>O → H<sub>2</sub> + ½ O<sub>2</sub> : avancement final x<sub>f</sub> (d'après le volume mesuré)</>,
          unite: 'mol', vrai: n, tol: 0.06,
          pieges: [[n * 1000, 'Le volume doit être en litres : 1 mL = 10⁻³ L.'], [v / 1000 / 22.4, 'À 20 °C, Vₘ = 24 L·mol⁻¹.']],
          aide: 'L’avancement final est égal à la quantité de H₂ formée.' },
        { id: 'nO2', type: 'num', indice: <>Le coefficient de O₂ vaut ½ : n(O₂) = ½ × x<sub>f</sub>.</>, q: <>Quantité de O<sub>2</sub> formée n(O<sub>2</sub>) = ½ x<sub>f</sub></>, unite: 'mol', vrai: n / 2, tol: 0.06,
          suit: () => lireNombre(reps.xf) / 2,
          pieges: [[n, 'Le coefficient de O₂ est ½ : n(O₂) = avancement final / 2.'], [2 * n, 'Le coefficient de O₂ est ½ : on divise par 2.']] },
        { id: 'meau', type: 'num', indice: <>n(H₂O consommée) = x<sub>f</sub> (coefficient 1) ; m = n × M avec M(H₂O) = 2 × 1 + 16 = 18 g·mol⁻¹.</>, q: <>Masse d'eau consommée m = x<sub>f</sub> × M(H<sub>2</sub>O)</>, unite: 'g', vrai: n * 18, tol: 0.06,
          suit: () => lireNombre(reps.xf) * 18,
          pieges: [[n * 16, 'M(H₂O) = 16 + 2 × 1 = 18 g·mol⁻¹ (et non 16).'], [n * 18000, 'La réponse est demandée en grammes.']] },
        { id: 'Ppac', type: 'num', indice: <>Branchez la pile sur 10 Ω, lisez U et I dans « Mesures », puis P = U × I (U en V, I en A : le résultat est en W, pas en mW).</>, q: <>Branchez la pile sur 10 Ω et relevez U et I : puissance fournie P<sub>pile</sub></>, unite: 'W', vrai: pp.p, tol: 0.06,
          pieges: [[pp.p * 1000, 'La réponse est demandée en W (1 mW = 10⁻³ W).']] },
        { id: 'chaine', type: 'num', indice: <>E<sub>rendue</sub> = n × 2F × U<sub>pile</sub> (n = quantité de H₂ stockée, F = 96 485 C·mol⁻¹), puis rendement = E<sub>rendue</sub> / E<sub>consommée</sub> × 100.</>, q: <>Rendement de la chaîne électrolyseur + pile. Si la pile, branchée sur 10 Ω, consomme tout le H<sub>2</sub> stocké, elle rend
          E<sub>rendue</sub> = n(H<sub>2</sub>) × 2F × U<sub>pile</sub> (U<sub>pile</sub> lue sur la pile ; on la suppose constante). Rendement = E<sub>rendue</sub> / E<sub>consommée</sub></>,
          unite: '%', vrai: n * 2 * H2_F * pp.u / E * 100, tol: 0.08,
          pieges: [[pp.p / P * 100, 'Comparez des énergies, pas des puissances : la pile et l’électrolyseur ne fonctionnent pas en même temps ni au même rythme.']] },
        { id: 'Umot', type: 'num', indice: <>Choisissez la charge « Moteur » dans les commandes de la pile, puis lisez la tension U de la pile dans « Mesures ».</>, q: <>Branchez maintenant le moteur : tension U<sub>moteur</sub> lue aux bornes de la pile</>, unite: 'V', vrai: pm.u, tol: 0.05 },
        { id: 'maq', type: 'num', indice: <>Calculez d’abord E<sub>rendue</sub> / E<sub>consommée</sub> comme à la question précédente (avec U<sub>moteur</sub>), puis multipliez par 0,10 (panneau) et par 0,90 (moteur).</>, q: <>Rendement de toute la maquette, de la lampe au moteur : η = η<sub>panneau</sub> × (n × 2F × U<sub>moteur</sub> / E<sub>consommée</sub>) × η<sub>moteur</sub>,
          avec η<sub>panneau</sub> = 10 % et η<sub>moteur</sub> = 90 %</>, unite: '%', vrai: 0.10 * (n * 2 * H2_F * pm.u / E) * 0.90 * 100, tol: 0.08,
          pieges: [[(n * 2 * H2_F * pm.u / E) * 100, 'N’oubliez pas les rendements du panneau (10 %) et du moteur (90 %).'],
            [0.10 * (n * 2 * H2_F * pm.u / E) * 0.90, 'Exprimez le rendement en pourcentage (× 100).']] },
      ];
    }
    if (atelier === 2 && niveau === 1) return MODULES.map(m => ({
      id: m.id, type: 'module', q: m.nom, bonne: m.id, indice: 'Suivez le trajet du dihydrogène sur le schéma, de son stockage jusqu’à la production d’électricité : chaque module a un rôle précis sur ce trajet.' }));
    if (atelier === 2 && niveau === 2) {
      const U10 = Math.round(uBanc(10) * 100) / 100;
      return [
        { id: 'U', type: 'num', indice: <>Réglez le curseur du banc sur I = 10 A et lisez la tension de la pile U dans « Mesures ».</>, q: 'Réglez I = 10 A. Tension lue aux bornes de la pile', unite: 'V', vrai: U10, tol: 0.05 },
        { id: 'Uc', type: 'num', indice: <>Les 10 cellules sont empilées en série : les tensions s’ajoutent, donc U<sub>cellule</sub> = U<sub>pile</sub> / 10.</>, q: 'Tension aux bornes d’une cellule (la pile en compte 10)', unite: 'V', vrai: U10 / 10, tol: 0.05,
          suit: () => lireNombre(reps.U) / 10,
          pieges: [[U10, 'Divisez la tension de la pile par le nombre de cellules.']] },
        { id: 'J', type: 'num', indice: <>J = I / S, avec I = 10 A et S = 25 cm² : la densité de courant s’exprime en A·cm⁻².</>, q: 'Densité de courant J = I / S (S = 25 cm²)', unite: 'A·cm⁻²', vrai: 0.4, tol: 0.05,
          pieges: [[2.5, 'C’est I / S, pas S / I.']] },
        { id: 'P', type: 'num', indice: <>P = U × I, avec U lue dans « Mesures » (en V) et I = 10 A.</>, q: 'Puissance fournie P = U × I', unite: 'W', vrai: U10 * 10, tol: 0.06,
          suit: () => lireNombre(reps.U) * 10 },
        { id: 'eta', type: 'num', indice: <>Le rendement d’une cellule compare sa tension réelle à la tension théorique : η = U<sub>cellule</sub> / 1,48 V, × 100 pour des % (U<sub>cellule</sub> = U<sub>pile</sub> / 10).</>, q: 'Rendement η = U cellule / 1,48 V', unite: '%', vrai: U10 / 10 / U_TH * 100, tol: 0.06,
          suit: () => lireNombre(reps.Uc) / U_TH * 100,
          pieges: [[U10 / U_TH * 100, 'Utilisez la tension d’une seule cellule.']] },
      ];
    }
    if (atelier === 2 && niveau === 3) {
      const { P, U } = cibleDefi, uc = Math.round(uBanc(10) / 10 * 100) / 100, j = 0.4;   // U cellule arrondie comme dans l'énoncé (2 décimales)
      const N = Math.ceil(U / uc), I = P / U, S = I / j, deb = N * I / (2 * H2_F) * H2_VM * 60;
      return [
        { id: 'N', type: 'num', indice: <>Les cellules sont en série : U = N × U<sub>cellule</sub>, donc N = U / U<sub>cellule</sub>, à arrondir à l’entier <strong>supérieur</strong>.</>, q: `Nombre de cellules pour obtenir ${U} V (arrondir à l'entier supérieur)`, unite: 'cellules', vrai: N, tol: 0,
          pieges: [[Math.floor(U / uc), 'Arrondissez à l’entier supérieur : sinon la tension est trop faible.']] },
        { id: 'I', type: 'num', indice: <>P = U × I, donc I = P / U.</>, q: `Courant débité pour ${P} W sous ${U} V`, unite: 'A', vrai: I, tol: 0.05 },
        { id: 'S', type: 'num', indice: <>J = I / S, donc S = I / J (J = 0,4 A·cm⁻²), en cm².</>, q: 'Surface d’une cellule S = I / J (J = 0,4 A·cm⁻²)', unite: 'cm²', vrai: S, tol: 0.06,
          pieges: [[I * j, 'C’est S = I / J.']] },
        { id: 'deb', type: 'num', indice: <>n(H₂) consommée par seconde = N × I / (2F) en mol·s⁻¹ ; multipliez par V<sub>m</sub> = 24 L·mol⁻¹ puis par 60 pour passer des secondes aux minutes.</>, q: <>Consommation de H<sub>2</sub> : N × I / (2F) mol·s⁻¹, convertie en L·min⁻¹ (V<sub>m</sub> = 24 L·mol⁻¹)</>,
          unite: 'L·min⁻¹', vrai: deb, tol: 0.06,
          pieges: [[deb / 60, 'Multipliez par 60 pour passer de L·s⁻¹ à L·min⁻¹.'], [deb * 2, 'Il faut 2 électrons par molécule de H₂ : divisez par 2F.']] },
      ];
    }
    return [];
  })();

  const juste = q => {
    const r = reps[q.id];
    if (q.type === 'qcm') return r === q.bonne;
    if (q.type === 'module') return r === q.bonne;
    const x = lireNombre(r);
    if (!isFinite(x)) return false;
    if (q.tol === 0 ? Math.round(x) === q.vrai : proche(x, q.vrai, q.tol)) return true;
    const c = q.suit ? q.suit() : NaN;   // enchaînement cohérent avec ses propres réponses arrondies
    return isFinite(c) && proche(x, c, Math.max(q.tol, 0.05));
  };
  const piege = q => {
    const x = lireNombre(reps[q.id]);
    if (!isFinite(x)) return 'Entrez une valeur numérique.';
    const pg = (q.pieges || []).find(([v]) => proche(x, v, Math.max(q.tol, 0.03)));
    if (pg) return pg[1];
    const cs = q.suit ? q.suit() : NaN;
    if (isFinite(cs) && !proche(x, cs, 0.05)) return `Refaites le calcul avec vos propres réponses précédentes : cela donne ${valeurAttendue(cs)} ${q.unite}.`;
    if (proche(x, q.vrai * 1000, 0.05) || proche(x, q.vrai / 1000, 0.05)) return 'Facteur 1000 : vérifiez les unités.';
    return x < q.vrai ? 'Votre valeur est trop petite : relisez l’indice et vos conversions.' : 'Votre valeur est trop grande : relisez l’indice et vos conversions.';
  };
  const score = questions.filter(juste).length;
  const defiRelevé = mode === 'defi' && niveau >= 2 && verifie && questions.length > 0 && score === questions.length;
  useEffect(() => { if (defiRelevé) signalerDefi('defi-hydrogene'); }, [defiRelevé]);
  useEffect(() => { if (mode === 'defi') ouvrirDefi('defi-hydrogene'); }, [mode]);

  function demarrer(n) {
    setNiveau(n); setReps({}); setVerifie(false);
    if (atelier === 2 && n === 3) {
      const P = [500, 1000, 1500, 2000, 3000][Math.floor(Math.random() * 5)];
      const U = [12, 24, 48][Math.floor(Math.random() * 3)];
      setCibleDefi({ P, U });
    }
  }
  function relever() {
    // Arrondies comme à l'affichage : l'élève calcule avec les mêmes valeurs que le corrigé
    const r = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
    setReleve({ u: r(uEl, 2), i: r(iEl, 3), t: r(etat.t, 0), v: r(etat.vH2, 1) });
    setReps({}); setVerifie(false);
  }
  const releveOk = etat.t >= 60 && iEl > 0 && etat.vH2 > 0.5 && etat.vH2 < H2_TUBE && !pacOn;

  const choixNiveau = (
    <div>
      <div style={{ fontSize: 13, color: TXT, fontWeight: 700, marginBottom: 8 }}>Choisissez un niveau</div>
      {NIVEAUX.map(nv => (
        <button key={nv.n} onClick={() => demarrer(nv.n)}
          style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 8, padding: '9px 12px',
            borderRadius: 10, border: `1.5px solid ${nv.c}`, background: 'white', cursor: 'pointer' }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: nv.c }}>{nv.n}. {nv.nom}</div>
          <div style={{ fontSize: 12, color: TXT2, marginTop: 2, lineHeight: 1.45 }}>{nv.desc}</div>
        </button>
      ))}
    </div>
  );

  const nivInfo = NIVEAUX.find(x => x.n === niveau);
  const besoinReleve = atelier === 1 && niveau >= 2;
  const panneauReleve = besoinReleve && (
    <div style={{ ...box, marginBottom: 8, background: 'white' }}>
      <div style={{ fontSize: 12.5, color: TXT, lineHeight: 1.55, marginBottom: 6 }}>
        <strong>Votre manip :</strong> lampe allumée, électrolyseur branché, lancez le chrono.
        Au bout de quelques minutes (au moins 1), relevez vos mesures. Elles serviront aux calculs.
      </div>
      <button onClick={relever} disabled={!releveOk} style={{ ...btn(releveOk, '#0ea5e9'), opacity: releveOk ? 1 : 0.5 }}>
        <Emo e="📋"/> Relever mes mesures
      </button>
      {!releveOk && <div style={{ fontSize: 11.5, color: TXT2, marginTop: 5 }}>
        Il faut au moins 1 min d'électrolyse, un tube qui n'est pas plein, et la pile débranchée
        (sinon elle consomme une partie du gaz). Si besoin, videz les tubes et recommencez.
      </div>}
      {releve && (
        <div style={{ fontSize: 12.5, marginTop: 8, fontFamily: 'monospace', color: TXT, lineHeight: 1.6 }}>
          U = {fmt(releve.u, 2)} V ; I = {fmt(releve.i, 3)} A<br/>
          Δt = {fmt(releve.t, 0)} s ; V(H₂) = {fmt(releve.v, 1)} mL
        </div>
      )}
    </div>
  );

  const listeQuestions = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      {atelier === 2 && niveau === 3 && (
        <div style={{ fontSize: 12.5, color: TXT, lineHeight: 1.55 }}>
          On veut une pile de <strong>{cibleDefi.P} W</strong> sous <strong>{cibleDefi.U} V</strong>, avec des cellules
          qui fonctionnent comme celles du banc à 10 A (U cellule ≈ {fmt(uBanc(10) / 10, 2)} V ; J = 0,4 A·cm⁻²).
        </div>
      )}
      {questions.some(q => q.type === 'num') && <div style={{ fontSize: 12, color: TXT2, lineHeight: 1.5 }}>Gardez au moins 3 chiffres significatifs dans vos calculs intermédiaires ; donnez le résultat final avec 2 chiffres significatifs.</div>}
      {questions.map((q, k) => {
        const ok = verifie && juste(q);
        return (
          <div key={q.id} style={{ borderLeft: `3px solid ${verifie ? (ok ? '#16a34a' : '#dc2626') : BORDER}`, paddingLeft: 8 }}>
            <div style={{ fontSize: 14, color: TXT, fontWeight: 700, marginBottom: 5 }}>{k + 1}. {avecIndices(q.q)}</div>
            {q.type === 'qcm' && (
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {q.options.map((o, i) => (
                  <button key={i} onClick={() => { setReps(p => ({ ...p, [q.id]: i })); setVerifie(false); }}
                    style={petitBtn(reps[q.id] === i, '#0ea5e9')}>{o}</button>
                ))}
              </div>
            )}
            {q.type === 'module' && (
              <select value={reps[q.id] || ''} onChange={e => { setReps(p => ({ ...p, [q.id]: e.target.value })); setVerifie(false); }}
                style={{ ...inp, width: '100%', fontSize: 12 }}>
                <option value="">— à quoi sert-il ? —</option>
                {[...MODULES].sort((a, b) => a.role.localeCompare(b.role)).map(m => <option key={m.id} value={m.id}>{m.role}</option>)}
              </select>
            )}
            {q.type === 'num' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input value={reps[q.id] || ''} placeholder="?" aria-label={`Réponse ${k + 1}`}
                  onChange={e => { const v = e.target.value; setReps(p => ({ ...p, [q.id]: v })); setVerifie(false); }}
                  style={{ ...inp, width: 110 }}/>
                <span style={{ fontSize: 12, color: TXT2 }}>{q.unite}</span>
                {verifie && <span>{ok ? <><Emo e="✅"/></> : <><Emo e="❌"/></>}</span>}
              </div>
            )}
            {!ok && q.indice && <IndiceDefi>{q.indice}</IndiceDefi>}
            {verifie && q.type !== 'num' && <div style={{ fontSize: 12, marginTop: 3, color: ok ? '#15803d' : '#b91c1c' }}>
              <Emo e={ok ? '✅' : '❌'}/> {q.expl || (!ok && q.type === 'module' ? `Réponse : ${MODULES.find(m => m.id === q.bonne).role}` : '')}
            </div>}
            {verifie && q.type === 'num' && !ok && piege(q) && (
              <div style={{ fontSize: 12, color: '#9a3412', background: '#fff7ed', border: '1px solid #fdba74',
                borderRadius: 6, padding: '4px 8px', marginTop: 4 }}>{piege(q)}</div>
            )}
            {verifie && q.type === 'num' && !ok && reps[`vu_${q.id}`] && (
              <div style={{ fontSize: 12, color: TXT2, marginTop: 3 }}>Valeur attendue : {valeurAttendue(arrondiSig(q.vrai, 2))} {q.unite}</div>
            )}
            {verifie && q.type === 'num' && !ok && !reps[`vu_${q.id}`] && (
              <button onClick={() => setReps(p => ({ ...p, [`vu_${q.id}`]: true }))}
                style={{ fontSize: 11, marginTop: 3, background: 'none', border: 'none', color: TXT2,
                  textDecoration: 'underline', cursor: 'pointer', padding: 0 }}>voir la valeur attendue</button>
            )}
          </div>
        );
      })}
      {questions.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
          <button onClick={() => setVerifie(true)} style={btn(true, '#16a34a')}><Emo e="✓"/> Vérifier</button>
          {verifie && <strong style={{ color: score === questions.length ? '#15803d' : TXT }}>
            {score} / {questions.length}{score === questions.length ? <> <Emo e="🎉"/></> : ''}
          </strong>}
        </div>
      )}
    </div>
  );

  const voletDefi = !niveau ? choixNiveau : (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'white', background: nivInfo.c, borderRadius: 6, padding: '3px 8px' }}>
          Niveau {niveau} : {nivInfo.nom}
        </span>
        <button onClick={() => setNiveau(null)} style={petitBtn(false)}>Changer de niveau</button>
      </div>
      {panneauReleve}
      {(!besoinReleve || releve) && listeQuestions}
      {atelier === 1 && niveau === 3 && releve && (
        <div style={{ fontSize: 11.5, color: TXT2, marginTop: 8 }}>F = 96 485 C·mol⁻¹ ; V<sub>m</sub> = 24 L·mol⁻¹.</div>
      )}
    </>
  );

  const volet = mode === 'defi' ? voletDefi : atelier === 1
    ? [section('commandes', 'Commandes', commandesMaquette),
       section('mesures', 'Mesures', mesuresMaquette),
       section('bilan', "Bilan d'énergie", bilanMaquette),
       section('comprendre', 'Comprendre les réactions', comprendreMaquette)]
    : [section('commandes', 'Commandes et mesures', commandesBanc),
       section('module', 'Élément sélectionné', infoModule),
       section('dimension', 'Dimensionner une pile', dimension),
       section('v148', "D'où vient 1,48 V ?", origine148)];

  function changerAtelier(a) { setAtelier(a); setNiveau(null); setReps({}); setVerifie(false); }
  function changerMode(m) { setMode(m); if (m === 'guide') setEcl(100); }
  const finParcours = (
    <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {atelier === 1 && <button onClick={() => changerAtelier(2)} style={btn(true, '#dc2626')}>Atelier 2 <Emo e="▶"/></button>}
      <button onClick={() => changerMode('explore')} style={btn(true, '#334155')}><Emo e="🔍"/> Explorer</button>
      <button onClick={() => changerMode('defi')} style={btn(true, '#0ea5e9')}><Emo e="🎯"/> Défi</button>
    </span>
  );

  const ongletsG = (atelier === 1
    ? [['volumes', 'Volumes de gaz', rev1.chrono], ['caract', 'Pile : U = f(I)', rev1.caract], ['puissance', 'Puissance', rev1.puissance]]
    : [['ui', 'U = f(I)', rev2.ui], ['pi', 'P = f(I)', rev2.eta], ['eta', 'Rendement', rev2.eta]]).filter(o => o[2]);
  const ongletG0 = atelier === 1 ? ongletG1 : ongletG2;
  const ongletG = ongletsG.some(o => o[0] === ongletG0) ? ongletG0 : (ongletsG[0] || [])[0];
  const setOngletG = atelier === 1 ? setOngletG1 : setOngletG2;
  const legendeG = {
    volumes: enGuide && atelier === 1 && etape1 < 3 ? <>Volumes de H<sub>2</sub> et de O<sub>2</sub> recueillis au cours du temps.</> : <>Les deux courbes montent en même temps : V(H<sub>2</sub>) ≈ 2 × V(O<sub>2</sub>).</>,
    caract: <>Le point de fonctionnement est l'intersection de la caractéristique de la pile et de la droite de la charge.</>,
    puissance: <>Puissance fournie par la pile selon la résistance branchée (charge actuelle en foncé).</>,
    ui: <>Points : mesures réelles du banc (annexe B). Au début, la tension chute vite (activation), puis diminue régulièrement.</>,
    pi: <>La puissance augmente avec le courant, mais moins vite que si la tension restait constante.</>,
    eta: <>Le rendement est meilleur à faible courant : on ne peut pas avoir à la fois un grand rendement et une grande puissance.</>,
  }[ongletG];

  const blocGraphe = (
    <div style={box} data-apparait={enGuide ? (atelier === 1 ? '1 12' : '8 9') : undefined}>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
        {ongletsG.map(([k, l]) => <button key={k} onClick={() => setOngletG(k)} style={petitBtn(ongletG === k, '#334155')}>{l}</button>)}
      </div>
      {atelier === 1 ? grapheMaquette : grapheBanc}
      <div style={{ fontSize: 13, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>{legendeG}</div>
    </div>
  );

  // ════════════════ MISE EN PAGE ════════════════
  return (
    <div style={{ ...cardStyle, textAlign: 'left' }}>
      <style>{`
        .h2-l1 { display: grid; gap: 12px; margin-bottom: 12px;
          grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); }
        .h2-l2 { display: grid; gap: 12px; align-items: start;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
        .h2-l2-defi { display: grid; gap: 12px; align-items: start;
          grid-template-columns: minmax(280px, 1fr) minmax(0, 2fr); }
        @media (max-width: 900px) {
          .h2-l1, .h2-l2-defi { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button onClick={() => changerAtelier(1)} style={btn(atelier === 1, '#16a34a')}>Atelier 1 · De l'eau à l'hydrogène</button>
          <button onClick={() => changerAtelier(2)} style={btn(atelier === 2, '#dc2626')}>Atelier 2 · Le banc de la pile</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button onClick={() => changerMode('guide')} style={btn(mode === 'guide', ORANGE_GUIDE)}><Emo e="🧭"/> Parcours guidé</button>
          <button onClick={() => changerMode('explore')} style={btn(mode === 'explore', '#334155')}><Emo e="🔍"/> Exploration libre</button>
          <button onClick={() => changerMode('defi')} style={btn(mode === 'defi', '#0ea5e9')}><Emo e="🎯"/> Défi</button>
          <BoutonFiche page="hydrogene" couleur="#16a34a" style={btn(false, '#ea580c')} />
        </div>
      </div>

      <div className="h2-l1">
        <div style={box}>
          <div style={titreBox}>{atelier === 1 ? 'La maquette : de la lumière au moteur' : 'Le banc de la pile à combustible'}</div>
          {atelier === 1 ? <><div className="es-schema-cadre">{schemaMaquette}</div>
          <div className="es-schema-aide">↔ Faites glisser le schéma pour le voir en entier.</div></> : <div>{schemaBanc}</div>}
          {enGuide && atelier === 2 && moduleInfo && <div style={{ fontSize: 14, color: TXT, marginTop: 8, padding: '6px 10px',
            background: '#fef9c3', borderRadius: 6 }}><strong>{moduleInfo.nom}</strong> : {moduleInfo.role}</div>}
          <div style={{ fontSize: 13, color: TXT2, marginTop: 6, lineHeight: 1.5 }}>
            {enGuide ? <>L'élément encadré en orange est celui dont parle l'étape en cours.</> : atelier === 1
              ? <>La lumière produit du courant ; l'électrolyseur s'en sert pour casser l'eau en H<sub>2</sub> et O<sub>2</sub>,
                  stockés dans les tubes ; la pile les recombine pour rendre de l'électricité. Cliquez sur les interrupteurs.</>
              : <>Le dihydrogène sort du réservoir, traverse le détendeur et les capteurs, puis réagit dans la pile
                  avec le dioxygène de l'air. La charge électronique impose le courant.</>}
          </div>
        </div>

        {enGuide ? (atelier === 1
          ? <CarteParcours key="g1" cle="es1-hydrogene-a1" etapes={ETAPES1} etat={guide1} setEtat={setGuide1} fin={finParcours}/>
          : <CarteParcours key="g2" cle="es1-hydrogene-a2" etapes={ETAPES2} etat={guide2} setEtat={setGuide2} fin={finParcours}/>) : blocGraphe}
      </div>

      {enGuide ? (
        <div className="h2-l2">
          {ongletsG.length > 0 && blocGraphe}
          <div data-apparait={atelier === 1 ? '1 3 10' : '3'}>
            {atelier === 1 ? <>{section('commandes', 'Commandes', commandesMaquette)}{rev1.chrono && section('mesures', 'Mesures', mesuresMaquette)}</>
              : section('commandes', 'Commandes et mesures', commandesBanc)}
          </div>
        </div>
      ) : mode === 'explore' ? (
        <div className="h2-l2">{volet}</div>
      ) : (
        <div className="h2-l2-defi">
          <div>
            {atelier === 1 ? section('commandes', 'Commandes', commandesMaquette)
              : <div style={box}>{curseur('Courant demandé à la pile', iBanc, setIBanc, 0, 10, 0.1, 'A', 1)}</div>}
            {atelier === 1 && section('mesures', 'Mesures', mesuresMaquette)}
          </div>
          <div style={box}>{voletDefi}</div>
        </div>
      )}
    </div>
  );
}
