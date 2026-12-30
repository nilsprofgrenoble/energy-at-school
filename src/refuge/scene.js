// ═══ LE PAYSAGE ═══ dessiné à chaque image sur un canevas. Unités : 600 de haut, largeur selon l'écran.
import { SCENARIOS } from './modele.js';
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mel = (a, b, t) => a + (b - a) * t;
const doux = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => mel(v, b[i], t));
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
function hasard(n) { let s = n; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

// Couleurs du ciel selon l'heure : haut, milieu, horizon
const CIELS = [[0, '#0a1230', '#16244f', '#33457a'], [5, '#121c46', '#383f78', '#7d6592'], [6.6, '#33508f', '#c98797', '#ffc79a'], [8.6, '#4a8fd6', '#a8cfee', '#ffeccf'],
  [12, '#3787da', '#86c1f0', '#dff1fb'], [15, '#4589d2', '#a4cbea', '#fbe6c6'], [16.8, '#4c559f', '#e88a70', '#ffc67c'], [18.2, '#232b62', '#7a4d87', '#e18a78'], [20, '#0f1a42', '#24336a', '#49568a'], [24, '#0a1230', '#16244f', '#33457a']]
  .map(l => [l[0], ...l.slice(1).map(hex)]);
// En été le jour est plus long : l'heure est ramenée à une heure d'hiver équivalente pour la lumière
const ETE = [[0, 0], [4.5, 5.6], [6, 7.6], [8, 9], [13.5, 12], [19, 15.4], [21, 16.9], [22.2, 18.2], [23.3, 20], [24, 24]];
const heureLumiere = (h, ete) => { if (!ete) return h; let i = 0; while (ETE[i + 1][0] < h) i++; return mel(ETE[i][1], ETE[i + 1][1], (h - ETE[i][0]) / (ETE[i + 1][0] - ETE[i][0])); };
const suivi = (tab, T) => { const x = clamp((T - 6) / 3 - .5, 0, 15), i = Math.floor(x); return mel(tab[i], tab[Math.min(15, i + 1)], x - i); };

export function creerScene(cv, calme) {
const g = cv.getContext('2d');
const houppe = document.createElement('canvas'); houppe.width = houppe.height = 128;
let W = 0, large = false, H = 600, U = 1, DPR = 1, cx = 0, sp = 0, D = null;      // D : décor calculé une fois par taille
function taille(l, h, droite = 0) {
  DPR = Math.min(2, devicePixelRatio || 1); cv.width = l * DPR; cv.height = h * DPR; cv.style.width = l + 'px'; cv.style.height = h + 'px';
  U = h / 600; W = l / U; cx = (W - droite / U) / 2; large = droite > 0; sp = clamp(cx, 200, 470); decor();
}
const sol = x => 432 + 9 * Math.sin((x - cx) / 95) + 7 * Math.sin((x - cx) / 41 + 1);          // bord de la prairie
const colline = x => 372 + 26 * Math.sin((x - cx) / 150 + 2.4) + 9 * Math.sin((x - cx) / 47);   // colline boisée

function pic(r, x, y, l, base) {            // un sommet : arête brisée, versant clair, versant à l'ombre, rochers
  const n = 9, bord = s => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x + s * l * Math.pow(t, .92) + (i && i < n ? (r() - .5) * l * .09 : 0), mel(y, base, t) + (i && i < n ? (r() - .5) * (base - y) * .07 : 0)]; });
  const a = [[x, y]]; for (let i = 1; i <= n; i++) a.push([x + (i % 2 ? 1 : -1) * l * (.03 + .07 * r()) + l * .12 * (i / n), mel(y, base, i / n)]);
  const rocs = Array.from({ length: 22 }, () => { const s = r() < .5 ? -1 : 1, t = .12 + r() * .6, u = r(); const px = x + s * l * t * (.12 + u * .72), py = mel(y, base, t); const h = (base - y) * (.05 + .12 * r()), w = l * (.012 + .026 * r());
    return [[px, py], [px + w, py + h * .45], [px + w * .5 + s * w, py + h], [px - w * .3 + s * w * .6, py + h * .6]]; });
  return { g: bord(-1), d: bord(1), a, rocs, x, y, base };
}
function decor() {
  const r = hasard(77);
  D = { etoiles: Array.from({ length: 130 }, () => [r() * W, r() * 300, .5 + r() * 1.1, r() * 6]), loin: [], pics: [], sapins: [], devant: [], nuages: [], neige: [], fleurs: Array.from({ length: 150 }, () => [r() * W, 470 + r() * 125, 1 + r() * 1.3, (r() * 4) | 0]), oiseaux: Array.from({ length: 7 }, () => [r() * 70, r() * 34, r() * 6]) };
  for (let x = -20; x < W + 90; x += 74 + r() * 46) D.loin.push(pic(r, x, 232 + r() * 60, 92 + r() * 40, 400));
  const P = [[-.78, 172, 160], [.98, 150, 175], [.44, 205, 120], [-.22, 96, 205]];
  for (const [k, y, l] of P) D.pics.push(pic(r, cx + k * sp, y, l, 420));
  if (W > 900) for (const [k, y, l] of [[-1.5, 160, 190], [1.6, 185, 170]]) D.pics.unshift(pic(r, cx + k * sp, y, l, 420));
  const cascade = cx + sp * .74;
  for (let i = 0; i < W / 5.2; i++) { const x = r() * W, d = r(); if (Math.abs(x - cascade) < 24) continue; D.sapins.push([x, colline(x) + 4 + d * 46, 17 + d * 16 + r() * 7, d]); }
  D.sapins.sort((a, b) => a[1] - b[1]);
  for (const [k, y, h] of [[-1, 612, 190], [-.86, 626, 140], [1.02, 618, 205], [.9, 640, 150]]) D.devant.push([cx + k * (cx + 2), y, h]);
  for (let i = 0; i < 17; i++) D.nuages.push([r() * (W + 300), 60 + r() * 190, .7 + r() * 1.1, r(), Array.from({ length: 7 }, () => [(r() - .5) * 130, (r() - .5) * 22, 22 + r() * 30])]);
  for (let i = 0; i < 230; i++) D.neige.push([r() * W, r() * 600, .4 + r() * 1.1, r() * 6]);
}
const poly = (pts, c) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = c; g.fill(); };
const rect = (x, y, w, h, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const halo = (x, y, r, c, a) => { const d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, css(c, a)); d.addColorStop(.35, css(c, a * .38)); d.addColorStop(1, css(c, 0)); g.fillStyle = d; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
function crete(f, bas, c, pas = 9) { g.beginPath(); g.moveTo(-5, bas); for (let x = -5; x <= W + pas; x += pas) g.lineTo(x, f(x)); g.lineTo(W + pas, bas); g.closePath(); g.fillStyle = c; g.fill(); }
function montagne(m, clair, ombre, roc) {
  poly([...m.g, ...m.a.slice().reverse()], clair); poly([...m.a, ...m.d.slice().reverse()], ombre);
  for (const p of m.rocs) poly(p, roc);
}
function sapin(x, y, h, c, neige, pen = 0) {
  g.save(); g.translate(x, y); g.transform(1, 0, pen, 1, 0, 0);
  rect(-h * .025, -h * .12, h * .05, h * .12, css(mix(c, [30, 18, 14], .5)));
  for (let i = 0; i < 4; i++) { const b = -h * (.08 + i * .21), l = h * (.27 - i * .052), s = h * .36;
    poly([[0, b - s], [l, b], [l * .5, b - h * .035], [0, b + h * .015], [-l * .5, b - h * .035], [-l, b]], css(c));
    if (neige) poly([[0, b - s], [-l * .3, b - s * .52], [-l * .92, b - h * .012], [-l * .42, b - h * .09], [-l * .08, b - h * .13]], css(neige, .92)); }
  g.restore();
}

// Emplacements de l'installation (mêmes valeurs pour le dessin et pour les flux)
const LIEU = () => ({ maison: [cx - 4, 500], eol: i => [cx - sp * [.52, .8, .25][i], 0], hydro: [cx + sp * .6, 474], bat: [cx + 88, 500], h2: [cx + 62, 541], sol: [cx - 84, 512] });

let tourne = 0, eau = 0, vitesse = 0, tPrec = 0, lumiere = 1, eclair = 0, pousse = {};
// etat : { T, c, flux:{sol,eol,hyd,pac,ely,rendu,charge}, bat, h2, vent, noir, animer }
function peindre(ms, e) {
  const dt = Math.min(.05, (ms - tPrec) / 1000 || 0); tPrec = ms; const s = ms / 1000, sc = SCENARIOS[e.sc], ete = sc.saison === 'ete';
  const h = heureLumiere(e.T % 24, ete), nu = suivi(sc.nuages, e.T), chute = suivi(sc.chute, e.T), raf = suivi(sc.rafale, e.T), gelT = clamp((1 - suivi(sc.torrent, e.T)) * 1.5, 0, 1);
  const jourL = Math.min(doux(6, 8.6, h), 1 - doux(16.3, 18.8, h)), jeuL = mel(.2, 1, jourL) * (1 - .2 * nu) * (1 - .22 * raf);
  let i = 0; while (CIELS[i + 1][0] < h) i++; const k = (h - CIELS[i][0]) / (CIELS[i + 1][0] - CIELS[i][0]);
  const gris = [mix([15, 21, 38], [116, 131, 152], jourL), mix([28, 36, 58], [152, 165, 183], jourL), mix([47, 56, 80], [199, 208, 219], jourL)], couv = doux(.35, 1, nu) * .92;
  let [haut, mil, hor] = [1, 2, 3].map(j => mix(mix(CIELS[i][j], CIELS[i + 1][j], k), gris[j - 1], couv));
  [haut, mil, hor] = [haut, mil, hor].map(c => mix(c, mix([14, 18, 34], [74, 84, 104], jourL), raf * .45));
  lumiere += ((e.noir ? 0 : e.sobre ? .5 : 1) - lumiere) * Math.min(1, dt * 7);
  if (raf > .7 && !calme && Math.random() < dt * .32) eclair = 1; eclair = Math.max(0, eclair - dt * 3.2);

  g.setTransform(DPR * U, 0, 0, DPR * U, 0, 0);
  let d = g.createLinearGradient(0, 0, 0, 420); d.addColorStop(0, css(haut)); d.addColorStop(.55, css(mil)); d.addColorStop(1, css(hor)); g.fillStyle = d; g.fillRect(0, 0, W, 600);
  const nuit = 1 - jourL;
  if (nuit > .3) for (const [x, y, r, p] of D.etoiles) { g.globalAlpha = (nuit - .3) * 1.3 * (1 - couv) * (.55 + .45 * Math.sin(s * 1.7 + p)); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.globalAlpha = 1;
  // Soleil (7 h 30 à 17 h) et lune
  const ps = (h - 7.3) / 9.8; if (ps > -.05 && ps < 1.05) { const x = mel(cx - sp * .95, cx + sp * .95, ps), y = 330 - 235 * Math.sin(Math.PI * clamp(ps, 0, 1)), v = 1 - couv * .93; halo(x, y, 210, mix([255, 176, 96], [255, 246, 214], Math.sin(Math.PI * clamp(ps, 0, 1))), .8 * v); g.fillStyle = css([255, 250, 230], v); g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill(); }
  const pl = ((h + 24 - 18.5) % 24) / 11.5; if (pl < 1) { const x = mel(cx - sp * .7, cx + sp * .85, pl), y = 290 - 190 * Math.sin(Math.PI * pl), v = (1 - couv) * doux(0, .1, pl) * (1 - doux(.9, 1, pl)); halo(x, y, 110, [190, 210, 255], .5 * v); g.fillStyle = css([238, 243, 255], v); g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); g.fillStyle = css([205, 216, 240], v * .8); g.beginPath(); g.arc(x - 4, y - 3, 3, 0, 7); g.arc(x + 4, y + 4, 2.2, 0, 7); g.fill(); }

  // Reliefs : plus c'est loin, plus la couleur de l'horizon gagne
  const chaud = Math.max(0, 1 - Math.abs(h - 7.6) / 1.9, 1 - Math.abs(h - 16.8) / 1.7) * (1 - couv);
  const neigeC = mix(mix([62, 82, 134], [247, 250, 255], jeuL), [255, 196, 150], chaud * .5), neigeO = mix(mix([34, 48, 92], [168, 190, 224], jeuL), [150, 116, 160], chaud * .45), rocC = mix([22, 32, 64], [92, 108, 138], jeuL);
  const alpe = !ete ? [neigeC, neigeO, rocC] : [mix(mix([50, 58, 96], [186, 178, 172], jeuL), [255, 176, 130], chaud * .5), mix(mix([30, 38, 74], [122, 124, 142], jeuL), [142, 98, 130], chaud * .4), mix(mix([92, 108, 160], [250, 251, 255], jeuL), [255, 206, 176], chaud * .5)];
  const pre = ete ? mix(mix([24, 48, 62], [142, 186, 84], jeuL), [236, 170, 84], chaud * .34) : neigeC, preO = ete ? mix(mix([14, 32, 50], [84, 140, 66], jeuL), [150, 100, 70], chaud * .3) : neigeO, coiffe = ete ? mix([52, 40, 60], [150, 84, 62], jeuL) : neigeC;
  for (const m of D.loin) montagne(m, css(mix(alpe[0], hor, .68)), css(mix(alpe[1], hor, .62)), css(mix(alpe[2], hor, .72)));
  const teinteN = mix(mix(hor, [255, 255, 255], .5 * jourL), haut, raf * .6); { const q = houppe.getContext('2d'), gr = q.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, css(teinteN, .5)); gr.addColorStop(.55, css(teinteN, .3)); gr.addColorStop(1, css(teinteN, 0)); q.clearRect(0, 0, 128, 128); q.fillStyle = gr; q.fillRect(0, 0, 128, 128); }
  const nuage = (de, a) => { D.nuages.forEach((n, j) => { if ((n[3] < .5) !== de) return; const vis = clamp(nu * 17 - j * .9, 0, 1) * a; if (vis <= 0) return; const x = ((n[0] + s * (3 + 26 * raf + 7 * e.vent) * (.5 + n[3])) % (W + 340)) - 170; g.globalAlpha = vis;
    for (const [ax, ay, r] of n[4]) { const q = r * n[2] * 1.5; g.drawImage(houppe, x + ax * n[2] - q, n[1] + ay - q, 2 * q, 2 * q); } g.globalAlpha = 1; }); };
  nuage(true, 1);
  for (const m of D.pics) montagne(m, css(mix(alpe[0], hor, .16)), css(mix(alpe[1], hor, .18)), css(mix(alpe[2], hor, .24)));
  d = g.createLinearGradient(0, 250, 0, 425); d.addColorStop(0, css(hor, 0)); d.addColorStop(1, css(hor, .82)); g.fillStyle = d; g.fillRect(0, 250, W, 180);
  nuage(false, .85);

  if (jourL > .55 && raf < .3 && !calme) { const bx = (s * 15) % (W + 520) - 130; g.strokeStyle = css([40, 52, 84], .75); g.lineWidth = 1.500; for (const [a, b, p] of D.oiseaux) { const x = bx + a, y = 172 + b + 9 * Math.sin(s * .5 + a), v = 3.500 * Math.sin(s * 7 + p); g.beginPath(); g.moveTo(x - 5.500, y - v); g.quadraticCurveTo(x - 2, y - 1.500, x, y); g.quadraticCurveTo(x + 2, y - 1.500, x + 5.500, y - v); g.stroke(); } }
  const fil = (s % 11) / .8; if (nuit > .8 && couv < .4 && fil < 1 && !calme) { const x = mel(cx + sp * .1, cx - sp * .7, fil), y = mel(70, 150, fil), q = g.createLinearGradient(x, y, x + 62, y - 18); q.addColorStop(0, css([255, 255, 255], 1 - fil)); q.addColorStop(1, css([255, 255, 255], 0)); g.strokeStyle = q; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 62, y - 18); g.stroke(); }
  // Colline boisée, éoliennes sur la crête, cascade
  d = g.createLinearGradient(0, 345, 0, 445); d.addColorStop(0, css(mix(pre, hor, .2))); d.addColorStop(1, css(mix(preO, hor, .12))); crete(colline, 470, d);
  const L = LIEU(), c = e.c, agrandi = (cle, n) => { pousse[cle] = pousse[cle] || 0; pousse[cle] += clamp(n - pousse[cle], -dt * 9, dt * 7 * Math.max(1, n - pousse[cle])); return pousse[cle]; };
  vitesse += (e.vent * 5.2 - vitesse) * Math.min(1, dt * 1.6); tourne += vitesse * dt * (calme ? .2 : 1);
  const nE = agrandi('eol', c.eolienne); for (const j of [2, 0, 1]) { const z = clamp(nE - j, 0, 1); if (z > 0) eolienne(L.eol(j)[0], colline(L.eol(j)[0]) + 5, z * [1, .84, .74][j], tourne + j * 1.3, jeuL, hor); }
  const xc = cx + sp * .74, yc = colline(xc) - 3, debit = 1 - .55 * gelT; eau += dt * (gelT > .5 ? .35 : 1);
  const vert = mix(mix([13, 24, 48], ete ? [44, 104, 66] : [38, 82, 84], jeuL), hor, .16), blanc = mix(neigeC, hor, .1), pen = .05 * raf * Math.sin(s * 5);
  poly([[xc - 17, yc + 1], [xc + 17, yc + 1], [xc + 25, 446], [xc - 25, 446]], css(mix(rocC, vert, .3)));
  const eauC = mix(mix([46, 78, 140], [150, 212, 244], jeuL), [226, 238, 250], gelT * .6);
  poly([[xc - 8 * debit, yc], [xc + 8 * debit, yc], [xc + 13 * debit, 446], [xc - 13 * debit, 446]], css(eauC));
  g.strokeStyle = css([255, 255, 255], .75 * mel(.4, 1, jeuL)); g.lineWidth = 1.6; for (let j = 0; j < 9; j++) { const u = (eau * .9 + j * .37) % 1, x = xc + (j % 5 - 2) * 3.4 * debit * (1 + .4 * u); g.beginPath(); g.moveTo(x, mel(yc, 440, u)); g.lineTo(x, mel(yc, 440, u) + 13); g.stroke(); }
  for (const [x, y, t, p] of D.sapins) sapin(x, y, t, mix(vert, hor, .3 * (1 - p)), !ete && (p > .25 || jourL > .3) ? blanc : null, pen);
  halo(xc, 444, 34, [255, 255, 255], .4 * jeuL * debit);

  // Prairie enneigée
  d = g.createLinearGradient(0, 425, 0, 600); d.addColorStop(0, css(mix(pre, hor, .1))); d.addColorStop(.45, css(pre)); d.addColorStop(1, css(preO)); crete(sol, 610, d);
  g.fillStyle = css(preO, .45); for (const [x, y, r1, r2] of [[-.55, 470, 90, 7], [.25, 462, 70, 5], [-.1, 562, 170, 9], [.55, 560, 80, 6]]) { g.beginPath(); g.ellipse(cx + x * sp, y, r1, r2, -.05, 0, 7); g.fill(); }
  if (ete) { for (const [x, y, r1, q] of D.fleurs) { g.fillStyle = css(mix([40, 60, 90], [[255, 255, 255], [255, 214, 74], [232, 96, 128], [150, 120, 226]][q], mel(.25, 1, jeuL))); g.beginPath(); g.arc(x, y, r1, 0, 7); g.fill(); } tente(cx - sp * .62, 468, [214, 84, 50], jeuL, nuit); tente(cx - sp * .44, 459, [44, 118, 168], jeuL, nuit); }
  // Torrent
  g.beginPath(); g.moveTo(xc - 13, 443); g.bezierCurveTo(xc - 6, 480, xc + 42, 492, xc + 20, 530); g.bezierCurveTo(xc + 4, 560, xc + 26, 580, xc + 24, 612); g.lineTo(xc + 78, 612); g.bezierCurveTo(xc + 60, 570, xc + 62, 552, xc + 66, 530); g.bezierCurveTo(xc + 78, 486, xc + 26, 474, xc + 14, 443); g.closePath(); g.fillStyle = css(mix(rocC, preO, .45)); g.fill();
  g.save(); g.clip(); g.lineCap = 'round'; g.strokeStyle = css(eauC); g.lineWidth = 30 * mel(1, .62, gelT); const tor = () => { g.beginPath(); g.moveTo(xc, 440); g.bezierCurveTo(xc + 8, 482, xc + 60, 490, xc + 43, 530); g.bezierCurveTo(xc + 30, 562, xc + 46, 580, xc + 50, 615); }; tor(); g.stroke();
  g.strokeStyle = css([255, 255, 255], .6 * mel(.45, 1, jeuL)); g.lineWidth = 2; g.setLineDash([9, 17]); for (let j = -1; j < 2; j++) { g.lineDashOffset = -eau * 34 - j * 8; g.save(); g.translate(j * 7 * debit, 0); tor(); g.stroke(); g.restore(); } g.setLineDash([]); g.restore();

  // Câbles et installation
  const [mx, my] = L.maison, F = e.flux, lignes = [];
  if (c.eolienne) for (let j = 0; j < c.eolienne; j++) { const x = L.eol(j)[0]; lignes.push([[x, colline(x) + 4], [x + 8, 470], [mx - 52, my - 22], F.eol / c.eolienne, '#2aa58a']); }
  if (c.solaire) lignes.push([[L.sol[0] - 34, L.sol[1] - 6], [mx - 92, my - 4], [mx - 48, my - 10], F.sol, '#f2a51c']);
  if (c.hydro) lignes.push([[L.hydro[0], L.hydro[1] - 4], [mx + 100, my - 48], [mx + 56, my - 34], F.hyd, '#2b78d4']);
  if (c.batterie) lignes.push(F.charge > 0 ? [[mx + 50, my - 16], [mx + 66, my - 26], [L.bat[0] + 8, L.bat[1] - 14], F.charge, '#ea580c'] : [[L.bat[0] + 8, L.bat[1] - 14], [mx + 66, my - 26], [mx + 50, my - 16], F.rendu, '#ea580c']);
  if (c.hydrogene) lignes.push(F.ely > 0 ? [[mx + 40, my - 2], [mx + 44, my + 34], [L.h2[0] + 6, L.h2[1] - 12], F.ely, '#8b5cf6'] : [[L.h2[0] + 6, L.h2[1] - 12], [mx + 44, my + 34], [mx + 40, my - 2], F.pac, '#8b5cf6']);
  for (const [a, b, f] of lignes) { g.strokeStyle = css(mix([24, 34, 66], [70, 84, 112], jeuL), .55); g.lineWidth = 1.5; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...b, ...f); g.stroke(); }
  const nS = agrandi('sol', c.solaire); for (let j = 0; j < 20; j++) { const z = clamp(nS - j, 0, 1); if (z > 0) panneau(L.sol[0] - 13 - (j % 7) * Math.min(23, (sp - 82) / 7.4), L.sol[1] + Math.floor(j / 7) * 21 - (nS > 14 ? 9 : 0), z, jeuL, jourL * (1 - couv), h); }
  const zH = agrandi('hyd', c.hydro); if (zH > 0) centrale(L.hydro[0], L.hydro[1], zH, xc, yc, jeuL, coiffe, F.hyd, s);
  const nB = agrandi('bat', c.batterie); for (let j = 0; j < 8; j++) { const z = clamp(nB - j, 0, 1); if (z > 0) armoire(L.bat[0] + (j % 4) * 17, L.bat[1] - 4 + Math.floor(j / 4) * 14, z, c.batterie ? e.bat / (5 * c.batterie) : 0, jeuL, ete ? mix([54, 64, 100], [232, 236, 242], jeuL) : neigeC); }
  chalet(mx, my, 1.08, jeuL, coiffe, ete ? mix(coiffe, [30, 16, 30], .4) : neigeO, nuit, s, raf, e.vent);
  const zR = agrandi('h2', c.hydrogene); if (zR > 0) reservoir(L.h2[0], L.h2[1], zR, e.h2 / 100, jeuL, ete ? mix([88, 100, 144], [246, 248, 252], jeuL) : neigeC, F, s);
  // Énergie qui circule : autant de points que de puissance
  for (const [a, b, f, p, col] of lignes) { if (p < .05) continue; const n = clamp(Math.round(p * 2.2), 1, 12), q = hex(col); for (let j = 0; j < n; j++) { const u = calme ? (j + .5) / n : (s * (e.animer ? .95 : .42) + j / n) % 1, v = 1 - u, x = v * v * a[0] + 2 * u * v * b[0] + u * u * f[0], y = v * v * a[1] + 2 * u * v * b[1] + u * u * f[1]; halo(x, y, 11, q, .85); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2.7, 0, 7); g.fill(); g.strokeStyle = col; g.lineWidth = 1.6; g.stroke(); } }

  // Sapins du premier plan, neige, éclair, bords assombris
  for (const [x, y, t] of D.devant) sapin(x, y, t, mix([8, 15, 34], ete ? [26, 72, 50] : [22, 54, 62], jeuL), ete ? null : mix(neigeC, neigeO, .35), pen * 1.4);
  if (chute > .02 && ete) { g.strokeStyle = css([206, 224, 246], .6); g.lineWidth = 1.3; g.beginPath(); for (let j = 0; j < D.neige.length * chute; j++) { const [a, b, r] = D.neige[j], y = (b + s * 620 * (.7 + r * .3)) % 620, x = (a - y * .16 * (1 + raf) + W) % W; g.moveTo(x, y); g.lineTo(x - 3.200, y + 17); } g.stroke(); }
  else if (chute > .02) { const n = D.neige.length * chute, vx = 18 + 330 * raf + 60 * e.vent, vy = 55 + 90 * raf; g.fillStyle = css([255, 255, 255], .88 * mel(.62, 1, jourL)); g.strokeStyle = g.fillStyle; for (let j = 0; j < n; j++) { const [a, b, r, p] = D.neige[j], q = .6 + r * .6, x = (a + s * vx * q + 9 * Math.sin(s + p)) % (W + 20) - 10, y = (b + s * vy * q) % 610; if (raf > .3) { g.lineWidth = r * 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 13 * raf * q, y - 4 * q); g.stroke(); } else { g.beginPath(); g.arc(x, y, r * 1.7, 0, 7); g.fill(); } } }
  if (raf > .05) { g.fillStyle = css(gris[2], .2 * raf); g.fillRect(0, 0, W, 600); }
  if (eclair > 0) { g.fillStyle = css([226, 234, 255], eclair * .4); g.fillRect(0, 0, W, 600); if (eclair > .55) { const x0 = cx - sp * .55; g.strokeStyle = '#fff'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x0, 70); [[14, 118], [-4, 150], [17, 196], [4, 226], [20, 268]].forEach(([a, b]) => g.lineTo(x0 + a, b)); g.stroke(); } }
  d = g.createRadialGradient(cx, 330, 240, cx, 330, Math.max(W * .62, 470)); d.addColorStop(0, 'rgba(8,14,36,0)'); d.addColorStop(1, 'rgba(8,14,36,.34)'); g.fillStyle = d; g.fillRect(0, 0, W, 600);
  d = g.createLinearGradient(0, 0, 0, 120); d.addColorStop(0, 'rgba(8,14,36,.3)'); d.addColorStop(1, 'rgba(8,14,36,0)'); g.fillStyle = d; g.fillRect(0, 0, W, 120);
}

function tente(x, y, c, l, nuit) {
  const a = mix(mix(c, [16, 20, 50], .68), c, l), b = mix(a, [20, 16, 40], .32); g.fillStyle = 'rgba(16,34,40,.22)'; g.beginPath(); g.ellipse(x + 3, y + 1, 25, 4, 0, 0, 7); g.fill();
  if (nuit > .3) halo(x - 3, y - 8, 34, [255, 190, 100], .4 * nuit); poly([[x - 20, y], [x - 5, y - 22], [x + 9, y]], css(nuit > .3 ? mix(a, [255, 186, 96], .45 * nuit) : a)); poly([[x - 5, y - 22], [x + 14, y - 19], [x + 24, y - 1], [x + 9, y]], css(b)); poly([[x - 9, y], [x - 5, y - 15], [x - 1, y]], css(mix(b, [10, 10, 30], .45)));
}
function eolienne(x, y, z, a, l, hor) {
  g.save(); g.translate(x, y); g.scale(z * 1.18, z * 1.18); const c = mix(mix([112, 128, 172], [255, 255, 255], l), hor, .06), o = mix(c, [70, 86, 130], .35);
  poly([[-3.2, 0], [-1.500, -118], [1.500, -118], [3.2, 0]], css(c)); poly([[.4, 0], [.3, -118], [1.500, -118], [3.2, 0]], css(o)); rect(-4, -122, 11, 6, css(o), 2.5);
  g.translate(0, -119); for (let i = 0; i < 3; i++) { g.save(); g.rotate(a + i * 2.0944); g.beginPath(); g.moveTo(-1.2, 0); g.quadraticCurveTo(-4.4, -14, -.5, -53); g.quadraticCurveTo(2.2, -22, 1.6, 0); g.closePath(); g.fillStyle = css(c); g.fill(); g.restore(); }
  g.fillStyle = css(o); g.beginPath(); g.arc(0, 0, 3.4, 0, 7); g.fill(); g.restore();
}
function panneau(x, y, z, l, soleil, h) {
  g.save(); g.translate(x, y); g.scale(z * 1.25, z * 1.12); g.strokeStyle = css(mix([40, 50, 80], [110, 122, 142], l)); g.lineWidth = 1.4; g.beginPath(); g.moveTo(-4, -2); g.lineTo(-4, 3); g.moveTo(4, -2); g.lineTo(4, 3); g.stroke();
  const p = [[-5, -19], [8, -19], [5.500, -2], [-8, -2]]; poly(p, css(mix([20, 32, 82], [28, 74, 168], l))); g.save(); g.clip(); const r = -16 + 34 * ((h - 7) / 10); poly([[r, -19], [r + 5, -19], [r - 1, -2], [r - 7, -2]], css([255, 255, 255], .6 * soleil)); g.restore();
  g.strokeStyle = css([190, 214, 255], .55 * mel(.4, 1, l)); g.lineWidth = .7; g.beginPath(); g.moveTo(1.500, -19); g.lineTo(-1.2, -2); g.moveTo(-6, -13.300); g.lineTo(7.200, -13.300); g.moveTo(-7, -7.700); g.lineTo(6.300, -7.700); g.stroke();
  g.strokeStyle = css(mix([90, 104, 150], [232, 240, 250], l)); g.lineWidth = 1; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.stroke(); g.restore();
}
function centrale(x, y, z, xc, yc, l, neige, p, s) {     // conduite forcée et petit bâtiment de la turbine Pelton
  g.lineCap = 'round'; g.strokeStyle = css(mix([26, 34, 58], [66, 84, 112], l)); g.lineWidth = 6 * z; g.beginPath(); g.moveTo(xc - 14, yc + 8); g.lineTo(x + 4, y - 24); g.stroke(); g.strokeStyle = css(mix([70, 84, 122], [168, 184, 204], l)); g.lineWidth = 1.8 * z; g.beginPath(); g.moveTo(xc - 15.500, yc + 7); g.lineTo(x + 2.500, y - 25); g.stroke();
  g.save(); g.translate(x, y); g.scale(z, z); rect(-18, -27, 36, 29, css(mix([46, 54, 84], [150, 156, 168], l)), 1.500); g.fillStyle = css(mix([34, 42, 70], [122, 130, 146], l)); for (const [a, b] of [[-15, -8], [-4, -3], [9, -7], [-14, -20], [11, -21]]) g.fillRect(a, b, 6, 3.500);
  poly([[-23, -26], [0, -41], [23, -26]], css(mix([52, 38, 52], [122, 74, 50], l))); poly([[-24, -27], [0, -46], [24, -27], [20, -28], [0, -40], [-20, -28]], css(neige));
  g.fillStyle = css([20, 40, 84]); g.beginPath(); g.arc(0, -13, 9.500, 0, 7); g.fill(); g.save(); g.translate(0, -13); g.rotate(s * (p > 1 ? 6 : 3) * (calme ? .1 : 1)); for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); rect(-1.500, -8.300, 3, 4.600, '#cfe6ff', 1.500); } g.strokeStyle = '#cfe6ff'; g.lineWidth = 1.500; g.beginPath(); g.arc(0, 0, 3.600, 0, 7); g.stroke(); g.restore(); g.restore();
}
function armoire(x, y, z, part, l, neige) {
  g.save(); g.translate(x, y); g.scale(z * 1.15, z * 1.15); rect(-6, -31, 13, 32, css(mix([54, 64, 100], [232, 236, 242], l)), 1.800); rect(4, -31, 3, 32, css(mix([38, 46, 78], [184, 192, 206], l)), 1); rect(-7, -34, 15, 4, css(neige), 2);
  rect(-3, -26, 5, 21, '#1a2440', 1.500); const hh = 19 * clamp(part, 0, 1); rect(-2, -6 - hh, 3, hh, part > .25 ? '#ff8a3d' : '#ff4d4d', 1); if (part > .02) halo(-.5, -6 - hh / 2, 12, part > .25 ? [255, 138, 61] : [255, 77, 77], .3 * (1.2 - l)); g.restore();
}
function reservoir(x, y, z, part, l, neige, F, s) {
  g.save(); g.translate(x, y); g.scale(z, z); g.fillStyle = 'rgba(20,34,70,.2)'; g.beginPath(); g.ellipse(34, 5, 48, 6, 0, 0, 7); g.fill();
  rect(-8, -24, 23, 28, css(mix([50, 46, 92], [108, 88, 190], l)), 2.500); rect(-9, -27, 25, 5, css(neige), 2.500); const actif = F.ely > 0 || F.pac > 0; rect(-4, -18, 15, 9, actif ? '#d9ccff' : '#2a2050', 1.500); if (actif) { halo(3, -13, 22, [167, 139, 250], .5 + .15 * Math.sin(s * 5)); }
  const c = mix([88, 100, 144], [246, 248, 252], l), o = mix([44, 54, 96], [178, 188, 208], l), d = g.createLinearGradient(0, -29, 0, 1); d.addColorStop(0, css(c)); d.addColorStop(.5, css(mix(c, o, .25))); d.addColorStop(1, css(o));
  rect(27, -2, 6, 7, css(o)); rect(62, -2, 6, 7, css(o)); g.fillStyle = d; g.beginPath(); g.roundRect(18, -29, 60, 29, 14.500); g.fill(); g.strokeStyle = css(o); g.lineWidth = 2; g.beginPath(); g.moveTo(14, -10); g.lineTo(20, -10); g.stroke();
  rect(27, -11, 42, 6, '#1a2440', 3); if (part > .01) rect(28, -10, 40 * clamp(part, .06, 1), 4, '#a78bfa', 2);
  g.fillStyle = css(mix([222, 214, 255], [82, 54, 170], l)); g.font = '800 11px Outfit, system-ui'; g.textAlign = 'center'; g.fillText('H₂', 48, -15); rect(24, -32, 48, 4.500, css(neige), 2); g.restore();
}
function chalet(x, y, z, l, neige, ombre, nuit, s, raf, vent) {
  const v = lumiere * mel(.55, 1, nuit) * (.97 + .03 * Math.sin(s * 9)), bois = mix([44, 28, 40], [150, 92, 54], l), boisF = mix(bois, [20, 12, 24], .38), pierre = mix([48, 54, 82], [166, 164, 166], l);
  if (nuit > .2 && lumiere > .1) halo(x, y - 18, 190, [255, 184, 92], .46 * nuit * lumiere);
  g.save(); g.translate(x, y); g.scale(z, z); g.fillStyle = 'rgba(20,34,70,.22)'; g.beginPath(); g.ellipse(4, 2, 84, 9, 0, 0, 7); g.fill();
  // fumée
  for (let i = 0; i < 6; i++) { const u = (s * .16 + i / 6) % 1; halo(33 + u * (12 + 95 * Math.max(raf, vent * .6)) + 4 * Math.sin(u * 7 + i), -121 - u * 58 * (1 - raf * .65), 8 + 17 * u, mix([120, 130, 165], [248, 250, 255], l), .42 * (1 - u) * lumiere); }
  rect(27, -119, 12, 30, css(pierre)); rect(25, -123, 16, 5, css(neige), 2.500);
  rect(-62, -26, 124, 28, css(pierre), 1.500); g.fillStyle = css(mix(pierre, [30, 34, 60], .22)); for (let i = 0; i < 17; i++) g.fillRect(-59 + (i * 29) % 115, -23 + (i * 7) % 22, 8 + (i % 3) * 3, 3.600);
  poly([[-60, -26], [-60, -62], [0, -109], [60, -62], [60, -26]], css(bois)); g.strokeStyle = css(boisF, .75); g.lineWidth = 1; for (let i = -55; i < 60; i += 7.500) { g.beginPath(); g.moveTo(i, -26); g.lineTo(i, -62 - (60 - Math.abs(i)) * .77); g.stroke(); }
  poly([[0, -109], [60, -62], [60, -52], [0, -98], [-60, -52], [-60, -62]], css(boisF, .55));
  const fen = (a, b, w, h) => { rect(a - 2, b - 2, w + 4, h + 4, css(boisF), 1.500); rect(a, b, w, h, css(mix([24, 32, 58], [255, 212, 116], v)), 1); if (lumiere < .95) { g.fillStyle = css([150, 180, 220], .25 * (1 - lumiere) * l); g.fillRect(a, b, w, h); } g.fillStyle = css(boisF); g.fillRect(a + w / 2 - .7, b, 1.400, h); g.fillRect(a, b + h / 2 - .7, w, 1.400); rect(a - 3, b + h + 1.500, w + 6, 2.600, css(neige), 1.300); };
  fen(-8, -86, 16, 13); fen(-43, -57, 17, 16); fen(26, -57, 17, 16); fen(-9, -57, 18, 18); fen(-46, -19, 15, 12); fen(31, -19, 15, 12);
  rect(-11, -23, 22, 25, css(boisF), 1.500); rect(-9, -21, 18, 23, css(mix([60, 30, 34], [176, 58, 36], l)), 1); g.fillStyle = css(mix([24, 32, 58], [255, 220, 140], v)); g.fillRect(-5, -17, 10, 7);
  rect(-56, -36, 112, 3.500, css(boisF)); for (let i = -54; i <= 54; i += 6) rect(i - .8, -35, 1.600, 9, css(mix(bois, boisF, .5))); rect(-58, -27.500, 116, 3.500, css(boisF)); rect(-57, -38.500, 114, 3, css(neige), 1.500);
  poly([[-80, -49], [0, -115], [80, -49], [73, -43], [0, -102], [-73, -43]], css(boisF));
  g.beginPath(); g.moveTo(-84, -50); g.quadraticCurveTo(-84, -56, -78, -59); g.lineTo(-6, -122); g.quadraticCurveTo(0, -127, 6, -122); g.lineTo(78, -59); g.quadraticCurveTo(84, -56, 84, -50); g.lineTo(78, -50); g.lineTo(0, -114); g.lineTo(-78, -50); g.closePath(); g.fillStyle = css(neige); g.fill();
  g.beginPath(); g.moveTo(2, -124); g.lineTo(6, -122); g.lineTo(78, -59); g.quadraticCurveTo(84, -56, 84, -50); g.lineTo(78, -50); g.lineTo(0, -114); g.closePath(); g.fillStyle = css(ombre, .55); g.fill();
  if (lumiere > .1) { halo(16, -26, 24, [255, 196, 100], .6 * v); g.fillStyle = css([255, 236, 180], v); g.beginPath(); g.arc(16, -27, 2.300, 0, 7); g.fill(); }
  g.restore();
}

// Où poser les étiquettes de puissance, en pixels d'écran
const reperes = () => { const L = LIEU(), q = (x, y) => [x * U, y * U]; return { sol: large ? q(L.sol[0] - 70, 562) : q(L.sol[0] - 92, 474), eol: q(L.eol(0)[0], colline(L.eol(0)[0]) - 196), hyd: q(L.hydro[0] + 12, 408), maison: q(cx - 4, 378), h2: large ? q(L.h2[0] + 34, 570) : q(L.h2[0] + 142, 520) }; };
return { reperes, taille, peindre, prete: () => !!D, raz: () => { pousse = {}; } };
}
