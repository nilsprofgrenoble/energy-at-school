// ═══════════════════════════════════════════════════════════════════════════
//  « DOCUMENTS DE LA JOURNÉE » : ce qui était sur le Padlet, réservé aux enseignants.
//  Liste lue dans la table energy_documents, fichiers dans un dossier privé (supabase/02-documents-enseignants.sql).
//  La base ne répond qu'aux comptes enseignants ayant l'accès Energy@School ; seul l'administrateur ajoute ou retire.
// ═══════════════════════════════════════════════════════════════════════════
import { useState, useEffect, useCallback } from 'react';
import { rest, lireFichierPrive, deposerFichierPrive } from './serveur';
import { Pic } from './Pictos';

export const RUBRIQUES = [
  ['journee', 'La journée'], ['production-1', 'Turbine Pelton'], ['production-2', 'Banc Pelton'], ['production-3', "Au fil de l'eau"],
  ['transport', 'Réseau électrique'], ['stockage', 'Batteries'], ['hydrogene', 'Hydrogène'],
];
const NATURES = { info: 'Information', activite: 'Activité', preparation: 'Préparation', correction: 'Corrigé', donnees: 'Données', video: 'Vidéo', lien: 'Ressource', contact: 'Contacts' };
const MAILS = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/;
const AvecMails = ({ texte }) => texte.split(MAILS).map((m, i) => (i % 2 ? <a key={i} href={`mailto:${m}`}>{m}</a> : m));

// Le fichier privé est téléchargé avec le compte, puis proposé à l'enregistrement
async function telecharger(nom) {
  const url = URL.createObjectURL(await lireFichierPrive(nom));
  const a = document.createElement('a');
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function Ligne({ d, admin, retirer, envoyer, signaler }) {
  return (
    <li className="ee-doc">
      <span className={`ee-doc-nature ee-doc-${d.nature}`}>{NATURES[d.nature]}</span>
      <div className="ee-doc-corps">
        {d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer">{d.titre} ↗</a>
          : d.fichier ? <button type="button" onClick={() => telecharger(d.fichier).catch(() => signaler(`Fichier introuvable : ${d.fichier}`))}>{d.titre} (télécharger)</button>
          : <b>{d.titre}</b>}
        {d.texte && <p><AvecMails texte={d.texte} /></p>}
        {admin && d.fichier && <label className="ee-doc-envoi">Envoyer ou remplacer le fichier {d.fichier}<input type="file" onChange={e => e.target.files[0] && envoyer(d, e.target.files[0])} /></label>}
      </div>
      {admin && <button type="button" className="ee-doc-retirer" onClick={() => retirer(d)} aria-label={`Retirer « ${d.titre} »`}>Retirer</button>}
    </li>);
}

function Ajout({ ajouter }) {
  const vide = { rubrique: 'journee', nature: 'lien', titre: '', url: '', texte: '' };
  const [v, setV] = useState(vide);
  const [f, setF] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const champ = k => ({ value: v[k], onChange: e => setV({ ...v, [k]: e.target.value }) });
  async function valider(e) {
    e.preventDefault(); setEnvoi(true);
    if (await ajouter(v, f)) { setV(vide); setF(null); e.target.reset(); }
    setEnvoi(false);
  }
  return (
    <details className="ee-replie">
      <summary><Pic n="plus" /> Ajouter un document</summary>
      <form onSubmit={valider} className="ee-doc-form">
        <label>Atelier<select {...champ('rubrique')}>{RUBRIQUES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label>Type<select {...champ('nature')}>{Object.entries(NATURES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label>Titre<input required maxLength={160} {...champ('titre')} /></label>
        <label>Lien (facultatif)<input type="url" pattern="https://.*" placeholder="https://" {...champ('url')} /></label>
        <label>Ou fichier (10 Mo au plus)<input type="file" onChange={e => setF(e.target.files[0] || null)} /></label>
        <label>Texte (facultatif)<textarea maxLength={1000} rows={2} {...champ('texte')} /></label>
        <button type="submit" className="ee-btn" disabled={envoi}>{envoi ? 'Envoi…' : 'Ajouter'}</button>
      </form>
    </details>);
}

export function DocumentsJournee({ admin }) {
  const [docs, setDocs] = useState(null);
  const [erreur, setErreur] = useState('');
  const charger = useCallback(() => rest('energy_documents?select=*&order=ordre,id').then(setDocs).catch(() => setDocs(false)), []);
  useEffect(() => { charger(); }, [charger]);

  async function ajouter(v, f) {
    setErreur('');
    try {
      let fichier = null;
      if (f) { fichier = f.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-120); await deposerFichierPrive(fichier, f); }
      const ordre = Math.max(0, ...(docs || []).map(d => d.ordre)) + 1;
      await rest('energy_documents', { method: 'POST', corps: { rubrique: v.rubrique, nature: v.nature, titre: v.titre.trim(), url: v.url.trim() || null, texte: v.texte.trim() || null, fichier, ordre } });
      await charger(); return true;
    } catch (e) { setErreur(e.message || 'Ajout impossible.'); return false; }
  }
  async function envoyer(d, f) {
    setErreur('');
    try { await deposerFichierPrive(d.fichier, f); setErreur(`Fichier envoyé : ${d.fichier}`); }
    catch (e) { setErreur(e.message || 'Envoi impossible.'); }
  }
  async function retirer(d) {
    if (!window.confirm(`Retirer « ${d.titre} » de la liste ?`)) return;
    setErreur('');
    try { await rest(`energy_documents?id=eq.${d.id}`, { method: 'DELETE' }); await charger(); }
    catch (e) { setErreur(e.message || 'Retrait impossible.'); }
  }

  if (docs === null) return null;
  // Table absente ou illisible : la page reste comme avant
  if (docs === false || (!docs.length && !admin)) return null;
  return (
    <section className="ee-carte" aria-labelledby="ee-docs-titre">
      <div className="ee-carte-tete"><h3 id="ee-docs-titre"><Pic n="clipboard" /> Documents de la journée</h3></div>
      <p>Réservés aux enseignants : activités, corrigés, fichiers de données et contacts des intervenants. Pour préparer les élèves, utilisez les simulations des ateliers.</p>
      {RUBRIQUES.map(([k, nom]) => {
        const lot = docs.filter(d => d.rubrique === k);
        return lot.length ? (
          <details key={k} className="ee-replie">
            <summary>{nom} <span className="ee-doc-nb">{lot.length}</span></summary>
            <ul className="ee-docs">{lot.map(d => <Ligne key={d.id} d={d} admin={admin} retirer={retirer} envoyer={envoyer} signaler={setErreur} />)}</ul>
          </details>) : null;
      })}
      {erreur && <p role="status" className="ee-doc-erreur">{erreur}</p>}
      {admin && <Ajout ajouter={ajouter} />}
    </section>);
}
