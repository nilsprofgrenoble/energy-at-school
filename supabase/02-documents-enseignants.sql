-- ════════════════════════════════════════════════════════════════════════════
--  ENERGY@SCHOOL — DOCUMENTS DE LA JOURNÉE, RÉSERVÉS AUX ENSEIGNANTS (remplace le Padlet)
--  Lecture : enseignants ayant l'accès Energy@School (fonction acces_energy() de la Paillasse).
--  Écriture : administrateur seulement (est_admin()). Ni les élèves ni les visiteurs ne voient rien.
--  Les liens et adresses mail NE sont PAS dans ce dépôt (il est public) : ils sont saisis dans la base.
--  Peut être relancé sans risque.
-- ════════════════════════════════════════════════════════════════════════════
create table if not exists public.energy_documents (
  id       bigint generated always as identity primary key,
  rubrique text not null check (rubrique in ('journee','production-1','production-2','production-3','transport','stockage','hydrogene')),
  nature   text not null check (nature in ('info','activite','preparation','correction','donnees','video','lien','contact')),
  titre    text not null check (char_length(titre) between 1 and 160),
  url      text check (url ~ '^https://'),
  fichier  text check (fichier ~ '^[A-Za-z0-9._-]{1,120}$'),
  texte    text check (char_length(texte) <= 1000),
  ordre    int not null default 0
);
alter table public.energy_documents enable row level security;
revoke all on public.energy_documents from anon, authenticated;
grant select, insert, update, delete on public.energy_documents to authenticated;
grant all on public.energy_documents to service_role;
drop policy if exists energy_documents_lire on public.energy_documents;
create policy energy_documents_lire on public.energy_documents for select to authenticated using (public.acces_energy());
drop policy if exists energy_documents_ecrire on public.energy_documents;
create policy energy_documents_ecrire on public.energy_documents for all to authenticated using (public.est_admin()) with check (public.est_admin());

-- Fichiers (dossier privé)
insert into storage.buckets (id, name, public, file_size_limit)
values ('energy-documents', 'energy-documents', false, 10485760) on conflict (id) do nothing;
drop policy if exists energy_docs_fichiers_lire on storage.objects;
create policy energy_docs_fichiers_lire on storage.objects for select to authenticated using (bucket_id = 'energy-documents' and public.acces_energy());
drop policy if exists energy_docs_fichiers_ecrire on storage.objects;
create policy energy_docs_fichiers_ecrire on storage.objects for all to authenticated
  using (bucket_id = 'energy-documents' and public.est_admin()) with check (bucket_id = 'energy-documents' and public.est_admin());
