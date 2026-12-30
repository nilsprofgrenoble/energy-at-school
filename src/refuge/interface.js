// ═══ LE REFUGE : écrans et déroulé du jeu ═══
// monter(racine, { quitter }) installe le jeu dans un élément et renvoie la fonction qui le retire.
// Parties, exploits et tutoriel vu : gardés sur l'appareil seulement (localStorage), rien n'est envoyé.
import { SCENARIOS, MATERIEL, TRANCHES, BALLON, BOUGIES, EXPLOITS, heure, journee, cout, depart, jouer, bilan } from './modele.js';
import { creerScene, clamp } from './scene.js';

const mel = (a, b, t) => a + (b - a) * t;
const f = (x, d = 1) => (Math.abs(x) < .05 ? 0 : x).toLocaleString('fr-FR', { maximumFractionDigits: d });
const ic = n => `<svg class="i" aria-hidden="true"><use href="#rf-${n}"/></svg>`;
const COUL = { solaire: 'var(--sol)', eolienne: 'var(--eol)', hydro: 'var(--hyd)', batterie: 'var(--bat)', hydrogene: 'var(--pac)' };
const VIDE = { solaire: 0, eolienne: 0, hydro: 0, batterie: 0, hydrogene: 0 }, DEMO = { solaire: 9, eolienne: 2, hydro: 1, batterie: 4, hydrogene: 1 };
const CLE = 'es-refuge-v1';
const SYMBOLES = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="rf-solaire" viewBox="0 0 24 24"><path d="M5 6h14l3 10H2zM12 6v10M3.500 11h17M12 16v4M8 20h8"/></symbol>
<symbol id="rf-eolienne" viewBox="0 0 24 24"><path d="M12 10.500V22M9 22h6M12 7V1.500M10.700 9 5.500 12.500M13.300 9l5.200 3.500"/><circle cx="12" cy="8.500" r="1.600"/></symbol>
<symbol id="rf-hydro" viewBox="0 0 24 24"><circle cx="12" cy="10" r="3"/><path d="M12 7V3M12 17v-4M9 10H5M19 10h-4M14.100 7.900l2.600-2.600M7.300 14.700l2.600-2.600M9.900 7.900 7.300 5.300M16.700 14.700l-2.600-2.600M2 21c2-2 4-2 6 0s4 2 6 0 5-2 8 0"/></symbol>
<symbol id="rf-batterie" viewBox="0 0 24 24"><rect x="2" y="7" width="17" height="11" rx="2"/><path d="M22 11v3M6 10.500v4M10 10.500v4M14 10.500v4"/></symbol>
<symbol id="rf-hydrogene" viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="6"/><path d="M8.500 9.500v5M12.500 9.500v5M8.500 12h4M15.500 13h2.200l-2.200 2.400h2.400"/></symbol>
<symbol id="rf-goutte" viewBox="0 0 24 24"><path d="M12 3s6.500 7 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10 12 3 12 3z"/></symbol>
<symbol id="rf-bougie" viewBox="0 0 24 24"><path d="M9 12h6v9H9zM12 12v-2M12 2.500c2 2.300 2.600 3.300 2.600 4.700a2.600 2.600 0 0 1-5.200 0c0-1.400.6-2.400 2.600-4.700z"/></symbol>
<symbol id="rf-etoile" viewBox="0 0 24 24"><path d="M12 2.500l2.900 6.200 6.800.8-5 4.600 1.300 6.700L12 17.500l-6 3.300 1.300-6.700-5-4.600 6.800-.8z"/></symbol>
<symbol id="rf-retour" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></symbol>
<symbol id="rf-aide" viewBox="0 0 24 24"><path d="M8.800 9a3.300 3.300 0 1 1 4.900 2.900c-1.200.7-1.700 1.300-1.700 2.600M12 18.300v.1"/></symbol>
<symbol id="rf-plein" viewBox="0 0 24 24"><path d="M4 9.500V4h5.500M14.500 4H20v5.500M20 14.500V20h-5.500M9.500 20H4v-5.500"/></symbol>
<symbol id="rf-reduit" viewBox="0 0 24 24"><path d="M9.500 4v5.500H4M20 9.500h-5.500V4M14.500 20v-5.500H20M4 14.500h5.500V20"/></symbol>
</svg>`;

// ── Plein écran : absent sur iPhone, où le navigateur ne le permet pas ──
const enPlein = () => document.fullscreenElement || document.webkitFullscreenElement;
const pleinPossible = () => document.fullscreenEnabled || document.webkitFullscreenEnabled;
const quitterPlein = () => { if (enPlein()) Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {}); };
const basculerPlein = el => { if (enPlein()) quitterPlein(); else Promise.resolve((el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' })).catch(() => {}); };

// ── Mini tutoriel : une idée par bulle, l'élément concerné est entouré ──
const TUTO = {
  choix: [
    ['.mat', 'Achetez de quoi produire et stocker l’énergie. Chaque achat apparaît dans le paysage.'],
    ['.previsions', 'Voici les 48 h à venir : quand il y aura du soleil, du vent, de l’eau, et ce que consomme le refuge. Cherchez les heures difficiles.'],
  ],
  jeu: [
    ['.barres', 'Comparez ce que vous produisez et ce que le refuge consomme. La phrase dessous annonce ce qui va se passer.'],
    ['.previsions', 'La colonne orangée, c’est maintenant. Regardez à droite ce qui arrive ensuite.'],
    ['.eau', 'L’eau chaude et la lessive demandent 2 kW de plus. Placez-les 2 fois par jour, aux heures où il reste de l’énergie.'],
    ['.sobre', 'Une soirée aux bougies réduit la consommation d’un tiers. Vous n’en avez que 2, et chacune coûte 30 points.'],
    ['.seg', 'Le dihydrogène : fabriquez-en avec un surplus, utilisez-le dans la pile quand tout manque.'],
    ['.go', 'Quand vos réglages sont prêts, faites passer 3 heures. Il y a 16 tours.'],
  ],
};

export function monter(racine, { quitter }) {
  const calme = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  racine.innerHTML = `${SYMBOLES}<canvas role="img" aria-label="Le refuge dans son paysage de montagne, avec l'installation choisie"></canvas><div class="hud"></div><div class="annonce" role="status"></div><div class="vue"></div>`;
  const $ = s => racine.querySelector(s), cv = $('canvas'), scene = creerScene(cv, calme);
  let S = { vue: 'titre', sc: 'ete', c: { ...VIDE }, actions: [], h2: 'arret', ballon: false, sobre: false };
  let anim = null, T = 6, cible = 6, mot = null, tuto = null, dernier = null, vivant = true, boucle = 0, taillePrec = '', hudPrec = '';

  const lire = () => { try { const m = JSON.parse(localStorage.getItem(CLE)); if (m && Array.isArray(m.parties)) return { parties: m.parties.filter(p => SCENARIOS[p.sc] && p.c), exploits: m.exploits || [], vu: m.vu || {} }; } catch { /* mémoire indisponible */ } return { parties: [], exploits: [], vu: {} }; };
  let memoire = lire();
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(memoire)); } catch { /* navigation privée : la partie se joue quand même */ } };
  const record = sc => memoire.parties.filter(p => p.sc === sc).sort((a, b) => b.score - a.score)[0];

  const sc = () => SCENARIOS[S.sc], reglages = () => ({ h2: S.h2, ballon: S.ballon, sobre: S.sobre });
  const etat = (n = S.actions.length) => S.actions.slice(0, n).reduce((e, a) => jouer(S.sc, S.c, e, a), depart(S.c));
  const moment = x => { const h = x % 24; return `${(h >= sc().nuit || h < 6) && x < 54 ? 'Nuit' : 'Jour'} ${x < 30 ? 1 : 2}`; };
  const etoiles = (n, t) => `<span class="et" role="img" aria-label="${n} étoile${n > 1 ? 's' : ''} sur 3">${[0, 1, 2].map(i => `<svg style="width:${t}px;height:${t}px;fill:${i < n ? '#f5a31a' : '#dccfbf'}"><use href="#rf-etoile"/></svg>`).join('')}</span>`;

  // La bande des 48 h : ce que le ciel donnera, ce que le refuge demandera
  function bande(t = -1, journal = []) {
    const m = sc(), L = 20, X0 = 52, x = i => X0 + i * L, col = (i, v, y, h, c, o = 1) => v > 0 ? `<rect x="${x(i) + 2}" y="${y - h * v}" width="${L - 4}" height="${h * v}" rx="2" fill="${c}" opacity="${o}"/>` : '';
    let s = `<svg class="film previsions" viewBox="0 0 376 112" role="img" aria-label="Prévisions sur 48 heures : soleil, vent, torrent et besoin du refuge"><g font-weight="700" font-size="11.500" fill="#44546b"><text x="0" y="16">Soleil</text><text x="0" y="38">Vent</text><text x="0" y="60">Torrent</text><text x="0" y="88">Besoin</text>`;
    if (t >= 0) s += `<rect x="${x(t)}" y="0" width="${L}" height="96" rx="4" fill="#ffdcb8"/>`;
    if (m.arret) s += `<rect x="${x(m.arret[0])}" y="22" width="${(m.arret[1] - m.arret[0] + 1) * L}" height="20" rx="4" fill="#dfe4ec"/>`;
    for (let i = 0; i < 16; i++) { const o = i < t ? .38 : 1, ko = journal[i] && journal[i].coupure > 0; s += col(i, m.soleil[i] / .8, 20, 19, '#f2a51c', o) + col(i, m.vent[i] / .8, 42, 18, '#2aa58a', o) + col(i, m.torrent[i], 64, 15, '#2b78d4', o) + col(i, m.besoin[i] / 5.5, 95, 27, ko ? '#cf2a2a' : '#0c1a2e', ko ? 1 : o); }
    if (m.arret) s += `<text x="${x(m.arret[0]) + (m.arret[1] - m.arret[0] + 1) * L / 2}" y="36" text-anchor="middle" font-size="10">${m.arret[2]}</text>`;
    s += `<path d="M${X0} 20.500H372M${X0} 42.500H372M${X0} 64.500H372M${X0} 95.500H372" stroke="#d9cbbb"/>`;
    for (const [i, h] of [[0, '6 h'], [4, '18 h'], [8, '6 h'], [12, '18 h']]) s += `<text x="${x(i) + 1}" y="109">${h}</text>`;
    return s + '</g></svg>';
  }
  const sources = l => [['Solaire', l.sol, 'var(--sol)'], ['Éolien', l.eol, 'var(--eol)'], ['Torrent', l.hyd, 'var(--hyd)'], ['Pile', l.pac, 'var(--pac)']];

  // ── Écrans ──
  function titre() {
    return `<div class="titre"><h1>Le<br>refuge</h1></div><section class="panneau"><p>Un refuge isolé en montagne, sans ligne électrique. Choisissez ses sources d'énergie, puis gardez-le éclairé pendant 48&nbsp;heures.</p>
    <div class="saisons" role="group" aria-label="Choisir la saison">${Object.entries(SCENARIOS).map(([k, m]) => { const r = record(k); return `<button data-a="saison" data-k="${k}" aria-pressed="${S.sc === k}"><b>${m.court}</b><small>${m.niveau}</small>${r ? `<span>${etoiles(r.et, 15)}<small>${r.score} pts</small></span>` : '<small>à découvrir</small>'}</button>`; }).join('')}</div>
    <p class="dit">${sc().resume}</p><button class="go" data-a="choix">Préparer le refuge</button>${memoire.parties.length ? '<button class="lien" data-a="historique">Mes parties et mes exploits</button>' : ''}
    <p class="note">Jeu librement inspiré de <a href="https://www.cea.fr/multimedia/Pages/richmedias/prisonnier-quantique/jeu-mix-energetique.aspx" target="_blank" rel="noopener noreferrer">«&nbsp;Fabriquer son mix énergétique&nbsp;»</a>, un mini-jeu du <i>Prisonnier quantique</i> (CEA, avec Réseau Canopé).</p>
    <details class="note"><summary>Qui a créé le jeu du CEA ?</summary>Conception, scénario et développement : Julien Arlot. Scénario et conception des puzzles : Céline Lipari. Conception et scénario : François Renou. Conseil scientifique pour le mix énergétique : Sébastien Rosini. Illustrations : Corinne Beurtey (mini-jeux) et Jérôme Lignier (aventure). Le refuge est une création distincte, sans leur participation.</details></section>`;
  }
  function choix() {
    const reste = sc().budget - cout(S.c);
    return `<section class="panneau"><div class="budget"><b class="g">Reste ${f(reste)} k€</b><div><u style="width:${100 * reste / sc().budget}%"></u></div></div>
    <div class="mat">${Object.entries(MATERIEL).map(([k, m]) => `<div><span class="pastille" style="--c:${COUL[k]}">${ic(k)}</span><span class="n">${m.nom}<small>${m.aide}, ${m.prix} k€</small></span>
    <span class="pas"><button data-a="moins" data-k="${k}" aria-label="Retirer : ${m.nom}" ${S.c[k] ? '' : 'disabled'}>−</button><b>${S.c[k]}</b><button data-a="plus" data-k="${k}" aria-label="Ajouter : ${m.nom}" ${S.c[k] < m.max && reste >= m.prix ? '' : 'disabled'}>+</button></span></div>`).join('')}</div>
    ${bande()}<button class="go" data-a="go" ${cout(S.c) ? '' : 'disabled'}>Allumer le refuge</button></section>`;
  }
  function dire(e, l) {
    if (l.coupure > 0) return ['ko', `Coupure en vue : il manquera ${f(l.manque)} kWh.`];
    const gain = l.bat - e.bat;
    if (l.perdu > .5) return ['', `Surplus : ${f(l.perdu)} kWh seront perdus, faute de place.`];
    if (gain > .05) return ['', `Surplus : la batterie gagne ${f(gain)} kWh.`];
    if (l.rendu > .05) return ['', `La batterie fournira ${f(l.rendu)} kWh (réserve : ${f(e.bat)} kWh).`];
    return ['', l.ely > 0 ? 'Tout le surplus devient du dihydrogène.' : 'Production et consommation s’équilibrent.'];
  }
  function pilotage() {
    const n = anim ? S.actions.length - 1 : S.actions.length, e = etat(n), a = anim ? S.actions[n] : reglages(), l = jouer(S.sc, S.c, e, a).journal.at(-1), prod = l.sol + l.eol + l.hyd + l.pac, cons = l.conso + l.ely, ech = Math.max(8, prod, cons);
    const faits = Math.min(2, e.ballons[journee(n)]), [cl, txt] = dire(e, l), off = anim ? 'disabled' : '', restent = BOUGIES - e.bougies;
    return `<section class="panneau"><div class="barres"><span>Production</span><div class="pile">${sources(l).map(([, v, c]) => `<i style="width:${100 * v / ech}%;background:${c}"></i>`).join('')}</div><b>${f(prod)} kW</b>
    <span>Consommation</span><div class="pile"><i style="width:${100 * l.base / ech}%;background:var(--e)"></i><i style="width:${a.ballon ? 100 * BALLON / ech : 0}%;background:#6b7a92"></i><i style="width:${100 * l.ely / ech}%;background:var(--pac)"></i></div><b>${f(cons)} kW</b></div>
    <p class="dit ${cl}">${txt}</p>${bande(n, e.journal)}
    <div class="duo"><button class="opt eau" data-a="ballon" aria-pressed="${a.ballon}" ${off}><span>Eau chaude<small>+2 kW, 2 fois par jour</small></span><span class="jetons" role="img" aria-label="${faits} fois sur 2 pour cette journée">${[0, 1].map(i => `<svg class="${i < faits ? 'on' : ''}"><use href="#rf-goutte"/></svg>`).join('')}</span></button>
    <button class="opt sobre" data-a="sobre" aria-pressed="${a.sobre}" ${restent ? off : 'disabled'}><span>Aux bougies<small>besoin réduit d'un tiers</small></span><span class="jetons feu" role="img" aria-label="Encore ${restent} sur ${BOUGIES}">${[0, 1].map(i => `<svg class="${i < restent ? 'on' : ''}"><use href="#rf-bougie"/></svg>`).join('')}</span></button></div>
    ${S.c.hydrogene ? `<div class="seg" role="group" aria-label="Hydrogène">${[['electrolyse', 'Fabriquer', 'surplus vers H₂'], ['arret', 'Attendre', 'garder le stock'], ['pile', 'Utiliser', 'la pile, +3 kW']].map(([k, x, y]) => `<button data-a="h2" data-k="${k}" aria-pressed="${a.h2 === k}" ${off}>${x}<small>${y}</small></button>`).join('')}</div>` : ''}
    <button class="go" data-a="jouer" ${off}>${anim ? 'Le temps passe…' : 'Faire passer 3 heures'}</button></section>`;
  }
  // Le film des 48 h : ce qui a alimenté le refuge, tranche par tranche
  function film(j) {
    const max = Math.max(8, ...j.map(l => Math.max(l.conso, l.sol + l.eol + l.hyd + l.pac + l.rendu / 3))), k = 96 / max; let s = `<svg class="film" viewBox="0 0 376 124" role="img" aria-label="Puissance fournie par chaque source et consommation, par tranche de 3 heures ; les manques sont en rouge"><g font-size="11" font-weight="700" fill="#44546b">`;
    for (const v of max > 12 ? [0, 5, 10, 15] : [0, 4, 8]) if (v <= max) s += `<path d="M24 ${104 - v * k}H372" stroke="#e6dacb"/><text x="19" y="${108 - v * k}" text-anchor="end">${v}</text>`;
    j.forEach((l, i) => { let y = 104; const x = 26 + i * 21.6; for (const [v, c] of [...sources(l).map(q => [q[1], q[2]]), [l.rendu / 3, 'var(--bat)'], [l.manque / 3, 'var(--ko)']]) if (v > .03) { y -= v * k; s += `<rect x="${x}" y="${y}" width="18.500" height="${v * k}" style="fill:${c}"/>`; } });
    s += `<path d="${j.map((l, i) => `${i ? 'V' : 'M24.500 '}${104 - l.conso * k}h21.600`).join('')}" fill="none" stroke="#0c1a2e" stroke-width="2.200" stroke-linejoin="round"/>`;
    for (const [i, h] of [[0, '6 h'], [4, '18 h'], [8, '6 h'], [12, '18 h']]) s += `<text x="${26 + i * 21.6}" y="120">${h}</text>`;
    return s + '</g></svg>';
  }
  function fin() {
    const e = etat(), b = bilan(S.sc, S.c, e), P = b.points, pire = e.journal.filter(l => l.coupure > 0).sort((a, z) => z.manque - a.manque)[0], x = pire && 6 + 3 * pire.t;
    const tit = !b.coupures ? (b.etoiles === 3 ? 'Mission accomplie, et à petit prix' : b.etoiles === 2 ? 'Lumière et eau chaude, mission accomplie' : 'Le refuge est resté allumé') : b.etoiles ? 'Presque : une courte coupure' : 'Le refuge est resté trop longtemps dans le noir';
    const conseil = pire ? `Le pire moment : ${moment(x).toLowerCase()}, de ${x % 24} h à ${(x + 3) % 24} h, il a manqué ${f(pire.manque)} kWh. Il fallait garder plus de réserve pour cette heure-là.` : b.eau < 4 ? 'Il manque de l’eau chaude : placez-la aux heures où il y a du surplus.' : b.etoiles < 3 ? `Pour la troisième étoile, réussissez avec une installation à ${sc().seuil} k€ au plus.` : 'Essayez maintenant avec une installation toute différente, ou une autre saison.';
    const ligne = (n, v, d) => v || d ? `<tr><td>${n}<small>${d}</small></td><td>${v > 0 ? '+' : ''}${v}</td></tr>` : '';
    return `<section class="panneau fin"><div class="score"><div>${etoiles(b.etoiles, 38)}<h1>${tit}</h1></div><div class="pts"><b>${b.score}</b>points${dernier?.record ? '<span>Record battu</span>' : ''}</div></div><p>${conseil}</p>
    ${dernier?.gagnes.length ? `<div class="gain">${dernier.gagnes.map(q => `<div>${ic('etoile')}<span><b>Exploit : ${q.nom}</b><small>${q.texte}</small></span></div>`).join('')}</div>` : ''}
    <div><h2>Ce qui a alimenté le refuge (kW)</h2>${film(e.journal)}<div class="leg">${[...sources({}).map(q => [q[0], q[2]]), ['Batterie', 'var(--bat)'], ['Manque', 'var(--ko)'], ['Consommation', 'var(--e)']].map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div></div>
    <table>${ligne('Lumière', P.lumiere, b.coupures ? `${f(b.coupures)} h sans courant` : 'aucune coupure')}${ligne('Eau chaude', P.eau, `${b.eau} fois sur 4`)}${ligne('Économies', P.economies, b.coupures ? 'comptées sans coupure' : `${b.prix} k€ dépensés sur ${sc().budget}`)}${ligne('Réserve finale', P.reserve, b.coupures ? 'comptée sans coupure' : `batterie ${f(e.bat, 0)} kWh, dihydrogène ${f(e.h2, 0)} kWh`)}${b.bougies ? ligne('Bougies', P.bougies, `${b.bougies} fois`) : ''}</table>
    ${b.perdu >= 1 ? `<p>${f(b.perdu, 0)} kWh ont été produits puis perdus, faute de place pour les stocker.</p>` : ''}
    ${S.c.hydrogene ? `<p>Pour 10 kWh d'électricité stockés en dihydrogène, il en revient environ 3 (65 % à l'électrolyseur, puis 50 % à la pile). Avec la batterie, il en revient environ 8,5. Mais le réservoir contient beaucoup plus d'énergie.</p>` : ''}
    <button class="go" data-a="choix">Changer d'installation</button><div class="liens"><button class="lien" data-a="go">Rejouer à l'identique</button><button class="lien" data-a="titre">Autre saison</button><button class="lien" data-a="historique">Mes parties</button></div>
    <p class="note">1 étoile : 3 h de coupure au plus. 2 étoiles : aucune coupure et eau chaude assurée. 3 étoiles : en plus, ${sc().seuil} k€ au plus. Prix, météo et consommations sont inventés pour le jeu ; rendements choisis : batterie 92 % à la charge et à la décharge, électrolyseur 65 %, pile 50 %. Au départ, la batterie est à moitié pleine et le réservoir contient 30 kWh.</p></section>`;
  }
  function historique() {
    const p = memoire.parties, dates = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    return `<section class="panneau fin"><h1>Mes parties</h1><div class="saisons fixe">${Object.entries(SCENARIOS).map(([k, m]) => { const r = record(k); return `<div><b>${m.court}</b>${r ? `${etoiles(r.et, 17)}<small>record : ${r.score}</small>` : '<small>pas encore jouée</small>'}</div>`; }).join('')}</div>
    <div><h2>Dernières parties</h2>${p.length ? `<ul class="hist">${p.slice(-12).reverse().map(q => `<li><span class="hs">${q.score}</span><span class="hn">${SCENARIOS[q.sc].court}, ${dates(q.d)}<small>${Object.keys(MATERIEL).filter(k => q.c[k]).map(k => `<span class="lot"><span style="color:${COUL[k]}">${ic(k)}</span>${q.c[k]}</span>`).join(' ')}</small></span>${etoiles(q.et, 16)}<button class="lien" data-a="reprendre" data-k="${p.indexOf(q)}" aria-label="Reprendre l'installation à ${q.score} points">Reprendre</button></li>`).join('')}</ul>` : '<p>Aucune partie terminée pour le moment.</p>'}</div>
    <div><h2>Exploits (${memoire.exploits.length} sur ${EXPLOITS.length})</h2><div class="gain tous">${EXPLOITS.map(x => `<div class="${memoire.exploits.includes(x.id) ? '' : 'non'}">${ic('etoile')}<span><b>${x.nom}</b><small>${x.texte}</small></span></div>`).join('')}</div></div>
    <button class="go" data-a="titre">Jouer</button><p class="note">Vos parties restent sur cet appareil.</p></section>`;
  }

  function hud(b, h2) {
    const btn = `<div class="ronds"><button data-a="retour" aria-label="${S.vue === 'titre' ? 'Revenir au site' : 'Revenir en arrière'}">${ic('retour')}</button>${TUTO[S.vue] ? `<button data-a="aide" aria-label="Revoir les explications">${ic('aide')}</button>` : ''}${pleinPossible() ? `<button data-a="plein" aria-label="${enPlein() ? 'Quitter le plein écran' : 'Jouer en plein écran'}">${ic(enPlein() ? 'reduit' : 'plein')}</button>` : ''}</div>`;
    if (S.vue === 'choix') return `<div class="quand">${btn}<b>${sc().court}</b><span>${sc().niveau}</span></div>`;
    if (S.vue !== 'jeu') return `<div class="quand">${btn}</div>`;
    const h = (T + .001) % 24, mn = Math.floor((h % 1) * 6) * 10, re = (k, v, m, c) => `<div class="re" style="--c:${c}">${ic(k)}<i><u style="width:${100 * v / m}%"></u></i><em>${f(v, 0)} / ${m} kWh</em></div>`;
    return `<div class="quand">${btn}<span>${moment(T + .001)}</span><b>${Math.floor(h)} h ${String(mn).padStart(2, '0')}</b></div><div class="res">${S.c.batterie ? re('batterie', b, 5 * S.c.batterie, '#ff8a3d') : ''}${S.c.hydrogene ? re('hydrogene', h2, 100, '#a78bfa') : ''}</div>`;
  }

  // ── Mise en page ──
  function mesurer() {
    const p = $('.panneau'), l = racine.clientWidth, H0 = racine.clientHeight; if (!p || !l) return;
    const large = l >= 820 || (l >= 600 && l > H0), droite = large ? p.offsetWidth + 24 : 0, h = large ? H0 : Math.max(210, Math.min(H0, p.offsetTop + 26)), c = `${l}/${h}/${droite}`;
    $('.annonce').style.bottom = (large ? 24 : H0 - h + 38) + 'px'; for (const q of ['.annonce', '.hud']) $(q).style.right = droite + 'px';
    if (c !== taillePrec) { taillePrec = c; scene.taille(l, h, droite); }
  }
  const etapesTuto = () => TUTO[S.vue]?.filter(([q]) => $(q)) || [];
  function dessiner(garderDefil = true) {
    const p = $('.panneau'), haut = garderDefil && p ? p.scrollTop : 0;
    $('.vue').innerHTML = { titre, choix, jeu: pilotage, fin, historique }[S.vue](); $('.panneau').scrollTop = haut;
    const et = tuto === null ? null : etapesTuto()[tuto];
    if (et) { const q = $(et[0]); q.classList.add('vise'); q.scrollIntoView({ block: 'nearest' }); $('.annonce').innerHTML = `<div class="bulle"><p>${et[1]}</p><div><button data-a="passer">Passer</button><button class="suite" data-a="suite">${tuto + 1 < etapesTuto().length ? 'Suivant' : 'C’est parti'}</button></div></div>`; }
    else $('.annonce').innerHTML = mot ? `<div class="${mot[0]}">${mot[1]}</div>` : '';
    mesurer();
  }
  const lancerTuto = () => { if (TUTO[S.vue] && !memoire.vu[S.vue]) { tuto = 0; } else tuto = null; };
  const finirTuto = () => { memoire.vu[S.vue] = 1; garder(); tuto = null; };

  function terminer() {
    const b = bilan(S.sc, S.c, etat()), avant = record(S.sc), p = { d: Date.now(), sc: S.sc, c: { ...S.c }, score: b.score, et: b.etoiles };
    memoire.parties.push(p); const gagnes = EXPLOITS.filter(x => !memoire.exploits.includes(x.id) && x.ok(p, b, memoire.parties));
    memoire.exploits.push(...gagnes.map(x => x.id));
    if (memoire.parties.length > 60) { const g = new Set(Object.keys(SCENARIOS).map(record)); memoire.parties = memoire.parties.filter((q, i, t) => i >= t.length - 50 || g.has(q)); }   // on garde les records
    garder(); dernier = { record: !!avant && b.score > avant.score, gagnes }; S.vue = 'fin'; mot = null;
  }

  // ── Une image ──
  const flux = (l, av) => ({ sol: l.sol, eol: l.eol, hyd: l.hyd, pac: l.pac, ely: l.ely, rendu: l.rendu / 3, charge: Math.max(0, l.bat - av) / 3 }), RIEN = { sol: 0, eol: 0, hyd: 0, pac: 0, ely: 0, rendu: 0, charge: 0 };
  function image(ms) {
    if (!vivant) return; boucle = requestAnimationFrame(image); if (!scene.prete()) return;
    const m = sc(); let b = 0, h2 = 0, fl = RIEN, vent = 0, noir = false, sobre = false, c = S.c;
    if (S.vue === 'titre' || S.vue === 'historique') { T = calme ? 17 : 6 + (4 + ms / 1000 * 1.1) % 47.9; c = DEMO; const i = Math.min(15, Math.floor((T - 6) / 3)); vent = m.vent[i]; b = 14; h2 = 60; fl = { ...RIEN, sol: 9 * m.soleil[i], eol: 6 * vent, hyd: 1.5 * m.torrent[i] }; }
    else if (S.vue === 'choix') { cible = 10; vent = .3; b = 2.5 * c.batterie; h2 = c.hydrogene ? 30 : 0; fl = { ...RIEN, sol: c.solaire * m.soleil[1], eol: c.eolienne, hyd: 1.5 * c.hydro * m.torrent[1] }; }
    else {
      const n = S.actions.length, e = etat(), l = e.journal.at(-1);
      if (anim) {
        anim.t0 ??= ms; const k = clamp((ms - anim.t0) / anim.d, 0, 1), av = etat(n - 1); T = cible = 6 + 3 * (n - 1 + k); b = mel(av.bat, l.bat, k); h2 = mel(av.h2, l.h2, k); fl = flux(l, av.bat); vent = m.vent[l.t]; sobre = l.sobre; noir = l.coupure > 0 && k > 1 - l.coupure / 3;
        if (k >= 1) { anim = null; S.ballon = S.sobre = false; mot = l.coupure > 0 ? ['ko', `Coupure de ${f(Math.max(.1, l.coupure))} h : il a manqué ${f(l.manque)} kWh`] : l.perdu > 1 ? ['', `${f(l.perdu)} kWh perdus : plus de place pour les stocker`] : null; if (n >= TRANCHES) terminer(); dessiner(S.vue === 'jeu'); }
      } else { b = e.bat; h2 = e.h2; cible = 6 + 3 * n; noir = l?.coupure > 0; if (n < TRANCHES) { const v = jouer(S.sc, S.c, e, reglages()).journal.at(-1); fl = flux(v, e.bat); vent = m.vent[n]; sobre = S.sobre; } }
    }
    if (S.vue !== 'titre' && S.vue !== 'historique' && !anim) T += (cible - T) * .07;
    scene.peindre(ms, { sc: S.sc, T, c, flux: fl, bat: b, h2, vent, noir, sobre, animer: !!anim });
    const x = hud(b, h2); if (x !== hudPrec) $('.hud').innerHTML = hudPrec = x;
  }

  function clic(ev) {
    const b = ev.target.closest('button'); if (!b || b.disabled) return; const { a, k } = b.dataset;
    if (a === 'plein') return basculerPlein(racine);
    if (anim && a !== 'retour') return; let nouveau = false;
    const aller = v => { S.vue = v; mot = null; nouveau = true; lancerTuto(); };
    if (tuto !== null && !['suite', 'passer', 'retour', 'aide'].includes(a)) finirTuto();
    if (a === 'plus') S.c[k]++; else if (a === 'moins') S.c[k]--;
    else if (a === 'saison') { S.sc = k; S.c = { ...VIDE }; }
    else if (a === 'choix') { S.actions = []; while (cout(S.c) > sc().budget) S.c = { ...VIDE }; scene.raz(); T = 10; aller('choix'); }
    else if (a === 'go') { S.actions = []; S.h2 = 'arret'; S.ballon = S.sobre = false; T = Math.min(T, 24); aller('jeu'); }
    else if (a === 'titre' || a === 'historique') aller(a);
    else if (a === 'reprendre') { const p = memoire.parties[k]; S.sc = p.sc; S.c = { ...VIDE, ...p.c }; S.actions = []; scene.raz(); T = 10; aller('choix'); }
    else if (a === 'retour') { anim = null; if (S.vue === 'titre') return quitter(); aller(S.vue === 'jeu' || S.vue === 'fin' ? 'choix' : 'titre'); S.actions = []; }
    else if (a === 'aide') tuto = 0; else if (a === 'suite') { if (++tuto >= etapesTuto().length) finirTuto(); } else if (a === 'passer') finirTuto();
    else if (a === 'ballon') S.ballon = !S.ballon; else if (a === 'sobre') S.sobre = !S.sobre; else if (a === 'h2') S.h2 = k;
    else if (a === 'jouer') { mot = null; S.actions.push(reglages()); anim = { t0: null, d: calme ? 250 : 2400 }; }
    dessiner(!nouveau); const q = a === 'jouer' ? null : k !== undefined ? $(`[data-a="${a}"][data-k="${k}"]`) : $(`.vue [data-a="${a}"], .annonce [data-a="${a}"]`); q?.focus({ preventScroll: true });
  }
  racine.addEventListener('click', clic); const obs = new ResizeObserver(mesurer); obs.observe(racine); document.fonts?.ready.then(() => vivant && mesurer());
  dessiner(); boucle = requestAnimationFrame(image);
  return () => { vivant = false; cancelAnimationFrame(boucle); obs.disconnect(); racine.removeEventListener('click', clic); racine.innerHTML = ''; quitterPlein(); };
}
