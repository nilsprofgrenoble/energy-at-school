// ════════════════════════════════════════════════════════════════════════════
//  Analyse d'un sondage « Préparer la conférence » : à partir des totaux anonymes par question, repère
//  • les CONCEPTIONS ERRONÉES (une mauvaise réponse choisie par une part importante de la classe, avec assurance),
//  • les MANQUES DE CONNAISSANCES (réponses dispersées, ou beaucoup d'élèves qui disent ne pas être sûrs),
//  • les ACQUIS.
//  Seuils (écrits ici et rappelés dans le document remis aux intervenants : ce sont des conventions, pas des lois) :
//    conception erronée : moins de la moitié de réponses justes ET une même mauvaise réponse choisie par au moins 25 % de la classe,
//                         dont au moins la moitié « sûrs » ;
//    manque             : moins de la moitié de réponses justes, ou au moins la moitié de la classe « pas sûre » ;
//    acquis             : au moins 70 % de réponses justes (et moins de la moitié de « pas sûrs ») ;
//    sinon              : « partiel » (entre 50 % et 70 % de réponses justes).
//  Hypothèses : chaque élève répond seul, sans consulter (moins sûr à la maison : le bilan le signale) ; « sûr » est une auto-évaluation binaire (pas une mesure) ;
//  avec un petit effectif (moins de 8 élèves), un seul élève pèse plus de 12 % : les catégories sont indicatives.
// ════════════════════════════════════════════════════════════════════════════

export const EFFECTIF_MIN = 8;
export const SEUILS = { conceptionPart: 0.25, conceptionSur: 0.5, acquis: 0.7, moitie: 0.5 };

export const CATEGORIES = {
  conception: { nom: 'Conception erronée', court: 'conception', couleur: '#b91c1c', fond: '#fee2e2' },
  manque: { nom: 'Manque de connaissances', court: 'manque', couleur: '#b45309', fond: '#fef3c7' },
  partiel: { nom: 'Partiellement acquis', court: 'partiel', couleur: '#475569', fond: '#f1f5f9' },
  acquis: { nom: 'Acquis', court: 'acquis', couleur: '#15803d', fond: '#dcfce7' },
  vide: { nom: 'Pas de réponse', court: 'vide', couleur: '#64748b', fond: '#f1f5f9' },
};

const somme = t => t.reduce((a, b) => a + b, 0);

/** st = { n, rep: [nb par choix], sur: [nb de « sûrs » par choix] } ; q = { bonne, choix } */
export function analyserQuestion(q, st) {
  const n = st?.n || 0;
  if (!n) return { n: 0, categorie: 'vide', pJuste: 0, pPasSur: 0, fausse: null };
  const rep = st.rep, sur = st.sur;
  const pJuste = rep[q.bonne] / n;
  const pPasSur = (n - somme(sur)) / n;
  let fausse = null;                                     // la mauvaise réponse la plus choisie
  rep.forEach((r, i) => { if (i !== q.bonne && r > 0 && (!fausse || r > fausse.nb)) fausse = { indice: i, nb: r, part: r / n, partSure: sur[i] / r }; });
  let categorie;
  if (pJuste < SEUILS.moitie && fausse && fausse.part >= SEUILS.conceptionPart && fausse.partSure >= SEUILS.conceptionSur) categorie = 'conception';
  else if (pJuste < SEUILS.moitie || pPasSur >= SEUILS.moitie) categorie = 'manque';
  else if (pJuste >= SEUILS.acquis) categorie = 'acquis';
  else categorie = 'partiel';
  return { n, categorie, pJuste, pPasSur, fausse };
}

/** bilan = { questions, stats, nb_eleves, ... } → une analyse par question + les listes ordonnées */
export function analyserBilan(bilan) {
  const analyses = bilan.questions.map((q, i) => ({ q, i, ...analyserQuestion(q, bilan.stats[i]) }));
  // ordre : les plus marquées d'abord (conception : plus de « fausse + sûr » ; manque : moins de justes)
  const conceptions = analyses.filter(a => a.categorie === 'conception').sort((a, b) => b.fausse.part * b.fausse.partSure - a.fausse.part * a.fausse.partSure);
  const manques = analyses.filter(a => a.categorie === 'manque').sort((a, b) => a.pJuste - b.pJuste);
  const acquis = analyses.filter(a => a.categorie === 'acquis');
  return { analyses, conceptions, manques, acquis, petitEffectif: bilan.nb_eleves < EFFECTIF_MIN };
}

export const pct = x => `${Math.round(x * 100)} %`;
export const dateFr = iso => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Texte brut du bilan (pour coller dans un courriel). */
export function texteBilan(bilan, { enseignant = '' } = {}) {
  const A = analyserBilan(bilan);
  const L = [];
  L.push(`Energy@School : préparation de la conférence « Enjeux socio-écologiques : énergieS et société humaine »`);
  L.push(`Classe : ${bilan.classe} · ${bilan.nb_eleves} élève${bilan.nb_eleves > 1 ? 's' : ''} · ${dateFr(bilan.cree_le)}${enseignant ? ` · ${enseignant}` : ''}`);
  L.push('');
  L.push(`Sondage de ${bilan.questions.length} questions, sans correction donnée aux élèves, passé avant la journée. Chaque élève a indiqué s'il était sûr de sa réponse.`);
  if (bilan.mode === 'maison') L.push('Questionnaire passé à la maison : les élèves ont pu chercher certaines réponses, les réponses justes peuvent être surestimées.');
  if (A.petitEffectif) L.push(`Attention : effectif faible (moins de ${EFFECTIF_MIN} élèves), résultats indicatifs.`);
  L.push('');
  L.push('CE QUE LA CLASSE PENSE À TORT (conceptions erronées, réponses fausses données avec assurance)');
  if (!A.conceptions.length) L.push('  Aucune conception erronée marquée.');
  A.conceptions.forEach(a => L.push(`  - Q${a.i + 1}. ${a.q.enonce}\n    ${pct(a.fausse.part)} de la classe répond « ${a.q.choix[a.fausse.indice]} » (dont ${pct(a.fausse.partSure)} sûrs) ; ${pct(a.pJuste)} de réponses justes.\n    Réponse attendue : ${a.q.choix[a.q.bonne]}`));
  L.push('');
  L.push('CE QUE LA CLASSE NE SAIT PAS (réponses dispersées ou incertaines)');
  if (!A.manques.length) L.push('  Aucun manque marqué.');
  A.manques.forEach(a => L.push(`  - Q${a.i + 1}. ${a.q.enonce}\n    ${pct(a.pJuste)} de réponses justes, ${pct(a.pPasSur)} d'élèves pas sûrs.\n    Réponse attendue : ${a.q.choix[a.q.bonne]}`));
  L.push('');
  L.push(`DÉJÀ ACQUIS : ${A.acquis.length ? A.acquis.map(a => `Q${a.i + 1} ${a.q.theme || ''}`.trim()).join(' ; ') : 'aucune question ne dépasse 70 % de réponses justes.'}`);
  if (bilan.questions_classe?.length) {
    L.push('');
    L.push('QUESTIONS QUE LA CLASSE SOUHAITE POSER');
    bilan.questions_classe.forEach(t => L.push(`  - ${t}`));
  }
  L.push('');
  L.push(`Lecture : conception erronée = moins de la moitié de réponses justes et une même mauvaise réponse choisie par au moins 25 % de la classe, dont la moitié « sûrs » ; manque = moins de la moitié de réponses justes ou au moins la moitié de la classe « pas sûre » ; acquis = au moins 70 % de réponses justes. Réponses individuelles et anonymes, jamais conservées.`);
  return L.join('\n');
}
