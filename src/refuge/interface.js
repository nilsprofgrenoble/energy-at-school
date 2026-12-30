// ═══ LE REFUGE : écrans et déroulé du jeu ═══
// monter(racine, { quitter }) installe le jeu dans un élément et renvoie la fonction qui le retire.
// Le temps défile seul ; une seule règle (la batterie ne doit jamais être vide) et deux boutons (stocker, utiliser l'hydrogène).
// Parties, exploits et aide déjà vue : gardés sur l'appareil seulement (localStorage), rien n'est envoyé.
import { SCENARIOS, PARIS, TOUS, PAS, DUREE, P_ELY, P_PAC, capacite, puissances, depart, avancer, prevoir, bilan, piloter, energie } from './modele.js';
import { creerScene } from './scene.js';

const f = (x, d = 1) => (Math.abs(x) < .05 ? 0 : x).toLocaleString('fr-FR', { maximumFractionDigits: d });
const ic = n => `<svg class="i" aria-hidden="true"><use href="#rf-${n}"/></svg>`;
const CLE = 'es-refuge-v2', VITESSE = .55;                  // heures de jeu par seconde
const SYMBOLES = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="rf-solaire" viewBox="0 0 24 24"><path d="M5 6h14l3 10H2zM12 6v10M3.500 11h17M12 16v4M8 20h8"/></symbol>
<symbol id="rf-eolienne" viewBox="0 0 24 24"><path d="M12 10.500V22M9 22h6M12 7V1.500M10.700 9 5.500 12.500M13.300 9l5.200 3.500"/><circle cx="12" cy="8.500" r="1.600"/></symbol>
<symbol id="rf-hydro" viewBox="0 0 24 24"><circle cx="12" cy="10" r="3"/><path d="M12 7V3M12 17v-4M9 10H5M19 10h-4M14.100 7.900l2.600-2.600M7.300 14.700l2.600-2.600M9.900 7.900 7.300 5.300M16.700 14.700l-2.600-2.600M2 21c2-2 4-2 6 0s4 2 6 0 5-2 8 0"/></symbol>
<symbol id="rf-batterie" viewBox="0 0 24 24"><rect x="2" y="7" width="17" height="11" rx="2"/><path d="M22 11v3M6 10.500v4M10 10.500v4M14 10.500v4"/></symbol>
<symbol id="rf-hydrogene" viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="6"/><path d="M8.500 9.500v5M12.500 9.500v5M8.500 12h4M15.500 13h2.200l-2.200 2.400h2.400"/></symbol>
<symbol id="rf-etoile" viewBox="0 0 24 24"><path d="M12 2.500l2.900 6.200 6.800.8-5 4.600 1.300 6.700L12 17.500l-6 3.300 1.300-6.700-5-4.600 6.800-.8z"/></symbol>
<symbol id="rf-retour" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></symbol>
<symbol id="rf-aide" viewBox="0 0 24 24"><path d="M8.800 9a3.300 3.300 0 1 1 4.900 2.900c-1.200.7-1.700 1.300-1.700 2.600M12 18.300v.1"/></symbol>
<symbol id="rf-bas" viewBox="0 0 24 24"><path d="M12 4v15M5.500 12.500 12 19l6.500-6.500"/></symbol>
<symbol id="rf-haut" viewBox="0 0 24 24"><path d="M12 20V5M5.500 11.500 12 5l6.500 6.500"/></symbol>
<symbol id="rf-balance" viewBox="0 0 24 24"><path d="M12 3v18M7.500 21h9M4 7h16M4 7l-2.500 7h5zM20 7l-2.500 7h5z"/></symbol>
<symbol id="rf-pause" viewBox="0 0 24 24"><path d="M8.500 5v14M15.500 5v14"/></symbol>
<symbol id="rf-lire" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></symbol>
<symbol id="rf-plein" viewBox="0 0 24 24"><path d="M4 9.500V4h5.500M14.500 4H20v5.500M20 14.500V20h-5.500M9.500 20H4v-5.500"/></symbol>
<symbol id="rf-reduit" viewBox="0 0 24 24"><path d="M9.500 4v5.500H4M20 9.500h-5.500V4M14.500 20v-5.500H20M4 14.500h5.500V20"/></symbol>
</svg>`;

// ── Plein écran : absent sur iPhone, où le navigateur ne le permet pas ──
const enPlein = () => document.fullscreenElement || document.webkitFullscreenElement;
const pleinPossible = () => document.fullscreenEnabled || document.webkitFullscreenEnabled;
const quitterPlein = () => { if (enPlein()) Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {}); };
const basculerPlein = el => { if (enPlein()) quitterPlein(); else Promise.resolve((el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' })).catch(() => {}); };

// ── Aide de la première partie : trois bulles au départ, puis une au moment où chaque bouton devient utile (le temps s'arrête) ──
const DEBUT = [
  ['.batterie', 'Cette batterie alimente le refuge. Votre mission : qu’elle ne soit <b>jamais vide</b> pendant 48 heures.'],
  ['.previsions', 'Ce qui vous attend. En <b class="vert">vert</b>, il y a trop d’énergie : la batterie se remplit. En <b class="rouge">rouge</b>, il en manque : elle se vide.'],
  ['.lancer', 'C’est tout pour commencer. Lancez, je vous dirai quand agir.'],
];
const avantVide = (sc, e) => { const v = prevoir(sc, e, 6); return v?.quoi === 'vide' ? v.t - e.t : 99; };
const MOMENTS = [
  { id: 'plein', cible: 'stocker', si: e => e.mode === 'arret' && e.flux.perte > .3, texte: 'La batterie est pleine : l’énergie en trop est perdue. Appuyez ici pour la mettre de côté dans l’hydrogène.' },
  { id: 'soir', cible: 'stocker', si: (e, r) => e.mode === 'stocker' && r < .8 && e.flux.net < -.5, texte: 'Il n’y a plus assez d’énergie en trop : l’électrolyseur vide la batterie. Appuyez de nouveau pour l’arrêter.' },
  { id: 'bas', cible: 'utiliser', si: (e, r, sc) => e.mode === 'arret' && r < .5 && e.h2 > 5 && avantVide(sc, e) < 6, texte: 'La batterie se vide. Appuyez ici : l’hydrogène mis de côté la recharge. La pile s’arrêtera seule quand la batterie sera pleine.' },
];
const ARRETS = { plein: 'Réservoir plein : l’électrolyseur s’est arrêté.', bas: 'Batterie trop basse : l’électrolyseur s’est arrêté.', vide: 'Plus d’hydrogène : la pile s’est arrêtée.', charge: 'Batterie pleine : la pile s’est arrêtée.' };
const EXPLOITS = [
  { id: 'saisons', nom: 'Par tous les temps', texte: 'Au moins 2 étoiles dans les trois saisons', ok: (p, parties) => Object.keys(SCENARIOS).every(k => parties.some(q => q.sc === k && q.et >= 2)) },
  { id: 'gaspi', nom: 'Rien ne se perd', texte: 'Été réussi en perdant moins de 5 kWh', ok: p => p.sc === 'ete' && p.et >= 2 && p.perdu < 5 },
  { id: 'reserve', nom: 'Bien au-delà', texte: 'Finir avec au moins 50 % d’hydrogène, sans coupure', ok: p => p.et >= 2 && p.h2 >= 50 },
  { id: 'fil', nom: 'Sur le fil', texte: 'Aucune coupure, mais une batterie descendue sous 10 %', ok: p => p.et >= 2 && p.min < .1 },
  { id: 'gestes', nom: 'Main légère', texte: 'Aucune coupure en appuyant 6 fois au plus', ok: p => p.et >= 2 && p.gestes <= 6 },
];
const quand = t => { const x = t + 6, h = Math.floor(x % 24 + 1e-6); return { h, m: Math.floor((x % 1) * 6 + 1e-6) * 10 % 60, jour: x < 30 ? 1 : 2, nuit: sc => h >= TOUS[sc].nuit || h < 6 }; };

export function monter(racine, { quitter }) {
  const calme = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  racine.innerHTML = `${SYMBOLES}<canvas role="img" aria-label="Le refuge dans son paysage de montagne, avec ses sources d'énergie"></canvas><div class="puces" aria-hidden="true"></div><div class="hud"></div><div class="annonce" role="status"></div><div class="vue"></div>`;
  const $ = s => racine.querySelector(s), cv = $('canvas'), scene = creerScene(cv, calme);
  let S = { vue: 'titre', sc: 'ete' }, e = depart('ete'), J = [], marche = false, vite = 1, gestes = 0, mini = 1, reste = 0;
  let aide = null, moment = null, mot = null, dernier = null, vivant = true, boucle = 0, msPrec = 0, taillePrec = '', hudPrec = '', T = 6, pPrec = {};

  const lire = () => { try { const m = JSON.parse(localStorage.getItem(CLE)); if (m && Array.isArray(m.parties)) return { parties: m.parties.filter(p => SCENARIOS[p.sc]), exploits: m.exploits || [], vu: m.vu || {} }; } catch { /* mémoire indisponible */ } return { parties: [], exploits: [], vu: {} }; };
  const memoire = lire();
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(memoire)); } catch { /* navigation privée : la partie se joue quand même */ } };
  const record = sc => memoire.parties.filter(p => p.sc === sc).sort((a, b) => b.score - a.score)[0];
  const etoiles = (n, t) => `<span class="et" role="img" aria-label="${n} étoile${n > 1 ? 's' : ''} sur 3">${[0, 1, 2].map(i => `<svg style="width:${t}px;height:${t}px;fill:${i < n ? '#f5a31a' : '#dccfbf'}"><use href="#rf-etoile"/></svg>`).join('')}</span>`;

  // ── Prévisions : au-dessus du trait, trop d'énergie ; au-dessous, pas assez ──
  const fondNuits = (sc, h) => { const n = TOUS[sc].nuit - 6; return [0, 24].map(d => `<rect x="${10 * (d + n)}" y="0" width="${10 * (24 - n)}" height="${h}" fill="#e4e4ef"/>`).join('') + [[n / 2, 'Jour 1'], [(n + 24) / 2, 'Nuit 1'], [24 + n / 2, 'Jour 2'], [(n + 72) / 2, 'Nuit 2']].map(([t, m]) => `<text x="${10 * t}" y="13" text-anchor="middle">${m}</text>`).join(''); };
  const heures = y => [[0, '6 h'], [12, '18 h'], [24, '6 h'], [36, '18 h']].map(([t, m]) => `<text x="${10 * t + 2}" y="${y}">${m}</text>`).join('');
  function previsions(sc) {
    const pts = Array.from({ length: 193 }, (_, i) => { const p = puissances(sc, i / 4); return [i * 2.5, p.prod - p.conso]; }), Y = 66, aire = s => `M0 ${Y}${pts.map(([x, v]) => `L${x} ${(Y - Math.max(0, v * s) * s * 4.4).toFixed(1)}`).join('')}L480 ${Y}Z`, m = TOUS[sc];
    return `<svg class="previsions" viewBox="0 0 480 114" role="img" aria-label="Prévisions sur 48 heures : périodes où il y a trop d'énergie, en vert, et pas assez, en rouge"><g font-weight="700" font-size="15" fill="#44546b">${fondNuits(sc, 97)}<path d="${aire(1)}" fill="#3aa655"/><path d="${aire(-1)}" fill="#dc4a3d"/><path d="M0 ${Y}H480" stroke="#44546b" stroke-width="1.200"/>${m.arret ? `<text x="${15 * (m.arret[0] + m.arret[1] + 1)}" y="${m.arret[2] === 'orage' ? 36 : 60}" text-anchor="middle" fill="#0c1a2e">${m.arret[2]}</text>` : ''}${heures(112)}</g><rect class="passe" width="0" height="97" fill="#fffaf3" opacity=".68"/><path class="ici" d="M0 0V97" stroke="#0c1a2e" stroke-width="3"/></svg>`;
  }

  // ── Écrans ──
  function titre() {
    return `<div class="titre"><h1>Le<br>refuge</h1></div><section class="panneau"><p>Un refuge isolé en montagne, sans ligne électrique. Gardez-le éclairé pendant 48&nbsp;heures.</p>
    <div class="saisons" role="group" aria-label="Choisir la saison">${Object.entries(SCENARIOS).map(([k, m]) => { const r = record(k); return `<button data-a="saison" data-k="${k}" aria-pressed="${S.sc === k}"><b>${m.court}</b><small>${m.niveau}</small>${r ? `<span>${etoiles(r.et, 15)}<small>${r.score} pts</small></span>` : '<small>à découvrir</small>'}</button>`; }).join('')}</div>
    <p class="dit">${TOUS[S.sc].resume}</p><button class="go" data-a="jeu">Jouer</button><button class="pari" data-a="pari">${ic('balance')}<span>Le pari<small>trois refuges, une même météo : lequel tiendra ?</small></span></button>${memoire.parties.length ? '<button class="lien" data-a="historique">Mes parties et mes exploits</button>' : ''}
    <p class="note">Jeu librement inspiré de <a href="https://www.cea.fr/multimedia/Pages/richmedias/prisonnier-quantique/jeu-mix-energetique.aspx" target="_blank" rel="noopener noreferrer">«&nbsp;Fabriquer son mix énergétique&nbsp;»</a>, un mini-jeu du <i>Prisonnier quantique</i> (CEA, avec Réseau Canopé).</p>
    <details class="note"><summary>Qui a créé le jeu du CEA ?</summary>Conception, scénario et développement : Julien Arlot. Scénario et conception des puzzles : Céline Lipari. Conception et scénario : François Renou. Conseil scientifique pour le mix énergétique : Sébastien Rosini. Illustrations : Corinne Beurtey (mini-jeux) et Jérôme Lignier (aventure). Le refuge est une création distincte, sans leur participation.</details></section>`;
  }
  // ── Le pari : même météo, même énergie produite, sources différentes ──
  const CARTES = { soleil: ['Tout solaire', '18 panneaux', ['solaire']], vent: ['Tout éolien', '3 éoliennes', ['eolienne']], melange: ['Mélangé', '6 panneaux, 2 éoliennes', ['solaire', 'eolienne']] };
  function meteo() {
    const y = (q, k, m) => Array.from({ length: 97 }, (_, i) => `L${i * 5} ${(82 - 60 * puissances(q, i / 2)[k] / m).toFixed(1)}`).join('');
    return `<svg class="previsions" viewBox="0 0 480 104" role="img" aria-label="Météo : grand soleil et pas de vent le premier jour, puis du vent et un ciel couvert"><g font-weight="700" font-size="15" fill="#44546b">${fondNuits('melange', 82)}<path d="M0 82${y('soleil', 'sol', 14)}L480 82Z" fill="#f2a51c" opacity=".85"/><path d="M0 82${y('vent', 'eol', 6)}L480 82Z" fill="#2aa58a" opacity=".6"/>${heures(101)}</g></svg><div class="leg"><span><i style="background:var(--sol)"></i>Soleil</span><span><i style="background:var(--eol)"></i>Vent</span></div>`;
  }
  function pari() {
    return `<section class="panneau fin"><h1>Quel refuge restera éclairé ?</h1><p>Même météo, même batterie, même réservoir. En 48 heures, les trois refuges produisent <b>la même quantité d’énergie</b> : seules leurs sources changent.</p>${meteo()}
    <div class="saisons" role="group" aria-label="Choisir un refuge">${Object.entries(CARTES).map(([k, [n, d, i]]) => `<button data-a="saison" data-k="${k}" aria-pressed="${S.sc === k}"><span class="icones">${i.map(q => `<span style="color:var(--${q === 'solaire' ? 'sol' : 'eol'})">${ic(q)}</span>`).join('')}</span><b>${n}</b><small>${d}</small></button>`).join('')}</div>
    <button class="go" data-a="jeu">Parier et jouer</button></section>`;
  }
  function finPari() {
    const R = Object.fromEntries(Object.keys(PARIS).map(k => [k, piloter(k)])), gagne = S.sc === 'melange', noir = h => h ? `${f(h)} h dans le noir` : 'jamais dans le noir', prod = f(energie(S.sc), 0), conso = f(energie(S.sc, 'conso'), 0);
    const pourquoi = { soleil: 'Le premier jour, vous aviez beaucoup trop d’énergie. Ensuite, le ciel s’est couvert et il a fallu tenir un jour et demi presque sans soleil.', vent: 'Le vent ne s’est levé que la première nuit : tout le premier jour, le refuge a dû vivre sur ses réserves.', melange: 'Le soleil a tenu le premier jour, puis le vent a pris le relais quand le ciel s’est couvert.' }[S.sc];
    return `<section class="panneau fin"><h1>${gagne ? 'Pari gagné' : 'Pari perdu'} : ${gagne ? 'c’est le refuge mélangé qui tient' : 'c’est le refuge mélangé qui tenait'}</h1><p><b>Votre partie, ${CARTES[S.sc][0].toLowerCase()} : ${noir(e.heures)}.</b> ${pourquoi}</p>
    <div><h2>Les trois refuges, conduits par le jeu</h2><p>Avec les mêmes réglages automatiques pour tous. La courbe est le niveau de la batterie ; en rouge, le refuge est éteint.</p>${Object.keys(PARIS).map(k => `<div class="compare${k === S.sc ? ' choisi' : ''}"><b>${CARTES[k][0]}</b><span>${noir(R[k].heures)}</span>${niveau(k, R[k].j)}</div>`).join('')}</div>
    <div><h2>Ce qu’il faut retenir</h2><p>Chaque refuge a produit environ ${prod} kWh, plus que les ${conso} kWh nécessaires. Mais l’énergie doit arriver <b>au bon moment</b>, ou pouvoir être stockée. Des sources qui ne faiblissent pas en même temps se complètent : c’est l’intérêt d’un mix énergétique.</p></div>
    <button class="go" data-a="pari">Essayer un autre refuge</button><div class="liens"><button class="lien" data-a="jeu">Rejouer celui-ci</button><button class="lien" data-a="titre">Retour aux saisons</button></div>
    <p class="note">Ce résultat vaut pour cette météo, inventée pour le jeu : une autre pourrait mettre le mélange en difficulté. Réglages automatiques : stocker à 100 % de batterie, arrêter à 80 % ; utiliser l’hydrogène à 30 %, arrêter à 50 %. Batterie de 20 kWh, réservoir de 100 kWh rempli à 10 % au départ. Le kilowattheure (kWh) est une énergie : 1 kW pendant 1 h.</p></section>`;
  }
  const bandes = (j, h, y) => j.map((q, i) => q[3] && i ? `<rect x="${10 * j[i - 1][0]}" y="${y}" width="${10 * (q[0] - j[i - 1][0]) + .5}" height="${h}" fill="#dc4a3d" opacity=".55"/>` : '').join('');
  const niveau = (sc, j) => `<svg class="previsions" viewBox="0 0 480 62" aria-hidden="true"><rect width="480" height="62" fill="#f3e9dd"/>${bandes(j, 62, 0)}<path d="M0 62${j.filter((_, i) => i % 3 === 0).map(q => `L${(10 * q[0]).toFixed(1)} ${(60 - 54 * q[1]).toFixed(1)}`).join('')}L480 62Z" fill="#ffa869" stroke="#ea580c" stroke-width="2"/></svg>`;
  const bouton = (k, ico, nom, aide) => `<button class="action" data-a="mode" data-k="${k}" aria-pressed="false">${ic(ico)}<span>${nom}<small>${aide}</small></span></button>`;
  function jeu() {
    return `<section class="panneau jeu">${previsions(S.sc)}
    <div class="stocks"><div class="jauge batterie"><u></u><b>${ic('batterie')}Batterie <em class="pc"></em></b><em class="net"></em></div><p class="dit" role="status"></p>
    <div class="duo">${bouton('stocker', 'bas', 'Stocker en hydrogène', `prend ${P_ELY} kW à la batterie`)}${bouton('utiliser', 'haut', 'Utiliser l’hydrogène', `rend ${P_PAC} kW à la batterie`)}</div>
    <div class="jauge hydrogene"><u></u><b>${ic('hydrogene')}Hydrogène <em class="pc"></em></b><em class="net"></em></div></div>
    <div class="temps"><button class="go lancer" data-a="marche"></button><button class="vite" data-a="vite" aria-pressed="false">Vitesse ×2</button></div></section>`;
  }
  function courbes() {          // ce qui s'est passé : niveaux de la batterie et de l'hydrogène, périodes dans le noir
    const Y = v => (94 - 76 * v).toFixed(1), trait = i => J.map((q, j) => `${j ? 'L' : 'M'}${(10 * q[0]).toFixed(1)} ${Y(q[i])}`).join(''); let noirs = '';
    J.forEach((q, j) => { if (q[3] && j) noirs += `<rect x="${10 * J[j - 1][0]}" y="18" width="${10 * (q[0] - J[j - 1][0]) + .5}" height="76" fill="#dc4a3d" opacity=".55"/>`; });
    return `<svg class="previsions" viewBox="0 0 480 114" role="img" aria-label="Niveaux de la batterie et de l'hydrogène pendant les 48 heures"><g font-weight="700" font-size="15" fill="#44546b">${fondNuits(S.sc, 94)}${noirs}<path d="M0 94H480" stroke="#44546b"/>${heures(111)}</g><path d="${trait(1)}" fill="none" stroke="#ea580c" stroke-width="3"/><path d="${trait(2)}" fill="none" stroke="#8b5cf6" stroke-width="3"/></svg>
    <div class="leg"><span><i style="background:var(--bat)"></i>Batterie</span><span><i style="background:var(--pac)"></i>Hydrogène</span>${e.heures ? '<span><i style="background:#e98178"></i>Refuge éteint</span>' : ''}</div>`;
  }
  function fin() {
    if (PARIS[S.sc]) return finPari();
    const b = bilan(S.sc, e), P = b.points, coupure = J.find(q => q[3]), q = coupure && quand(coupure[0]), moy = J.length ? puissancesMoyennes(S.sc) : 1, suivante = Object.keys(SCENARIOS)[Object.keys(SCENARIOS).indexOf(S.sc) + 1];
    const tit = b.etoiles === 3 ? 'Mission accomplie, et le réservoir est prêt pour la suite' : b.etoiles === 2 ? 'Mission accomplie : jamais dans le noir' : b.etoiles ? 'Presque : une courte coupure' : 'Le refuge est resté trop longtemps dans le noir';
    const conseil = coupure ? `Le refuge s’est éteint ${q.nuit(S.sc) ? 'la nuit' : 'le jour'} ${q.jour}, vers ${q.h} h : la batterie était vide. ${coupure[2] > .08 ? 'Il restait pourtant de l’hydrogène : utilisez-le plus tôt, dès que la batterie baisse.' : 'Le réservoir d’hydrogène aussi. Stockez davantage quand la batterie est pleine.'}`
      : b.etoiles === 2 ? `Pour la troisième étoile, finissez avec au moins ${TOUS[S.sc].h2} % d’hydrogène, comme au départ. ${e.perdu > 12 ? `Vous avez perdu ${f(e.perdu, 0)} kWh quand la batterie était pleine : de quoi alimenter le refuge ${f(e.perdu / moy, 0)} h.` : 'N’utilisez la pile que lorsque la batterie en a besoin.'}` : suivante ? 'Essayez maintenant une saison plus difficile.' : 'Vous avez réussi la saison la plus difficile.';
    const ligne = (n, v, d) => `<tr><td>${n}<small>${d}</small></td><td>${v > 0 ? '+' : ''}${v}</td></tr>`;
    return `<section class="panneau fin"><div class="score"><div>${etoiles(b.etoiles, 38)}<h1>${tit}</h1></div><div class="pts"><b>${b.score}</b>points${dernier?.record ? '<span>Record battu</span>' : ''}</div></div><p>${conseil}</p>
    ${dernier?.gagnes.length ? `<div class="gain">${dernier.gagnes.map(x => `<div>${ic('etoile')}<span><b>Exploit : ${x.nom}</b><small>${x.texte}</small></span></div>`).join('')}</div>` : ''}
    <div><h2>Vos 48 heures</h2>${courbes()}</div>
    <table>${ligne('Lumière', P.lumiere, e.heures ? `${f(e.heures)} h dans le noir` : 'jamais dans le noir')}${ligne('Hydrogène en réserve', P.hydrogene, e.heures ? 'compté sans coupure' : `${f(e.h2, 0)} % du réservoir`)}${ligne('Batterie en réserve', P.batterie, e.heures ? 'comptée sans coupure' : `${f(100 * e.bat / capacite(S.sc), 0)} % de la charge`)}</table>
    <div><h2>Batterie ou hydrogène ?</h2><p>La batterie rend environ 85 % de l’énergie qu’on lui confie, l’hydrogène environ un tiers. On remplit donc la batterie d’abord. Mais le réservoir d’hydrogène contient bien plus : il sert quand la batterie est pleine, et la relaie les longues nuits.</p></div>
    <button class="go" data-a="${b.etoiles >= 2 && suivante ? 'suivante' : 'jeu'}" data-k="${suivante || ''}">${b.etoiles >= 2 && suivante ? `Essayer ${suivante === 'hiver' ? 'l’hiver' : 'le grand froid'}` : 'Rejouer'}</button><div class="liens">${b.etoiles >= 2 && suivante ? '<button class="lien" data-a="jeu">Rejouer</button>' : ''}<button class="lien" data-a="titre">Autre saison</button><button class="lien" data-a="historique">Mes parties</button></div>
    <p class="note">1 étoile : 3 h dans le noir au plus. 2 étoiles : jamais dans le noir. 3 étoiles : en plus, au moins ${TOUS[S.sc].h2} % d’hydrogène à la fin. Le kilowatt (kW) mesure une puissance ; le kilowattheure (kWh), une énergie : 1 kW pendant 1 h. Météo, consommations et tailles sont inventées pour le jeu. Rendements choisis : batterie 92 % à la charge et à la décharge, électrolyseur 65 %, pile 50 %. Batterie de ${capacite(S.sc)} kWh, réservoir de 100 kWh. Quand la batterie est vide, le refuge ne se rallume qu’à 10 % de charge.</p></section>`;
  }
  const puissancesMoyennes = sc => Array.from({ length: 48 }, (_, t) => puissances(sc, t).conso).reduce((a, b) => a + b) / 48;
  function historique() {
    const p = memoire.parties, dates = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    return `<section class="panneau fin"><h1>Mes parties</h1><div class="saisons fixe">${Object.entries(SCENARIOS).map(([k, m]) => { const r = record(k); return `<div><b>${m.court}</b>${r ? `${etoiles(r.et, 17)}<small>record : ${r.score}</small>` : '<small>pas encore jouée</small>'}</div>`; }).join('')}</div>
    <div><h2>Dernières parties</h2>${p.length ? `<ul class="hist">${p.slice(-12).reverse().map(q => `<li><span class="hs">${q.score}</span><span class="hn">${SCENARIOS[q.sc].court}, ${dates(q.d)}<small>${q.noir ? `${f(q.noir)} h dans le noir` : 'jamais dans le noir'}</small></span>${etoiles(q.et, 16)}</li>`).join('')}</ul>` : '<p>Aucune partie terminée pour le moment.</p>'}</div>
    <div><h2>Exploits (${memoire.exploits.length} sur ${EXPLOITS.length})</h2><div class="gain tous">${EXPLOITS.map(x => `<div class="${memoire.exploits.includes(x.id) ? '' : 'non'}">${ic('etoile')}<span><b>${x.nom}</b><small>${x.texte}</small></span></div>`).join('')}</div></div>
    <button class="go" data-a="titre">Jouer</button><p class="note">Vos parties restent sur cet appareil.</p></section>`;
  }
  function hud() {
    const btn = `<div class="ronds"><button data-a="retour" aria-label="${S.vue === 'titre' ? 'Revenir au site' : 'Revenir en arrière'}">${ic('retour')}</button>${S.vue === 'jeu' ? `<button data-a="aide" aria-label="Revoir les explications">${ic('aide')}</button>` : ''}${pleinPossible() ? `<button data-a="plein" aria-label="${enPlein() ? 'Quitter le plein écran' : 'Jouer en plein écran'}">${ic(enPlein() ? 'reduit' : 'plein')}</button>` : ''}</div>`;
    if (S.vue !== 'jeu') return `<div class="quand">${btn}</div>`;
    const q = quand(e.t); return `<div class="quand">${btn}<span>${q.nuit(S.sc) ? 'Nuit' : 'Jour'} ${q.jour}</span><b>${q.h} h ${String(q.m).padStart(2, '0')}</b></div>`;
  }

  // ── Mise à jour de l'écran de jeu, sans le reconstruire ──
  const ecrire = (q, x) => { const n = typeof q === 'string' ? $(q) : q; if (n && n.innerHTML !== x) n.innerHTML = x; };
  function phrase(r) {
    const F = e.flux, h = t => `${quand(t).h} h`;
    if (e.noir) return ['ko', e.h2 > 1 ? (e.mode === 'utiliser' ? 'Refuge éteint. La pile recharge la batterie…' : 'Batterie vide, refuge éteint. Utilisez l’hydrogène !') : 'Tout est vide. Il faut attendre le soleil ou le vent.'];
    const v = prevoir(S.sc, { ...e, mode: e.mode }), proche = v && v.t - e.t < 4;
    if (mot && mot.fin > e.t && !(v?.quoi === 'vide' && proche)) return ['', mot.texte];
    if (F.perte > .3) return ['alerte', e.mode === 'stocker' ? 'Il y a tant d’énergie qu’une partie est encore perdue.' : 'Batterie pleine, énergie perdue : stockez-la !'];
    if (v?.quoi === 'vide') return [proche ? 'ko' : '', `Si vous ne changez rien, batterie vide vers ${h(v.t)}.`];
    if (F.net > .05) return ['', v ? `La batterie se remplit : pleine vers ${h(v.t)}.` : 'La batterie se remplit.'];
    return ['', r > .5 ? 'La batterie se vide doucement.' : 'La batterie se vide, mais elle tiendra.'];
  }
  let phrasePrec = 0;
  function maj(ms) {
    const cap = capacite(S.sc), r = e.bat / cap, F = e.flux, bat = $('.batterie'); if (!bat) return;
    bat.querySelector('u').style.width = `${100 * r}%`; bat.classList.toggle('bas', r < .25); ecrire(bat.querySelector('.pc'), `${Math.round(100 * r)} %`);
    const net = e.noir || (F.net < 0 && r <= 0) || (F.net > 0 && r >= .999) ? 0 : F.net, sens = Math.abs(net) < .05 ? '' : net > 0 ? 'haut' : 'bas'; bat.dataset.sens = sens; ecrire(bat.querySelector('.net'), sens ? `${sens === 'haut' ? 'se remplit' : 'se vide'}${ic(sens)}` : '');
    const hy = $('.hydrogene'); hy.querySelector('u').style.width = `${e.h2}%`; ecrire(hy.querySelector('.pc'), `${Math.round(e.h2)} %`); const s2 = e.mode === 'stocker' ? 'haut' : e.mode === 'utiliser' ? 'bas' : ''; hy.dataset.sens = s2; ecrire(hy.querySelector('.net'), s2 ? `${s2 === 'haut' ? 'se remplit' : 'se vide'}${ic(s2)}` : '');
    for (const b of racine.querySelectorAll('.action')) { const on = b.dataset.k === e.mode; if (b.getAttribute('aria-pressed') !== String(on)) { b.setAttribute('aria-pressed', on); b.querySelector('small').textContent = on ? 'en marche, appuyez pour arrêter' : b.dataset.k === 'stocker' ? `prend ${P_ELY} kW à la batterie` : `rend ${P_PAC} kW à la batterie`; } }
    $('.passe').setAttribute('width', 10 * e.t); $('.ici').setAttribute('transform', `translate(${Math.max(1.5, Math.min(478.5, 10 * e.t))} 0)`);
    if (ms - phrasePrec > 250 || !marche) { phrasePrec = ms; const [c, x] = phrase(r), d = $('.jeu .dit'); d.className = `dit ${c}`; ecrire(d, x); }
    ecrire('.lancer', `${ic(marche ? 'pause' : 'lire')}${marche ? 'Pause' : e.t ? 'Reprendre' : 'Lancer'}`); $('.vite').setAttribute('aria-pressed', vite === 2);
  }
  // Puissances affichées dans le paysage, là où elles sont produites ou consommées
  function puces(F) {
    const c = TOUS[S.sc].c, v = S.vue !== 'jeu' ? {} : { sol: c.solaire && ['Soleil', F.sol], eol: c.eolienne && ['Vent', F.eol], hyd: c.hydro && ['Torrent', F.hyd], maison: ['Refuge', e.noir ? 0 : F.conso], h2: F.ely > .05 ? ['Électrolyseur', F.ely] : F.pac > .05 ? ['Pile', F.pac] : 0 }, R = scene.reperes();
    for (const k of ['sol', 'eol', 'hyd', 'maison', 'h2']) { let n = $(`.puces .${k}`); if (!n) { n = document.createElement('span'); n.className = k; $('.puces').append(n); } n.hidden = !v[k]; if (!v[k]) continue; ecrire(n, k === 'maison' && e.noir ? 'Refuge éteint' : `${v[k][0]} <b>${f(v[k][1])} kW</b>`); const p = R[k].map(Math.round).join('px,'); if (pPrec[k] !== p) { pPrec[k] = p; n.style.transform = `translate(${p}px) translate(-50%,-50%)`; } }
  }

  // ── Mise en page ──
  function mesurer() {
    const p = $('.panneau'), l = racine.clientWidth, H0 = racine.clientHeight; if (!p || !l) return;
    const large = l >= 820 || (l >= 600 && l > H0), droite = large ? p.offsetWidth + 24 : 0, h = large ? H0 : Math.max(210, Math.min(H0, p.offsetTop + 26)), c = `${l}/${h}/${droite}`;
    $('.annonce').style.bottom = (large ? 24 : H0 - h + 38) + 'px'; for (const q of ['.annonce', '.hud']) $(q).style.right = droite + 'px';
    if (c !== taillePrec) { taillePrec = c; scene.taille(l, h, droite); }
  }
  function bulle() {
    racine.querySelectorAll('.vise').forEach(n => n.classList.remove('vise'));
    const et = aide !== null ? DEBUT[aide] : moment ? [`[data-k=${moment.cible}]`, moment.texte] : null;
    if (!et) { ecrire('.annonce', ''); return; }
    const q = $(et[0]); q.classList.add('vise'); q.scrollIntoView({ block: 'nearest' });
    ecrire('.annonce', `<div class="bulle"><p>${et[1]}</p><div><button data-a="passer">Passer l’aide</button>${aide !== null && aide < DEBUT.length - 1 ? '<button class="suite" data-a="suite">Suivant</button>' : ''}</div></div>`);
  }
  function dessiner() { $('.vue').innerHTML = { titre, pari, jeu, fin, historique }[S.vue](); $('.panneau').scrollTop = 0; mesurer(); bulle(); if (S.vue === 'jeu') maj(0); }
  const nouvelle = () => { e = avancer(S.sc, { ...depart(S.sc) }); e = { ...depart(S.sc), flux: e.flux }; J = [[0, e.bat / capacite(S.sc), e.h2 / 100, false]]; marche = false; vite = 1; gestes = 0; mini = 1; reste = 0; mot = moment = null; aide = memoire.vu.debut ? null : 0; };

  function terminer() {
    marche = false; if (PARIS[S.sc]) { S.vue = 'fin'; return dessiner(); }
    const b = bilan(S.sc, e), avant = record(S.sc), p = { d: Date.now(), sc: S.sc, score: b.score, et: b.etoiles, noir: +e.heures.toFixed(2), perdu: +e.perdu.toFixed(1), h2: +e.h2.toFixed(1), min: +mini.toFixed(3), gestes };
    memoire.parties.push(p); const gagnes = EXPLOITS.filter(x => !memoire.exploits.includes(x.id) && x.ok(p, memoire.parties)); memoire.exploits.push(...gagnes.map(x => x.id));
    if (memoire.parties.length > 60) { const g = new Set(Object.keys(SCENARIOS).map(record)); memoire.parties = memoire.parties.filter((q, i, t) => i >= t.length - 50 || g.has(q)); }   // on garde les records
    garder(); dernier = { record: !!avant && b.score > avant.score, gagnes }; S.vue = 'fin'; dessiner();
  }
  function ecouler(dt) {
    reste += dt * VITESSE * vite;
    while (reste >= PAS && marche) {
      reste -= PAS; const av = e.mode; e = avancer(S.sc, e); mini = Math.min(mini, e.bat / capacite(S.sc));
      if (e.arret && av !== 'arret') mot = { texte: ARRETS[e.arret], fin: e.t + 1.5 };
      if (e.t - J.at(-1)[0] > .24 || e.noir !== J.at(-1)[3]) J.push([e.t, e.bat / capacite(S.sc), e.h2 / 100, e.noir]);
      if (e.t >= DUREE - PAS / 2) return terminer();
      const m = memoire.vu.fini ? null : MOMENTS.find(q => !memoire.vu[q.id] && q.si(e, e.bat / capacite(S.sc), S.sc)); if (m) { moment = m; marche = false; bulle(); }
    }
  }

  // ── Une image ──
  function image(ms) {
    if (!vivant) return; boucle = requestAnimationFrame(image); if (!scene.prete()) return;
    const dt = Math.min(.1, (ms - msPrec) / 1000 || 0); msPrec = ms; if (marche) ecouler(dt);
    let F, etat = e; const m = TOUS[S.sc], enJeu = S.vue === 'jeu' || S.vue === 'fin';
    if (!enJeu) { const t = calme ? 9 : (4 + ms / 1000 * 1.1) % 47.9; T = 6 + t; const p = puissances(S.sc, t); F = { ...p, ely: 0, pac: 0, net: p.prod - p.conso }; etat = { bat: .7 * capacite(S.sc), h2: 60, noir: false }; }
    else { const but = 6 + e.t + (marche ? reste : 0); T = Math.abs(but - T) > 3 ? but : T + (but - T) * .3; F = e.flux; }
    const net = F.net;
    scene.peindre(ms, { sc: S.sc, T: Math.min(53.99, T), c: m.c, flux: { sol: F.sol, eol: F.eol, hyd: F.hyd, pac: F.pac, ely: F.ely, rendu: Math.max(0, -net), charge: Math.max(0, net) }, bat: etat.bat, h2: etat.h2, vent: m.c.eolienne ? F.eol / (3 * m.c.eolienne) : .15, noir: etat.noir, sobre: false, animer: marche });
    if (S.vue === 'jeu') maj(ms); puces(F);
    const x = hud(); if (x !== hudPrec) $('.hud').innerHTML = hudPrec = x;
  }

  function clic(ev) {
    const b = ev.target.closest('button'); if (!b || b.disabled) return; const { a, k } = b.dataset, vers = v => { S.vue = v; marche = false; aide = moment = null; };
    if (a === 'plein') return basculerPlein(racine);
    phrasePrec = 0;
    if (a === 'mode') {
      e = { ...e, mode: e.mode === k ? 'arret' : k }; gestes++; mot = null;
      const x = avancer(S.sc, e); e = { ...e, flux: x.flux }; if (x.arret) { e.mode = 'arret'; mot = { texte: ARRETS[x.arret], fin: e.t + 1.5 }; }
      if (moment) { memoire.vu[moment.id] = 1; garder(); moment = null; marche = true; bulle(); }
      return;
    }
    if (a === 'marche') { marche = !marche; if (aide !== null) { memoire.vu.debut = 1; garder(); aide = null; } if (moment) { memoire.vu[moment.id] = 1; garder(); moment = null; } return bulle(); }
    if (a === 'vite') { vite = 3 - vite; return; }
    if (a === 'suite') { aide++; return bulle(); }
    if (a === 'passer') { memoire.vu = { debut: 1, fini: 1 }; garder(); const reprise = !!moment; aide = moment = null; marche = reprise; return bulle(); }
    if (a === 'aide') { memoire.vu = {}; marche = false; moment = null; aide = 0; return bulle(); }
    if (a === 'saison') S.sc = k;
    else if (a === 'jeu' || a === 'suivante') { if (a === 'suivante') S.sc = k; vers('jeu'); scene.raz(); nouvelle(); T = 6; }
    else if (a === 'titre' || a === 'historique') { if (PARIS[S.sc]) S.sc = 'ete'; vers(a); }
    else if (a === 'pari') { if (!PARIS[S.sc]) S.sc = 'soleil'; vers('pari'); }
    else if (a === 'retour') { if (S.vue === 'titre') return quitter(); const p = PARIS[S.sc]; if (p && S.vue !== 'pari') vers('pari'); else { if (p) S.sc = 'ete'; vers('titre'); } }
    dessiner(); $(k ? `[data-a="${a}"][data-k="${k}"]` : '.panneau .go')?.focus({ preventScroll: true });
  }
  racine.addEventListener('click', clic); const obs = new ResizeObserver(mesurer); obs.observe(racine); document.fonts?.ready.then(() => vivant && mesurer());
  dessiner(); boucle = requestAnimationFrame(image);
  return () => { vivant = false; cancelAnimationFrame(boucle); obs.disconnect(); racine.removeEventListener('click', clic); racine.innerHTML = ''; quitterPlein(); };
}
