// node src/refuge/modele.test.mjs : chaque saison reste gagnable, et l'énergie se conserve à chaque tranche.
import assert from 'node:assert/strict';
import * as M from './modele.js';
// Parties témoins : une lettre par tranche (a : attendre, e : électrolyseur, p : pile ; majuscule : eau chaude)
const TEMOINS = {
  ete: [{ solaire: 12, eolienne: 0, hydro: 0, batterie: 3, hydrogene: 1 }, 'aEeEapaaaAAappaa'],
  hiver: [{ solaire: 2, eolienne: 1, hydro: 1, batterie: 2, hydrogene: 1 }, 'aaaaaAAaaaPapaAa'],
  froid: [{ solaire: 18, eolienne: 0, hydro: 0, batterie: 8, hydrogene: 0 }, 'aAAaaaaaaAAaaaaa'],
};
const H2 = { a: 'arret', e: 'electrolyse', p: 'pile' };
for (const [sc, [c, actes]] of Object.entries(TEMOINS)) {
  assert.ok(M.cout(c) <= M.SCENARIOS[sc].budget, sc);
  let e = M.depart(c);
  for (const x of actes) {
    const avant = e.bat; e = M.jouer(sc, c, e, { h2: H2[x.toLowerCase()], ballon: x !== x.toLowerCase() });
    const l = e.journal.at(-1), charge = Math.max(0, e.bat - avant) / M.BAT;
    const entree = (l.sol + l.eol + l.hyd + l.pac) * M.DT + l.rendu + l.manque, sortie = (l.conso + l.ely) * M.DT + charge + l.perdu;
    assert.ok(Math.abs(entree - sortie) < 1e-9, `${sc}, tranche ${l.t} : ${entree} et ${sortie} kWh`);
    assert.ok(e.bat >= -1e-9 && e.bat <= 5 * c.batterie + 1e-9 && e.h2 >= -1e-9 && e.h2 <= M.RESERVOIR + 1e-9, sc);
  }
  assert.equal(M.bilan(sc, c, e).etoiles, 3, sc);
}
console.log('Refuge : trois saisons gagnables, énergie conservée.');
