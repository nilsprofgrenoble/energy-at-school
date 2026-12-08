-- ════════════════════════════════════════════════════════════════════════════
--  ENERGY@SCHOOL — CLASSEMENT DE CLASSE + PROTECTION CONTRE LES RÉUSSITES INVENTÉES (script 01 de ce dépôt)
--  À lancer dans Supabase → SQL Editor → « Run ». Peut être relancé sans risque. Retour en arrière : 01-classement-de-classe-retour.sql
--
--  Décisions de Nils (8 décembre 2026) :
--   • plus de classement PUBLIC : l'accès à la fonction qui le calculait est retiré (les tables et la fonction restent) ;
--   • à la place, un classement DE CLASSE, visible seulement par les élèves de la classe et leurs professeurs,
--     avec les seuls élèves qui l'ont choisi (case du profil) et que le professeur n'a pas retirés ;
--   • même principe que la Paillasse (« option B ») : on ne refuse rien à l'élève, mais une réussite faite à un rythme
--     invraisemblable, ou sans que le serveur l'ait vue commencer, ne compte pas au classement (elle compte toujours pour ses niveaux).
--
--  Ce que ce script ne peut PAS empêcher : un élève qui imite un vrai élève (ouvrir le parcours, attendre, avancer
--  au rythme d'un humain). Règle : jamais de note à partir de ces données.
--
--  ⚠️ À METTRE À JOUR si l'on ajoute ou retire des étapes à un parcours guidé : la table energy_cles (ci-dessous).
--     Si elle est en retard, la seule conséquence est qu'une réussite honnête très rapide peut ne pas compter au classement
--     (les niveaux ne sont jamais touchés). Nombres relevés à l'écran le 8 décembre 2026.
--  Le script 19 « anti-triche » de l'ancien dépôt (branche anti-triche-energy) n'a jamais été appliqué et ne doit PLUS l'être :
--  ses nombres d'étapes étaient périmés et il aurait empêché de terminer les parcours.
-- ════════════════════════════════════════════════════════════════════════════

-- ── 1. Nombre d'étapes de référence de chaque parcours (10 parcours guidés + 6 défis) ──────────────────────
create table if not exists public.energy_cles (
  cle   text primary key,
  total smallint not null check (total between 2 and 200),
  defi  boolean not null
);
alter table public.energy_cles enable row level security;
revoke all on public.energy_cles from anon, authenticated;
grant all on public.energy_cles to service_role;
insert into public.energy_cles (cle, total, defi) values
  ('es1-production1', 12, false), ('es1-production1-p2', 8, false), ('es1-production2', 13, false), ('es1-production3', 14, false),
  ('es1-transport-prep', 13, false), ('es1-transport', 14, false),
  ('es1-stockage-a1', 13, false), ('es1-stockage-a2', 14, false), ('es1-hydrogene-a1', 14, false), ('es1-hydrogene-a2', 11, false),
  ('defi-production1', 2, true), ('defi-production2', 2, true), ('defi-production3', 2, true),
  ('defi-transport', 2, true), ('defi-stockage', 2, true), ('defi-hydrogene', 2, true)
on conflict (cle) do update set total = excluded.total, defi = excluded.defi;

-- ── 2. Ce que le SERVEUR a vu : quand et à quelle étape la ligne a été créée (l'élève ne peut pas écrire ces colonnes) ──
alter table public.energy_progres add column if not exists debut timestamptz;
alter table public.energy_progres add column if not exists debut_etape smallint;
-- lignes antérieures (il n'y en a aucune au 8 déc. 2026) : on ne sait pas comment elles ont été obtenues
update public.energy_progres set debut = coalesce(maj, now()), debut_etape = etape where debut is null;

create or replace function public.energy_progres_fini_creation()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.maj := now(); new.debut := now(); new.debut_etape := new.etape;
  new.fini := case when new.etape >= new.total - 1 and new.total > 1 then now() end;
  return new;
end $$;

create or replace function public.energy_progres_monotone()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.etape    := greatest(new.etape, old.etape);
  new.reussies := greatest(new.reussies, old.reussies);
  if new.etape > old.etape or new.reussies > old.reussies or new.total <> old.total then new.maj := now(); else new.maj := old.maj; end if;
  new.debut := old.debut; new.debut_etape := old.debut_etape;      -- jamais réécrits
  new.fini := coalesce(old.fini, case when new.etape >= new.total - 1 and new.total > 1 then now() end);
  return new;
end $$;
revoke all on function public.energy_progres_fini_creation() from public, anon, authenticated;
revoke all on function public.energy_progres_monotone() from public, anon, authenticated;
-- (les déclencheurs energy_progres_fini_creation et energy_progres_monotone existent déjà et appellent ces fonctions)

-- ── 3. Classement DE CLASSE : l'élève de la classe, ou son professeur ──────────────────────────────────────
--  Compte seulement les parcours et défis que le serveur a vus se dérouler à un rythme humain :
--   • parcours : vu dès le début (étape ≤ 2) et terminé au plus tôt 8 s par étape restante après (nombre d'étapes de energy_cles) ;
--   • défi : vu ouvert (le site le signale à l'entrée en mode Défi) et réussi au plus tôt 40 s après.
create or replace function public.energy_classement_classe(c uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare resultat jsonb;
begin
  if c is null or not (coalesce(c = public.ma_classe(), false) or coalesce(public.prof_de_classe(c), false)) then
    raise exception 'Accès refusé.' using errcode = '42501';
  end if;
  with debut as (
    select date_trunc('week', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris' as lundi
  ), part as (
    select ps.user_id, ps.adj, ps.nom
    from public.energy_pseudos ps
    where ps.classe_id = c and ps.classement and not ps.exclu
  ), fait as (
    select p.user_id, k.defi, g.fini as quand
    from part p
    join public.energy_progres g on g.user_id = p.user_id
    join public.energy_cles k on k.cle = g.cle
    where g.fini is not null and g.debut is not null and g.debut_etape is not null
      and case when k.defi
               then g.debut_etape = 0 and g.fini >= g.debut + interval '40 seconds'
               else g.debut_etape <= 2 and g.fini >= g.debut + make_interval(secs => 8 * (k.total - 1 - g.debut_etape)) end
  ), lames as (
    select 'points'::text as code, user_id, count(*)::int as score from fait group by user_id
    union all
    select 'defis', user_id, count(*)::int from fait where defi group by user_id
    union all
    select 'semaine', f.user_id, count(*)::int from fait f, debut d where f.quand >= d.lundi group by f.user_id
  ), rangs as (
    select l.code, l.score, p.adj, p.nom,
           rank() over (partition by l.code order by l.score desc) as rang,
           row_number() over (partition by l.code order by l.score desc, p.adj, p.nom) as ordre
    from lames l join part p on p.user_id = l.user_id
    where l.score > 0
  ), liste as (
    select code,
           jsonb_agg(jsonb_build_object('rang', rang, 'adj', adj, 'nom', nom, 'score', score) order by ordre) as lignes
    from rangs where ordre <= 40 group by code
  )
  select jsonb_build_object(
    'lundi', (select lundi from debut),
    'lames', jsonb_build_object(
      'points',  coalesce((select lignes from liste where code = 'points'),  '[]'::jsonb),
      'defis',   coalesce((select lignes from liste where code = 'defis'),   '[]'::jsonb),
      'semaine', coalesce((select lignes from liste where code = 'semaine'), '[]'::jsonb)))
  into resultat;
  return resultat;
end $$;
revoke all on function public.energy_classement_classe(uuid) from public, anon;
grant execute on function public.energy_classement_classe(uuid) to authenticated;

-- ── 4. Fin du classement PUBLIC : plus personne ne peut appeler la fonction (tables et fonction conservées) ──
revoke execute on function public.classement_public_energy() from public, anon, authenticated;
delete from public.energy_classement_cache;

-- Vérification : doit afficher 16, « debut », « debut_etape », puis « public fermé »
select count(*)::text as verification from public.energy_cles
union all select column_name from information_schema.columns where table_schema = 'public' and table_name = 'energy_progres' and column_name in ('debut', 'debut_etape')
union all select case when has_function_privilege('anon', 'public.classement_public_energy()', 'execute') or has_function_privilege('authenticated', 'public.classement_public_energy()', 'execute') then 'PUBLIC ENCORE OUVERT' else 'public fermé' end;
