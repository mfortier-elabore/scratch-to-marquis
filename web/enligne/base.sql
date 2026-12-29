-- Les projets en ligne de Marquis. À coller en entier dans Supabase > SQL Editor, puis Run.
-- Chaque compte voit seulement ses projets. On peut relancer ce texte sans rien perdre.

create table if not exists public.projets (
  id text primary key check (id ~ '^[a-z0-9]{20}$'),
  proprietaire uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 100),
  genre text not null check (genre in ('blocs', 'python')),
  taille bigint not null check (taille >= 0),
  plan jsonb not null,
  jete boolean not null default false,
  version integer not null default 1,
  maj timestamptz not null default now()
);
create index if not exists projets_par_date on public.projets (proprietaire, maj desc);

-- La base compte elle-même les versions : deux appareils ne peuvent pas s'écraser sans le savoir.
create or replace function public.projets_version() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  else
    new.id := old.id;
    new.proprietaire := old.proprietaire;
    new.version := old.version + 1;
  end if;
  new.maj := now();
  return new;
end $$;
drop trigger if exists projets_version on public.projets;
create trigger projets_version before insert or update on public.projets
  for each row execute function public.projets_version();

alter table public.projets enable row level security;
revoke all on public.projets from anon;
grant select, insert, update, delete on public.projets to authenticated;
drop policy if exists "Ses projets" on public.projets;
create policy "Ses projets" on public.projets for all to authenticated
  using (proprietaire = (select auth.uid())) with check (proprietaire = (select auth.uid()));

-- Les fichiers des projets : COMPTE/PROJET/EMPREINTE-MORCEAU, jamais modifiés, seulement ajoutés ou retirés.
insert into storage.buckets (id, name, public, file_size_limit) values ('projets', 'projets', false, 6000000)
  on conflict (id) do update set public = false, file_size_limit = 6000000;
drop policy if exists "Marquis : lire ses fichiers" on storage.objects;
create policy "Marquis : lire ses fichiers" on storage.objects for select to authenticated
  using (bucket_id = 'projets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Marquis : ajouter ses fichiers" on storage.objects;
create policy "Marquis : ajouter ses fichiers" on storage.objects for insert to authenticated
  with check (bucket_id = 'projets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Marquis : retirer ses fichiers" on storage.objects;
create policy "Marquis : retirer ses fichiers" on storage.objects for delete to authenticated
  using (bucket_id = 'projets' and (storage.foldername(name))[1] = (select auth.uid())::text);
