// node src/refuge/modele.test.mjs : l'énergie se conserve à chaque pas, chaque saison se gagne en réagissant simplement, et ne rien faire ne suffit pas.
import assert from 'node:assert/strict';
import * as M from './modele.js';
// Conduite simple : on stocke dès que la batterie dépasse a, on arrête sous b ; on utilise l'hydrogène sous c, on arrête au-dessus de d.
const partie = (sc, seuils) => {
  let e = M.depart(sc); const cap = M.capacite(sc);
  while (e.t < M.DUREE - M.PAS / 2) {
    const r = e.bat / cap, [a, b, c, d] = seuils || [], mode = !seuils ? 'arret' : e.mode === 'stocker' ? (r < b ? 'arret' : 'stocker') : e.mode === 'utiliser' ? (r > d ? 'arret' : 'utiliser') : r >= a ? 'stocker' : r <= c ? 'utiliser' : 'arret';
    const x = M.avancer(sc, e, mode), F = x.flux, var_ = (x.bat - e.bat) * (x.bat > e.bat ? 1 / M.BAT : M.BAT);
    assert.ok(Math.abs((F.prod + F.pac - F.ely - F.conso - F.perte) * M.PAS - var_) < 1e-9, `${sc}, t = ${e.t} : bilan de la batterie`);
    assert.ok(Math.abs(x.h2 - e.h2 - (F.ely * M.ELY - F.pac / M.PAC) * M.PAS) < 1e-9, `${sc}, t = ${e.t} : bilan du réservoir`);
    assert.ok(x.bat >= 0 && x.bat <= cap + 1e-9 && x.h2 >= 0 && x.h2 <= M.RESERVOIR + 1e-9, sc);
    e = x;
  }
  return M.bilan(sc, e).etoiles;
};
for (const sc of Object.keys(M.SCENARIOS)) {
  assert.ok(partie(sc) < 2, `${sc} : ne rien faire ne doit pas suffire`);
  assert.ok(partie(sc, [.9, .8, .4, .6]) >= 2, `${sc} : une conduite attentive doit réussir`);
}
// Le pari : même énergie produite, plus que nécessaire, et seul le refuge mélangé tient avec la conduite automatique.
const E = Object.keys(M.PARIS).map(k => M.energie(k)); assert.ok(Math.max(...E) - Math.min(...E) < .01 * E[0], `énergies différentes : ${E}`); assert.ok(E[0] > M.energie('soleil', 'conso'));
assert.ok(M.piloter('soleil').heures > 3 && M.piloter('vent').heures > 3); assert.equal(M.piloter('melange').heures, 0);
for (const k of Object.keys(M.PARIS)) partie(k, [.99, .8, .3, .5]);
console.log('Refuge : énergie conservée, trois saisons gagnables, aucune sans agir.');
