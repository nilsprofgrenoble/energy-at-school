// ═══ LE REFUGE : bilan d'énergie, calculé toutes les 5 minutes ═══ puissances en kW, énergies en kWh.
// Tout passe par la batterie : les sources la remplissent, le refuge la vide, l'hydrogène fait les deux au choix du joueur.
// Météo, consommations et tailles sont inventées pour le jeu ; les rendements sont des ordres de grandeur réalistes.
export const PAS = 1 / 12, DUREE = 48;
export const BAT = 0.92, ELY = 0.65, PAC = 0.5, P_ELY = 6, P_PAC = 3, RESERVOIR = 100;
export const MINI = .1, GARDE = .3;                       // le refuge se rallume à 10 % de batterie ; l'électrolyseur s'arrête à 30 %
// Une valeur toutes les 3 h (au milieu de l'intervalle), à partir de 6 h le premier jour ; entre deux valeurs, le modèle interpole.
// soleil : part de la puissance crête ; vent : part de la puissance maximale (0 = arrêt) ; torrent : part du débit ; besoin en kW.
// nuages, chute (neige ou pluie) et rafale ne servent qu'au dessin.
export const SCENARIOS = {
  ete: { c: { solaire: 15, eolienne: 0, hydro: 0, batterie: 4, hydrogene: 1 }, h2: 30, nom: 'Été, refuge complet', court: 'Été', niveau: 'Facile', saison: 'ete', nuit: 21, arret: [11, 11, 'orage'],
    resume: 'Beaucoup de soleil le jour, rien la nuit, et un orage le deuxième après-midi.',
    soleil:  [.3, .7, .8, .65, .25, 0, 0, 0, .3, .7, .5, .12, .15, 0, 0, 0],
    vent:    [.05, .1, .2, .3, .2, .1, .05, .05, .05, .1, .35, 0, .35, .15, .05, .05],
    torrent: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    besoin:  [3, 2, 3.5, 2.5, 5.5, 3, 1, 1, 3, 2, 3.5, 2.5, 5.5, 3, 1, 1],
    nuages:  [.1, .05, .1, .2, .15, .1, .1, .1, .1, .2, .6, 1, .7, .35, .2, .15],
    chute:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .15, 1, .35, 0, 0, 0],
    rafale:  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .15, 1, .2, 0, 0, 0] },
  hiver: { c: { solaire: 4, eolienne: 3, hydro: 0, batterie: 4, hydrogene: 1 }, h2: 30, nom: "Tempête d'hiver", court: 'Hiver', niveau: 'Moyen', saison: 'hiver', nuit: 18, arret: [10, 11, 'tempête'],
    resume: 'Beaucoup de vent la première nuit. Puis la tempête arrive et arrête les éoliennes.',
    soleil:  [.1, .55, .65, .25, 0, 0, 0, 0, .015, .08, .1, .04, 0, 0, 0, 0],
    vent:    [.1, .1, .2, .2, .4, .7, .8, .5, .3, .1, 0, 0, .1, .5, .4, .2],
    torrent: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, .5, .5, .5, .5],
    besoin:  [3, 1.5, 2.5, 2, 5, 2, .8, .8, 3, 1.5, 2.5, 2, 5, 2, .8, .8],
    nuages:  [.12, .05, .1, .15, .25, .25, .3, .5, .78, .88, 1, 1, .92, .75, .6, .5],
    chute:   [0, 0, 0, 0, 0, 0, 0, .12, .45, .6, 1, 1, .7, .4, .2, .1],
    rafale:  [0, 0, 0, 0, 0, 0, 0, 0, 0, .15, 1, 1, .35, 0, 0, 0] },
  froid: { c: { solaire: 18, eolienne: 0, hydro: 1, batterie: 4, hydrogene: 1 }, h2: 30, nom: 'Grand froid sans vent', court: 'Grand froid', niveau: 'Difficile', saison: 'hiver', nuit: 18, arret: null,
    resume: 'Du soleil quelques heures seulement, un torrent presque gelé, et de très longues soirées.',
    soleil:  [.1, .55, .7, .3, 0, 0, 0, 0, .1, .5, .6, .2, 0, 0, 0, 0],
    vent:    [.05, .05, .1, .1, .05, .1, .15, .1, .05, .05, .1, .1, .1, .1, .15, .1],
    torrent: [.4, .4, .4, .4, .3, .3, .3, .3, .3, .3, .3, .3, .2, .2, .2, .2],
    besoin:  [3.5, 2, 2.5, 2.5, 5.5, 2.5, 1.4, 1.4, 3.5, 2, 2.5, 2.5, 5.5, 2.5, 1.4, 1.4],
    nuages:  [.05, .03, .03, .05, .05, .03, .03, .05, .1, .12, .15, .2, .15, .1, .05, .05],
    chute: Array(16).fill(0), rafale: Array(16).fill(0) },
};
// « Le pari » : trois refuges sous la même météo. Sources différentes, mais même énergie produite en 48 h (vérifié par le test).
const METEO = { h2: 10, saison: 'hiver', nuit: 18, arret: null,
  soleil:  [.25, .65, .75, .45, .05, 0, 0, 0, .04, .1, .12, .05, 0, 0, 0, 0],
  vent:    [.021, .021, .052, .052, .156, .364, .52, .52, .572, .52, .468, .416, .364, .364, .312, .208],
  torrent: Array(16).fill(1),
  besoin:  [3, 2, 2.5, 2, 4, 2, 1, 1, 3, 2, 2.5, 2, 4, 2, 1, 1],
  nuages:  [.05, .05, .1, .15, .2, .3, .4, .6, .8, .9, .9, .9, .8, .6, .5, .5],
  chute: Array(16).fill(0), rafale: Array(16).fill(0) };
export const PARIS = {
  soleil: { ...METEO, court: 'Tout solaire', c: { solaire: 18, eolienne: 0, hydro: 0, batterie: 4, hydrogene: 1 } },
  vent:   { ...METEO, court: 'Tout éolien',  c: { solaire: 0, eolienne: 3, hydro: 0, batterie: 4, hydrogene: 1 } },
  melange:{ ...METEO, court: 'Mélangé',      c: { solaire: 6, eolienne: 2, hydro: 0, batterie: 4, hydrogene: 1 } },
};
export const TOUS = { ...SCENARIOS, ...PARIS };
const valeur = (tab, t) => { const x = Math.max(0, Math.min(15, t / 3 - .5)), i = Math.floor(x); return tab[i] + (tab[Math.min(15, i + 1)] - tab[i]) * (x - i); };
export const capacite = sc => 5 * TOUS[sc].c.batterie;
// Puissances des sources et du refuge à l'instant t (en heures depuis 6 h le premier jour)
export function puissances(sc, t) {
  const m = TOUS[sc], sol = m.c.solaire * valeur(m.soleil, t), eol = 3 * m.c.eolienne * valeur(m.vent, t), hyd = 1.5 * m.c.hydro * valeur(m.torrent, t);
  return { sol, eol, hyd, prod: sol + eol + hyd, conso: valeur(m.besoin, t) };
}
export const depart = sc => ({ t: 0, bat: capacite(sc) / 2, h2: TOUS[sc].h2, mode: 'arret', noir: false, heures: 0, perdu: 0, arret: null });
// Avance de 5 minutes. mode : 'arret', 'stocker' (électrolyseur) ou 'utiliser' (pile). « arret » dit pourquoi l'appareil s'est coupé tout seul.
export function avancer(sc, e, mode = e.mode) {
  const p = puissances(sc, e.t), cap = capacite(sc); let { bat, h2, noir, heures, perdu } = e, arret = null;
  if (mode === 'stocker' && (h2 >= RESERVOIR - 1e-6 || bat <= GARDE * cap)) { arret = h2 >= RESERVOIR - 1e-6 ? 'plein' : 'bas'; mode = 'arret'; }
  if (mode === 'utiliser' && (h2 <= 1e-6 || bat >= cap - 1e-6)) { arret = h2 <= 1e-6 ? 'vide' : 'charge'; mode = 'arret'; }
  const ely = mode === 'stocker' ? Math.min(P_ELY, (RESERVOIR - h2) / ELY / PAS) : 0, pac = mode === 'utiliser' ? Math.min(P_PAC, h2 * PAC / PAS) : 0;
  if (noir && bat >= MINI * cap) noir = false;
  let conso = noir ? 0 : p.conso, net = p.prod + pac - ely - conso;
  if (!noir && net < 0 && bat < -net * PAS / BAT) { noir = true; conso = 0; net = Math.max(0, p.prod + pac - ely); }   // la batterie ne suit plus : tout s'éteint
  if (noir) heures += PAS;
  const lost = net > 0 ? Math.max(0, net * PAS - (cap - bat) / BAT) : 0;
  bat = Math.max(0, Math.min(cap, bat + (net > 0 ? net * BAT : net / BAT) * PAS)); h2 += (ely * ELY - pac / PAC) * PAS;
  return { t: e.t + PAS, bat, h2: Math.max(0, h2), mode, noir, heures, perdu: perdu + lost, arret, flux: { ...p, conso, ely, pac, net, perte: lost / PAS } };
}
// Dans combien d'heures la batterie sera pleine ou vide, si rien ne change
export function prevoir(sc, e, max = 24) {
  let x = e; for (let i = 0; i < max / PAS && x.t < DUREE - PAS / 2; i++) { x = avancer(sc, x); if (x.noir) return { quoi: 'vide', t: x.t }; if (x.bat >= capacite(sc) - 1e-6) return { quoi: 'pleine', t: x.t }; }
  return null;
}
// 1 étoile : 3 h dans le noir au plus. 2 étoiles : jamais dans le noir. 3 étoiles : en plus, autant d'hydrogène à la fin qu'au départ.
export function bilan(sc, e) {
  const ok = e.heures === 0, points = { lumiere: Math.max(0, Math.round(500 - 50 * e.heures)), hydrogene: ok ? Math.round(4 * e.h2) : 0, batterie: ok ? Math.round(100 * e.bat / capacite(sc)) : 0 };
  return { points, score: points.lumiere + points.hydrogene + points.batterie, etoiles: !ok ? (e.heures <= 3 ? 1 : 0) : e.h2 >= TOUS[sc].h2 - .5 ? 3 : 2 };
}
// Conduite automatique, la même pour tous : stocker à 100 %, arrêter à 80 % ; utiliser l'hydrogène à 30 %, arrêter à 50 %.
export function piloter(sc) {
  const cap = capacite(sc), j = []; let e = depart(sc);
  while (e.t < DUREE - PAS / 2) {
    const q = e.bat / cap; let m = e.mode; if ((m === 'stocker' && q < .8) || (m === 'utiliser' && q > .5)) m = 'arret';
    if (m === 'arret') m = q >= .99 ? 'stocker' : q <= .3 && e.h2 > .5 ? 'utiliser' : m;
    e = avancer(sc, e, m); j.push([e.t, e.bat / cap, e.h2 / RESERVOIR, e.noir]);
  }
  return { heures: e.heures, j };
}
export const energie = (sc, quoi = 'prod') => { let s = 0; for (let i = 0; i < DUREE / PAS; i++) s += puissances(sc, i * PAS)[quoi] * PAS; return s; };
