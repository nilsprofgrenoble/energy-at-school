// ═══ LE REFUGE : bilan d'énergie par tranches de 3 h ═══ puissances en kW, énergies en kWh.
// Prix, météo et consommations sont inventés pour le jeu ; les rendements sont des ordres de grandeur réalistes.
export const DT = 3, TRANCHES = 16;
export const BAT = 0.92, ELY = 0.65, PAC = 0.5, P_ELY = 4, P_PAC = 3, RESERVOIR = 100, STOCK_H2 = 30;
export const BALLON = 2, BALLONS_PAR_JOUR = 2;            // eau chaude et lessive : 2 kW, à placer 2 fois par jour (de 6 h à 6 h)
export const BOUGIES = 2, SOBRE = 2 / 3;                  // soirées sobres : besoin réduit d'un tiers, 2 fois par partie
export const MATERIEL = {
  solaire:  { nom: 'Panneaux solaires', prix: 1,  max: 20, aide: '1 kW en plein soleil' },
  eolienne: { nom: 'Éoliennes',         prix: 6,  max: 3,  aide: '3 kW par vent fort' },
  hydro:    { nom: 'Microturbine sur le torrent', prix: 14, max: 1, aide: '1,5 kW à plein débit' },
  batterie: { nom: 'Batteries',         prix: 3,  max: 8,  aide: '5 kWh de réserve' },
  hydrogene:{ nom: 'Chaîne hydrogène',  prix: 10, max: 1,  aide: 'stock 100 kWh, pile 3 kW' },
};
// Une valeur par tranche, à partir de 6 h le premier jour.
// soleil : part de la puissance crête ; vent : part de la puissance maximale (0 = arrêt) ; torrent : part du débit ; besoin en kW.
// nuages, chute (neige ou pluie) et rafale ne servent qu'au dessin.
export const SCENARIOS = {
  ete: { nom: 'Été, refuge complet', court: 'Été', niveau: 'Facile', budget: 40, seuil: 34, saison: 'ete', nuit: 21, arret: [11, 11, 'orage'],
    resume: 'Du soleil, beaucoup de monde à table et un orage le deuxième après-midi.',
    soleil:  [.3, .7, .8, .65, .25, 0, 0, 0, .3, .7, .5, .12, .15, 0, 0, 0],
    vent:    [.05, .1, .2, .3, .2, .1, .05, .05, .05, .1, .35, 0, .35, .15, .05, .05],
    torrent: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    besoin:  [3, 2, 3.5, 2.5, 5.5, 3, 1, 1, 3, 2, 3.5, 2.5, 5.5, 3, 1, 1],
    nuages:  [.1, .05, .1, .2, .15, .1, .1, .1, .1, .2, .6, 1, .7, .35, .2, .15],
    chute:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .15, 1, .35, 0, 0, 0],
    rafale:  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .15, 1, .2, 0, 0, 0] },
  hiver: { nom: "Tempête d'hiver", court: 'Hiver', niveau: 'Moyen', budget: 45, seuil: 40, saison: 'hiver', nuit: 18, arret: [10, 11, 'tempête'],
    resume: 'Du vent la première nuit, puis la neige, la tempête et un torrent à moitié gelé.',
    soleil:  [.1, .55, .65, .25, 0, 0, 0, 0, .015, .08, .1, .04, 0, 0, 0, 0],
    vent:    [.1, .1, .2, .2, .4, .7, .8, .5, .3, .1, 0, 0, .1, .5, .4, .2],
    torrent: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, .5, .5, .5, .5],
    besoin:  [3, 1.5, 2.5, 2, 5, 2, .8, .8, 3, 1.5, 2.5, 2, 5, 2, .8, .8],
    nuages:  [.12, .05, .1, .15, .25, .25, .3, .5, .78, .88, 1, 1, .92, .75, .6, .5],
    chute:   [0, 0, 0, 0, 0, 0, 0, .12, .45, .6, 1, 1, .7, .4, .2, .1],
    rafale:  [0, 0, 0, 0, 0, 0, 0, 0, 0, .15, 1, 1, .35, 0, 0, 0] },
  froid: { nom: 'Grand froid sans vent', court: 'Grand froid', niveau: 'Difficile', budget: 50, seuil: 45, saison: 'hiver', nuit: 18, arret: null,
    resume: 'Un ciel très pur, presque pas de vent, un torrent pris par la glace et du chauffage partout.',
    soleil:  [.1, .55, .7, .3, 0, 0, 0, 0, .1, .5, .6, .2, 0, 0, 0, 0],
    vent:    [.05, .05, .1, .1, .05, .1, .15, .1, .05, .05, .1, .1, .1, .1, .15, .1],
    torrent: [.4, .4, .4, .4, .3, .3, .3, .3, .3, .3, .3, .3, .2, .2, .2, .2],
    besoin:  [3.5, 2, 2.5, 2.5, 5.5, 2.5, 1.2, 1.2, 3.5, 2, 2.5, 2.5, 5.5, 2.5, 1.2, 1.2],
    nuages:  [.05, .03, .03, .05, .05, .03, .03, .05, .1, .12, .15, .2, .15, .1, .05, .05],
    chute: Array(16).fill(0), rafale: Array(16).fill(0) },
};
export const heure = t => (6 + 3 * t) % 24;
export const journee = t => Math.floor(t / 8);              // 0 : de 6 h à 6 h, premier jour ; 1 : deuxième jour
export const cout = c => Object.entries(MATERIEL).reduce((s, [k, m]) => s + m.prix * (c[k] || 0), 0);
export const depart = c => ({ t: 0, bat: 2.5 * (c.batterie || 0), h2: c.hydrogene ? STOCK_H2 : 0, ballons: [0, 0], bougies: 0, journal: [] });

// Joue une tranche. a : { h2: 'arret' | 'electrolyse' | 'pile', ballon, sobre }
export function jouer(sc, c, e, a) {
  const m = SCENARIOS[sc], t = e.t, cap = 5 * (c.batterie || 0), sobre = !!a.sobre && e.bougies < BOUGIES;
  const sol = (c.solaire || 0) * m.soleil[t], eol = 3 * (c.eolienne || 0) * m.vent[t], hyd = 1.5 * (c.hydro || 0) * m.torrent[t];
  const base = m.besoin[t] * (sobre ? SOBRE : 1), conso = base + (a.ballon ? BALLON : 0);
  let bat = e.bat, res = e.h2, pac = 0, ely = 0, perdu = 0, manque = 0, rendu = 0;
  if (c.hydrogene && a.h2 === 'pile') { pac = Math.min(P_PAC, res * PAC / DT); res -= pac * DT / PAC; }
  let solde = (sol + eol + hyd + pac - conso) * DT;
  if (c.hydrogene && a.h2 === 'electrolyse') { ely = Math.min(P_ELY * DT, (RESERVOIR - res) / ELY, Math.max(0, solde)); res += ely * ELY; solde -= ely; }   // le surplus, avant la batterie
  if (solde >= 0) { const mis = Math.min(solde * BAT, cap - bat); bat += mis; perdu = solde - mis / BAT; }
  else { const pris = Math.min(-solde / BAT, bat); bat -= pris; rendu = pris * BAT; manque = -solde - rendu; }
  const l = { t, sol, eol, hyd, pac, ely: ely / DT, base, conso, perdu, manque, rendu, bat, h2: res, ballon: !!a.ballon, sobre, coupure: manque > .01 ? Math.min(DT, manque / conso) : 0 };
  const ballons = e.ballons.slice(); if (a.ballon && !l.coupure) ballons[journee(t)]++;
  return { t: t + 1, bat, h2: res, ballons, bougies: e.bougies + (sobre ? 1 : 0), journal: [...e.journal, l] };
}
// Score : 500 pour la lumière, 200 pour l'eau chaude, puis économies et réserve si rien ne s'est éteint
export function bilan(sc, c, e) {
  const S = SCENARIOS[sc], somme = f => e.journal.reduce((s, l) => s + f(l), 0), prix = cout(c);
  const coupures = somme(l => l.coupure), perdu = somme(l => l.perdu), eau = e.ballons.reduce((s, n) => s + Math.min(BALLONS_PAR_JOUR, n), 0), ok = coupures === 0;
  const points = { lumiere: Math.max(0, Math.round(500 - 50 * coupures)), eau: 50 * eau, economies: ok ? 10 * (S.budget - prix) : 0, reserve: ok ? Math.round(2 * e.bat + e.h2) : 0, bougies: -30 * e.bougies };
  const etoiles = !ok ? (coupures < 3.05 ? 1 : 0) : eau < 4 ? 1 : prix <= S.seuil ? 3 : 2;
  return { coupures, perdu, eau, prix, points, etoiles, bougies: e.bougies, score: Math.max(0, Object.values(points).reduce((a, b) => a + b)) };
}
// Exploits : à débloquer d'une partie à l'autre
export const EXPLOITS = [
  { id: 'saisons',  nom: 'Quatre saisons ou presque', texte: 'Au moins 2 étoiles dans les trois saisons', ok: (p, b, parties) => Object.keys(SCENARIOS).every(k => parties.some(q => q.sc === k && q.et >= 2)) },
  { id: 'gaspi',    nom: 'Zéro gaspillage', texte: '2 étoiles en perdant moins de 1 kWh', ok: (p, b) => p.et >= 2 && b.perdu < 1 },
  { id: 'torrent',  nom: 'Torrent tranquille', texte: "2 étoiles pendant la tempête d'hiver, sans microturbine", ok: p => p.sc === 'hiver' && p.et >= 2 && !p.c.hydro },
  { id: 'sansh2',   nom: 'Tout en batteries', texte: '2 étoiles pendant le grand froid, sans hydrogène', ok: p => p.sc === 'froid' && p.et >= 2 && !p.c.hydrogene },
  { id: 'lumiere',  nom: 'Pas besoin de bougies', texte: '3 étoiles sans soirée aux bougies, en hiver ou par grand froid', ok: (p, b) => p.sc !== 'ete' && p.et === 3 && !b.bougies },
];
