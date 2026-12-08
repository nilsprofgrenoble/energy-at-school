-- Retour en arrière du script 01 : rouvre le classement public (ancienne fonction) et supprime le classement de classe.
-- Les colonnes debut / debut_etape et la table energy_cles sont conservées (sans effet). Les anciens déclencheurs de
-- energy_progres sont ceux du script 18 de l'ancien dépôt : on les remet.
grant execute on function public.classement_public_energy() to anon, authenticated;
drop function if exists public.energy_classement_classe(uuid);
create or replace function public.energy_progres_fini_creation()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.fini := case when new.etape >= new.total - 1 and new.total > 1 then now() end;
  return new;
end $$;
create or replace function public.energy_progres_monotone()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.etape    := greatest(new.etape, old.etape);
  new.reussies := greatest(new.reussies, old.reussies);
  if new.etape > old.etape or new.reussies > old.reussies or new.total <> old.total then new.maj := now(); else new.maj := old.maj; end if;
  new.fini := coalesce(old.fini, case when new.etape >= new.total - 1 and new.total > 1 then now() end);
  return new;
end $$;
revoke all on function public.energy_progres_fini_creation() from public, anon, authenticated;
revoke all on function public.energy_progres_monotone() from public, anon, authenticated;
delete from public.energy_classement_cache;
