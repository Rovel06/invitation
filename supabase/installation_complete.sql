-- Installation complète sur un projet Supabase vide : migrations 00001 à 00006 réunies, dans l'ordre.
-- À exécuter dans SQL Editor. Si une exécution échoue, corriger puis relancer le fichier entier.

-- ===== 00001_create_rsvp_table.sql =====

-- Enable UUID extension
create extension if not exists "pgcrypto";

-- RSVP responses table
create table if not exists rsvp_responses (
  id uuid primary key default gen_random_uuid(),
  guest_name text not null,
  attending boolean not null,
  message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable RLS
alter table rsvp_responses enable row level security;

-- Anon can insert (submit RSVP)
drop policy if exists "anon_insert_rsvp" on rsvp_responses;
create policy "anon_insert_rsvp" on rsvp_responses
  for insert to anon
  with check (true);

-- Anon can select (view their own confirmation after submitting)
drop policy if exists "anon_select_rsvp" on rsvp_responses;
create policy "anon_select_rsvp" on rsvp_responses
  for select to anon
  using (true);

-- Auto-update updated_at trigger
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists rsvp_updated_at on rsvp_responses;
create trigger rsvp_updated_at
  before update on rsvp_responses
  for each row execute function update_updated_at();


-- ===== 00002_add_rsvp_fields.sql =====
alter table rsvp_responses
  add column if not exists email text,
  add column if not exists drink_preference text;


-- ===== 00003_add_rsvp_status.sql =====
alter table rsvp_responses
  add column if not exists status text;


-- ===== 00004_add_rsvp_contact_fields.sql =====
alter table rsvp_responses
  add column if not exists phone_number text,
  add column if not exists relationship text;


-- ===== 00005_create_media_bucket.sql =====
-- Espace de stockage des médias du billet (vidéo de fond de la section « Votre Réponse »).
-- Lecture publique : tous les invités voient la vidéo.
-- Écriture réservée aux comptes connectés (les mariés) : import, remplacement, suppression.
-- Pensez à désactiver les inscriptions publiques dans Supabase
-- (Authentication > Providers > Email > « Allow new users to sign up »)
-- afin que seuls les comptes créés par vous puissent modifier la vidéo.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 52428800, array['video/mp4', 'video/webm'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media_public_read" on storage.objects;
create policy "media_public_read" on storage.objects
  for select to public
  using (bucket_id = 'media');

drop policy if exists "media_auth_insert" on storage.objects;
create policy "media_auth_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media');

drop policy if exists "media_auth_update" on storage.objects;
create policy "media_auth_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'media')
  with check (bucket_id = 'media');

drop policy if exists "media_auth_delete" on storage.objects;
create policy "media_auth_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media');


-- ===== 00006_rsvp_management.sql =====
-- =====================================================================
-- Gestion complète des RSVP : unicité par e-mail, billets, envois,
-- administration sécurisée.
--
-- Principes de sécurité :
-- - Les visiteurs (anon) n'ont plus AUCUN accès direct à la table :
--   ni lecture (fuite d'e-mails et de téléphones), ni écriture.
-- - Le formulaire passe par la fonction submit_rsvp (validation serveur).
-- - Le billet se consulte via get_ticket(jeton secret) : une seule ligne,
--   champs limités.
-- - Seuls les comptes inscrits dans admin_users lisent et modifient tout.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. Doublons existants : archivés (jamais supprimés sans trace) avant
--    la contrainte d'unicité. On garde la réponse la plus récente.
-- ---------------------------------------------------------------------
create table if not exists rsvp_responses_doublons (like rsvp_responses including all);
alter table rsvp_responses_doublons drop constraint if exists rsvp_responses_doublons_pkey;
alter table rsvp_responses_doublons add column if not exists archived_at timestamptz not null default now();

with ranked as (
  select id,
         row_number() over (partition by lower(trim(email)) order by updated_at desc, created_at desc) as rn
  from rsvp_responses
  where email is not null and trim(email) <> ''
)
insert into rsvp_responses_doublons
select r.*, now() from rsvp_responses r join ranked k on k.id = r.id where k.rn > 1;

delete from rsvp_responses r using rsvp_responses_doublons d where r.id = d.id;

alter table rsvp_responses_doublons enable row level security;

-- ---------------------------------------------------------------------
-- 2. Nouvelles colonnes
-- ---------------------------------------------------------------------
alter table rsvp_responses
  add column if not exists guest_count integer not null default 1,
  add column if not exists ticket_token uuid not null default gen_random_uuid(),
  add column if not exists ticket_status text not null default 'genere',
  add column if not exists ticket_generated_at timestamptz not null default now(),
  add column if not exists email_status text not null default 'en_attente',
  add column if not exists email_error text,
  add column if not exists email_attempts integer not null default 0,
  add column if not exists email_last_attempt_at timestamptz,
  add column if not exists email_sent_at timestamptz,
  add column if not exists admin_notes text;

update rsvp_responses set email = lower(trim(email)) where email is not null;

do $$ begin
  alter table rsvp_responses add constraint rsvp_guest_count_check check (guest_count between 1 and 10);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table rsvp_responses add constraint rsvp_ticket_status_check check (ticket_status in ('genere', 'invalide'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table rsvp_responses add constraint rsvp_email_status_check
    check (email_status in ('en_attente', 'envoi_en_cours', 'envoye', 'echec'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table rsvp_responses add constraint rsvp_email_format_check
    check (email is null or email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$');
exception when duplicate_object then null; end $$;

-- Unicité de l'e-mail (insensible à la casse) : identifiant logique de l'invité
create unique index if not exists rsvp_responses_email_unique on rsvp_responses (lower(email));
create unique index if not exists rsvp_responses_ticket_token_unique on rsvp_responses (ticket_token);
create index if not exists rsvp_responses_created_at_idx on rsvp_responses (created_at desc);

-- updated_at existe déjà avec son déclencheur (migration 00001).

-- ---------------------------------------------------------------------
-- 3. Administrateurs
-- ---------------------------------------------------------------------
create table if not exists admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);
alter table admin_users enable row level security;

create or replace function is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from admin_users where user_id = auth.uid());
$$;

drop policy if exists "admin_users_self_read" on admin_users;
create policy "admin_users_self_read" on admin_users
  for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 4. Politiques RLS : fin de l'accès public, accès complet aux admins
-- ---------------------------------------------------------------------
drop policy if exists "anon_insert_rsvp" on rsvp_responses;
drop policy if exists "anon_select_rsvp" on rsvp_responses;
drop policy if exists "admin_select_rsvp" on rsvp_responses;
drop policy if exists "admin_update_rsvp" on rsvp_responses;
drop policy if exists "admin_delete_rsvp" on rsvp_responses;

create policy "admin_select_rsvp" on rsvp_responses for select to authenticated using (is_admin());
create policy "admin_update_rsvp" on rsvp_responses for update to authenticated using (is_admin()) with check (is_admin());
create policy "admin_delete_rsvp" on rsvp_responses for delete to authenticated using (is_admin());

drop policy if exists "admin_read_doublons" on rsvp_responses_doublons;
create policy "admin_read_doublons" on rsvp_responses_doublons for select to authenticated using (is_admin());

revoke all on rsvp_responses from anon;
revoke all on rsvp_responses_doublons from anon;

-- ---------------------------------------------------------------------
-- 5. Enregistrement public avec validation serveur
--    Retour : { result: 'created' | 'updated' | 'exists', token, attending }
--    p_update = false : si l'e-mail existe déjà, rien n'est modifié et
--    'exists' est renvoyé (le site propose alors la mise à jour).
-- ---------------------------------------------------------------------
create or replace function submit_rsvp(
  p_status text,
  p_guest_name text,
  p_email text,
  p_phone_number text,
  p_drink_preference text,
  p_relationship text,
  p_attending boolean,
  p_guest_count integer default 1,
  p_message text default null,
  p_update boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := trim(coalesce(p_guest_name, ''));
  v_phone text := trim(coalesce(p_phone_number, ''));
  v_drink text := trim(coalesce(p_drink_preference, ''));
  v_message text := nullif(trim(coalesce(p_message, '')), '');
  v_count integer := case when p_attending then coalesce(p_guest_count, 1) else 0 end;
  v_row rsvp_responses;
begin
  -- Validation serveur (le contrôle côté navigateur ne suffit jamais)
  if p_status is null or p_status not in ('M.', 'Mlle', 'Mme', 'M. & Mme') then
    raise exception 'Statut invalide' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Nom invalide' using errcode = '22023';
  end if;
  if v_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' or char_length(v_email) > 254 then
    raise exception 'Adresse e-mail invalide' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9+\s().-]{7,20}$' then
    raise exception 'Numéro de téléphone invalide' using errcode = '22023';
  end if;
  if char_length(v_drink) < 1 or char_length(v_drink) > 80 then
    raise exception 'Boisson invalide' using errcode = '22023';
  end if;
  if p_relationship is null or p_relationship not in (
    'Famille du marié', 'Famille de la mariée', 'Collègue du marié',
    'Collègue de la mariée', 'Ami (e) du marié', 'Ami (e) de la mariée'
  ) then
    raise exception 'Relation invalide' using errcode = '22023';
  end if;
  if p_attending is null then
    raise exception 'Réponse de présence manquante' using errcode = '22023';
  end if;
  if p_attending and (v_count < 1 or v_count > 10) then
    raise exception 'Nombre de participants invalide' using errcode = '22023';
  end if;
  if v_message is not null and char_length(v_message) > 1000 then
    raise exception 'Message trop long (1000 caractères maximum)' using errcode = '22023';
  end if;

  select * into v_row from rsvp_responses where lower(email) = v_email;

  if found and not coalesce(p_update, false) then
    return jsonb_build_object('result', 'exists');
  end if;

  if found then
    update rsvp_responses set
      status = p_status,
      guest_name = v_name,
      phone_number = v_phone,
      drink_preference = v_drink,
      relationship = p_relationship,
      attending = p_attending,
      guest_count = greatest(v_count, 1),
      message = v_message,
      ticket_status = 'genere',
      ticket_generated_at = now(),
      email_status = 'en_attente',
      email_error = null
    where id = v_row.id
    returning * into v_row;
    return jsonb_build_object('result', 'updated', 'token', v_row.ticket_token, 'attending', v_row.attending);
  end if;

  insert into rsvp_responses (
    status, guest_name, email, phone_number, drink_preference,
    relationship, attending, guest_count, message
  ) values (
    p_status, v_name, v_email, v_phone, v_drink,
    p_relationship, p_attending, greatest(v_count, 1), v_message
  )
  returning * into v_row;

  return jsonb_build_object('result', 'created', 'token', v_row.ticket_token, 'attending', v_row.attending);
exception
  when unique_violation then
    -- deux envois simultanés avec le même e-mail
    return jsonb_build_object('result', 'exists');
end;
$$;

revoke all on function submit_rsvp(text, text, text, text, text, text, boolean, integer, text, boolean) from public;
grant execute on function submit_rsvp(text, text, text, text, text, text, boolean, integer, text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Lecture du billet par son jeton secret (champs limités, pas de
--    téléphone ni d'e-mail complet)
-- ---------------------------------------------------------------------
create or replace function get_ticket(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'status', status,
    'guest_name', guest_name,
    'attending', attending,
    'guest_count', guest_count,
    'relationship', relationship,
    'ticket_status', ticket_status,
    'reference', upper(substr(replace(ticket_token::text, '-', ''), 1, 8)),
    'updated_at', updated_at
  )
  from rsvp_responses
  where ticket_token = p_token;
$$;

revoke all on function get_ticket(uuid) from public;
grant execute on function get_ticket(uuid) to anon, authenticated;

revoke all on function is_admin() from public;
grant execute on function is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- 7. Pour déclarer un administrateur (à exécuter après avoir créé son
--    compte dans Authentication > Users) :
--
--   insert into admin_users (user_id, email)
--   select id, email from auth.users where email = 'votre-adresse@exemple.com';
-- ---------------------------------------------------------------------

