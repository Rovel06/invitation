-- Installation complète sur un projet Supabase vide : migrations 00001 à 00011 réunies, dans l'ordre.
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

-- ===== 00007_rsvp_self_service.sql =====

-- =====================================================================
-- Espace invité : retrouver son inscription par e-mail, la modifier,
-- l'annuler (annulation logique) et la réactiver, avec historique.
--
-- Ce fichier peut être exécuté plusieurs fois sans risque.
--
-- Principes :
-- - Une adresse e-mail = une seule ligne, même après annulation
--   (index unique rsvp_responses_email_unique, migration 00006).
-- - L'annulation ne supprime rien : reservation_status = 'annulee',
--   cancelled_at renseigné, billet invalidé.
-- - Chaque modification, annulation ou réactivation conserve l'état
--   précédent dans rsvp_history (invité comme administrateur).
-- - Les visiteurs n'ont toujours aucun accès direct aux tables.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. État de la réservation
-- ---------------------------------------------------------------------
alter table rsvp_responses
  add column if not exists reservation_status text not null default 'confirmee',
  add column if not exists cancelled_at timestamptz;

do $$ begin
  alter table rsvp_responses add constraint rsvp_reservation_status_check
    check (reservation_status in ('confirmee', 'annulee'));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- 2. Historique des modifications et des annulations
-- ---------------------------------------------------------------------
create table if not exists rsvp_history (
  id uuid primary key default gen_random_uuid(),
  rsvp_id uuid not null references rsvp_responses (id) on delete cascade,
  action text not null check (action in ('modification', 'annulation', 'reactivation')),
  actor text not null check (actor in ('invite', 'admin')),
  -- informations telles qu'elles étaient AVANT le changement
  previous jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists rsvp_history_rsvp_idx on rsvp_history (rsvp_id, created_at desc);

alter table rsvp_history enable row level security;
drop policy if exists "admin_read_history" on rsvp_history;
create policy "admin_read_history" on rsvp_history for select to authenticated using (is_admin());
revoke all on rsvp_history from anon;

create or replace function rsvp_keep_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text;
begin
  if new.reservation_status is distinct from old.reservation_status then
    v_action := case when new.reservation_status = 'annulee' then 'annulation' else 'reactivation' end;
  elsif (new.status, new.guest_name, new.email, new.phone_number, new.drink_preference,
         new.relationship, new.attending, new.guest_count, new.message)
        is distinct from
        (old.status, old.guest_name, old.email, old.phone_number, old.drink_preference,
         old.relationship, old.attending, old.guest_count, old.message) then
    v_action := 'modification';
  else
    return new; -- changement technique (statut d'e-mail, notes) : pas d'historique
  end if;

  insert into rsvp_history (rsvp_id, action, actor, previous)
  values (
    old.id,
    v_action,
    case when auth.uid() is not null then 'admin' else 'invite' end,
    jsonb_build_object(
      'status', old.status,
      'guest_name', old.guest_name,
      'email', old.email,
      'phone_number', old.phone_number,
      'drink_preference', old.drink_preference,
      'relationship', old.relationship,
      'attending', old.attending,
      'guest_count', old.guest_count,
      'message', old.message,
      'reservation_status', old.reservation_status
    )
  );
  return new;
end;
$$;

drop trigger if exists rsvp_keep_history_trigger on rsvp_responses;
create trigger rsvp_keep_history_trigger
  after update on rsvp_responses
  for each row execute function rsvp_keep_history();

-- ---------------------------------------------------------------------
-- 3. Date limite des inscriptions (1er mai 2027 inclus, heure du Cameroun)
-- ---------------------------------------------------------------------
create or replace function rsvp_is_open()
returns boolean
language sql
stable
as $$
  select now() < timestamptz '2027-05-02 00:00:00+01';
$$;

-- ---------------------------------------------------------------------
-- 4. Retrouver une inscription par son adresse e-mail
--    Retour : null si l'adresse est inconnue, sinon les informations
--    saisies par l'invité (jamais les notes internes).
-- ---------------------------------------------------------------------
create or replace function find_rsvp(p_email text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'status', status,
    'guest_name', guest_name,
    'email', email,
    'phone_number', phone_number,
    'drink_preference', drink_preference,
    'relationship', relationship,
    'attending', attending,
    'guest_count', guest_count,
    'message', message,
    'reservation_status', reservation_status,
    'cancelled_at', cancelled_at,
    'updated_at', updated_at,
    'token', ticket_token,
    'open', rsvp_is_open()
  )
  from rsvp_responses
  where lower(email) = lower(trim(coalesce(p_email, '')));
$$;

revoke all on function find_rsvp(text) from public;
grant execute on function find_rsvp(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Enregistrement public (remplace la version de la migration 00006)
--    Retour : { result, token, attending }
--      'created'     première inscription
--      'updated'     inscription existante modifiée
--      'reactivated' inscription annulée réactivée
--      'unchanged'   aucune différence avec ce qui est enregistré
--      'exists'      adresse déjà inscrite et p_update = false : rien n'est modifié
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
  v_was_cancelled boolean;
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

  -- verrou sur la ligne : deux enregistrements simultanés se suivent au lieu de se croiser
  select * into v_row from rsvp_responses where lower(email) = v_email for update;

  if found and not coalesce(p_update, false) then
    return jsonb_build_object('result', 'exists');
  end if;

  if found then
    v_was_cancelled := v_row.reservation_status = 'annulee';

    if v_was_cancelled and not rsvp_is_open() then
      raise exception 'Les inscriptions sont closes' using errcode = '22023';
    end if;

    if not v_was_cancelled
       and (v_row.status, v_row.guest_name, v_row.phone_number, v_row.drink_preference,
            v_row.relationship, v_row.attending, v_row.guest_count, v_row.message)
           is not distinct from
           (p_status, v_name, v_phone, v_drink,
            p_relationship, p_attending, greatest(v_count, 1), v_message) then
      return jsonb_build_object('result', 'unchanged', 'token', v_row.ticket_token, 'attending', v_row.attending);
    end if;

    update rsvp_responses set
      status = p_status,
      guest_name = v_name,
      phone_number = v_phone,
      drink_preference = v_drink,
      relationship = p_relationship,
      attending = p_attending,
      guest_count = greatest(v_count, 1),
      message = v_message,
      reservation_status = 'confirmee',
      cancelled_at = null,
      ticket_status = 'genere',
      ticket_generated_at = now(),
      email_status = 'en_attente',
      email_error = null
    where id = v_row.id
    returning * into v_row;
    return jsonb_build_object(
      'result', case when v_was_cancelled then 'reactivated' else 'updated' end,
      'token', v_row.ticket_token,
      'attending', v_row.attending
    );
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
    -- deux premières inscriptions simultanées avec le même e-mail
    return jsonb_build_object('result', 'exists');
end;
$$;

revoke all on function submit_rsvp(text, text, text, text, text, text, boolean, integer, text, boolean) from public;
grant execute on function submit_rsvp(text, text, text, text, text, text, boolean, integer, text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Annulation par l'invité (annulation logique : rien n'est supprimé)
--    L'invité est identifié par son adresse ET le jeton de son billet.
--    Retour : { result: 'cancelled' | 'already' | 'not_found', cancelled_at }
-- ---------------------------------------------------------------------
create or replace function cancel_rsvp(p_email text, p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row rsvp_responses;
begin
  select * into v_row from rsvp_responses
  where lower(email) = lower(trim(coalesce(p_email, ''))) and ticket_token = p_token
  for update;

  if not found then
    return jsonb_build_object('result', 'not_found');
  end if;
  if v_row.reservation_status = 'annulee' then
    return jsonb_build_object('result', 'already', 'cancelled_at', v_row.cancelled_at);
  end if;

  update rsvp_responses set
    reservation_status = 'annulee',
    cancelled_at = now(),
    ticket_status = 'invalide'
  where id = v_row.id
  returning * into v_row;

  return jsonb_build_object('result', 'cancelled', 'cancelled_at', v_row.cancelled_at);
end;
$$;

revoke all on function cancel_rsvp(text, uuid) from public;
grant execute on function cancel_rsvp(text, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. Billet : l'état de la réservation est renvoyé avec le billet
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
    'reservation_status', reservation_status,
    'reference', upper(substr(replace(ticket_token::text, '-', ''), 1, 8)),
    'updated_at', updated_at
  )
  from rsvp_responses
  where ticket_token = p_token;
$$;

revoke all on function get_ticket(uuid) from public;
grant execute on function get_ticket(uuid) to anon, authenticated;

-- ===== 00008_capacity_notifications.sql =====

-- =====================================================================
-- Capacité maximale (150 places) et notifications automatiques.
--
-- Ce fichier peut être exécuté plusieurs fois sans risque.
--
-- Règles :
-- - Places comptées selon le statut : « M. & Mme » = 2 places, tout autre
--   statut = 1 place. La colonne guest_count est calculée par la base :
--   ni le site ni l'administration ne peuvent la fausser.
-- - Seules les réservations confirmées ET présentes occupent des places.
--   Une annulation ou une absence les libère aussitôt.
-- - Le plafond est vérifié dans la base, sous verrou : deux inscriptions
--   simultanées ne peuvent pas dépasser la capacité.
-- - Chaque inscription, modification, annulation ou réactivation faite par
--   un invité crée ses notifications (invité + organisateurs) dans
--   rsvp_notifications. La fonction send-ticket les envoie une seule fois
--   et y consigne le résultat : c'est aussi l'historique des envois.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Capacité et places par statut
-- ---------------------------------------------------------------------
create or replace function rsvp_capacity()
returns integer
language sql
immutable
as $$ select 150 $$;

create or replace function rsvp_seats(p_status text)
returns integer
language sql
immutable
as $$ select case when p_status = 'M. & Mme' then 2 else 1 end $$;

-- Mise en conformité des inscriptions existantes (sans polluer l'historique)
alter table rsvp_responses disable trigger rsvp_keep_history_trigger;
drop trigger if exists rsvp_enforce_seats_trigger on rsvp_responses;
update rsvp_responses set guest_count = rsvp_seats(status)
where guest_count is distinct from rsvp_seats(status);
alter table rsvp_responses enable trigger rsvp_keep_history_trigger;

create or replace function rsvp_enforce_seats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new integer;
  v_old integer := 0;
  v_used integer;
begin
  new.guest_count := rsvp_seats(new.status);

  v_new := case when new.attending and new.reservation_status = 'confirmee' then new.guest_count else 0 end;
  if tg_op = 'UPDATE' then
    v_old := case when old.attending and old.reservation_status = 'confirmee' then old.guest_count else 0 end;
  end if;

  -- Contrôle seulement si la réservation occupe plus de places qu'avant
  if v_new > v_old then
    -- un seul contrôle de capacité à la fois : pas de dépassement en cas de soumissions simultanées
    perform pg_advisory_xact_lock(hashtext('rsvp_capacity'));
    select coalesce(sum(guest_count), 0) into v_used
    from rsvp_responses
    where attending and reservation_status = 'confirmee' and id is distinct from new.id;

    if v_used + v_new > rsvp_capacity() then
      raise exception 'Nombre de places disponibles insuffisant : % place(s) restante(s) pour % demandée(s).',
        greatest(rsvp_capacity() - v_used, 0), v_new
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger rsvp_enforce_seats_trigger
  before insert or update on rsvp_responses
  for each row execute function rsvp_enforce_seats();

-- ---------------------------------------------------------------------
-- 2. Notifications : file d'envoi et historique
-- ---------------------------------------------------------------------
create table if not exists rsvp_notifications (
  id uuid primary key default gen_random_uuid(),
  rsvp_id uuid not null references rsvp_responses (id) on delete cascade,
  event text not null check (event in ('inscription', 'modification', 'annulation', 'reactivation', 'renvoi')),
  audience text not null check (audience in ('invite', 'organisateur')),
  -- adresse du destinataire (pour les organisateurs : renseignée à l'envoi)
  recipient text,
  subject text,
  -- informations de l'invité au moment de l'opération, et changements éventuels
  details jsonb not null default '{}'::jsonb,
  status text not null default 'en_attente' check (status in ('en_attente', 'envoi_en_cours', 'envoye', 'echec')),
  error text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  last_attempt_at timestamptz,
  sent_at timestamptz
);
create index if not exists rsvp_notifications_rsvp_idx on rsvp_notifications (rsvp_id, created_at desc);
create index if not exists rsvp_notifications_status_idx on rsvp_notifications (status);

alter table rsvp_notifications enable row level security;
drop policy if exists "admin_read_notifications" on rsvp_notifications;
create policy "admin_read_notifications" on rsvp_notifications for select to authenticated using (is_admin());
revoke all on rsvp_notifications from anon;

-- Informations de l'invité à joindre à une notification
create or replace function rsvp_snapshot(r rsvp_responses)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'status', r.status,
    'guest_name', r.guest_name,
    'email', r.email,
    'phone_number', r.phone_number,
    'drink_preference', r.drink_preference,
    'relationship', r.relationship,
    'attending', r.attending,
    'guest_count', r.guest_count,
    'message', r.message,
    'reservation_status', r.reservation_status
  );
$$;

-- Liste des changements entre deux états d'une inscription
create or replace function rsvp_changes(o rsvp_responses, n rsvp_responses)
returns jsonb
language sql
immutable
as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'before', b, 'after', a) order by ord), '[]'::jsonb)
  from (values
    (1, 'Statut', o.status, n.status),
    (2, 'Prénom et nom', o.guest_name, n.guest_name),
    (3, 'Téléphone', o.phone_number, n.phone_number),
    (4, 'Boisson souhaitée', o.drink_preference, n.drink_preference),
    (5, 'Relation avec le couple', o.relationship, n.relationship),
    (6, 'Présence', case when o.attending then 'Présent(e)' else 'Absent(e)' end,
                    case when n.attending then 'Présent(e)' else 'Absent(e)' end),
    (7, 'Places réservées', case when o.attending then o.guest_count::text else '0' end,
                            case when n.attending then n.guest_count::text else '0' end),
    (8, 'Message', o.message, n.message)
  ) as t(ord, label, b, a)
  where b is distinct from a;
$$;

-- Crée les deux notifications (invité et organisateurs) d'une opération
create or replace function rsvp_notify(r rsvp_responses, p_event text, p_changes jsonb default '[]'::jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into rsvp_notifications (rsvp_id, event, audience, recipient, details)
  select r.id, p_event, a.audience, case when a.audience = 'invite' then r.email end,
         jsonb_build_object('guest', rsvp_snapshot(r), 'changes', coalesce(p_changes, '[]'::jsonb), 'at', now())
  from (values ('invite'), ('organisateur')) as a(audience);
$$;

revoke all on function rsvp_notify(rsvp_responses, text, jsonb) from public, anon, authenticated;
revoke all on function rsvp_enforce_seats() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Enregistrement public (remplace la version de la migration 00007)
--    Les places sont calculées par la base : p_guest_count est ignoré
--    (conservé pour ne pas casser les appels existants).
--    Retour inchangé : { result, token, attending }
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
  v_row rsvp_responses;
  v_old rsvp_responses;
  v_was_cancelled boolean;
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
  if v_message is not null and char_length(v_message) > 1000 then
    raise exception 'Message trop long (1000 caractères maximum)' using errcode = '22023';
  end if;

  -- verrou sur la ligne : deux enregistrements simultanés se suivent au lieu de se croiser
  select * into v_row from rsvp_responses where lower(email) = v_email for update;

  if found and not coalesce(p_update, false) then
    return jsonb_build_object('result', 'exists');
  end if;

  if found then
    v_old := v_row;
    v_was_cancelled := v_row.reservation_status = 'annulee';

    if v_was_cancelled and not rsvp_is_open() then
      raise exception 'Les inscriptions sont closes' using errcode = '22023';
    end if;

    if not v_was_cancelled
       and (v_row.status, v_row.guest_name, v_row.phone_number, v_row.drink_preference,
            v_row.relationship, v_row.attending, v_row.message)
           is not distinct from
           (p_status, v_name, v_phone, v_drink, p_relationship, p_attending, v_message) then
      return jsonb_build_object('result', 'unchanged', 'token', v_row.ticket_token, 'attending', v_row.attending);
    end if;

    -- le déclencheur rsvp_enforce_seats recalcule les places et vérifie la capacité
    update rsvp_responses set
      status = p_status,
      guest_name = v_name,
      phone_number = v_phone,
      drink_preference = v_drink,
      relationship = p_relationship,
      attending = p_attending,
      message = v_message,
      reservation_status = 'confirmee',
      cancelled_at = null,
      ticket_status = 'genere',
      ticket_generated_at = now(),
      email_status = 'en_attente',
      email_error = null
    where id = v_row.id
    returning * into v_row;

    perform rsvp_notify(
      v_row,
      case when v_was_cancelled then 'reactivation' else 'modification' end,
      rsvp_changes(v_old, v_row)
    );
    return jsonb_build_object(
      'result', case when v_was_cancelled then 'reactivated' else 'updated' end,
      'token', v_row.ticket_token,
      'attending', v_row.attending
    );
  end if;

  insert into rsvp_responses (
    status, guest_name, email, phone_number, drink_preference,
    relationship, attending, message
  ) values (
    p_status, v_name, v_email, v_phone, v_drink,
    p_relationship, p_attending, v_message
  )
  returning * into v_row;

  perform rsvp_notify(v_row, 'inscription');
  return jsonb_build_object('result', 'created', 'token', v_row.ticket_token, 'attending', v_row.attending);
exception
  when unique_violation then
    -- deux premières inscriptions simultanées avec le même e-mail
    return jsonb_build_object('result', 'exists');
end;
$$;

revoke all on function submit_rsvp(text, text, text, text, text, text, boolean, integer, text, boolean) from public;
grant execute on function submit_rsvp(text, text, text, text, text, text, boolean, integer, text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Annulation par l'invité : une seule notification par annulation
--    (un second appel renvoie 'already' et ne crée rien)
-- ---------------------------------------------------------------------
create or replace function cancel_rsvp(p_email text, p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row rsvp_responses;
begin
  select * into v_row from rsvp_responses
  where lower(email) = lower(trim(coalesce(p_email, ''))) and ticket_token = p_token
  for update;

  if not found then
    return jsonb_build_object('result', 'not_found');
  end if;
  if v_row.reservation_status = 'annulee' then
    return jsonb_build_object('result', 'already', 'cancelled_at', v_row.cancelled_at);
  end if;

  update rsvp_responses set
    reservation_status = 'annulee',
    cancelled_at = now(),
    ticket_status = 'invalide'
  where id = v_row.id
  returning * into v_row;

  perform rsvp_notify(v_row, 'annulation');
  return jsonb_build_object('result', 'cancelled', 'cancelled_at', v_row.cancelled_at);
end;
$$;

revoke all on function cancel_rsvp(text, uuid) from public;
grant execute on function cancel_rsvp(text, uuid) to anon, authenticated;


-- ===== 00009_seating_plan.sql =====

-- =====================================================================
-- Plan de salle : tables, sièges et placement des invités.
--
-- Ce fichier peut être exécuté plusieurs fois sans risque.
-- Il ne modifie ni le formulaire RSVP ni l'envoi des billets : il ajoute
-- trois tables, des fonctions réservées à l'administration et deux
-- déclencheurs qui libèrent les sièges quand une réservation change.
--
-- Règles :
-- - La somme des sièges de toutes les tables ne dépasse pas la capacité
--   de l'événement (rsvp_capacity() = 150).
-- - Un siège ne peut être attribué qu'à une réservation confirmée et
--   présente. « M. & Mme » reçoit deux sièges à la même table, tout
--   autre statut un seul (rsvp_seats).
-- - Un siège n'a qu'un occupant : contrainte d'unicité (table, siège),
--   en plus des contrôles faits sous verrou dans les fonctions.
-- - Annulation, absence ou suppression d'une réservation : ses sièges
--   sont libérés automatiquement. Couple devenu personne seule : le
--   siège en trop est libéré. Personne seule devenue couple : le siège
--   est conservé et l'administration doit en attribuer un second.
-- - Chaque changement est consigné dans seating_history.
-- - Lecture réservée aux administrateurs (RLS) ; aucune écriture directe :
--   tout passe par les fonctions seating_*.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table if not exists seating_tables (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  capacity integer not null check (capacity between 1 and 24),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists seating_tables_name_key on seating_tables (lower(btrim(name)));

create table if not exists seating_assignments (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references seating_tables(id) on delete restrict,
  seat_number integer not null check (seat_number >= 1),
  rsvp_id uuid not null references rsvp_responses(id) on delete cascade,
  created_at timestamptz not null default now(),
  -- un siège, un seul occupant
  constraint seating_assignments_seat_key unique (table_id, seat_number)
);
create index if not exists seating_assignments_rsvp_idx on seating_assignments (rsvp_id);

-- Historique : pas de clé étrangère, il survit à la suppression d'une table ou d'une inscription
create table if not exists seating_history (
  id uuid primary key default gen_random_uuid(),
  rsvp_id uuid,
  guest_name text not null,
  action text not null check (action in ('attribution', 'deplacement', 'retrait', 'liberation')),
  reason text,
  from_table text,
  from_seats integer[],
  to_table text,
  to_seats integer[],
  actor text not null default 'admin' check (actor in ('admin', 'systeme')),
  created_at timestamptz not null default now()
);
create index if not exists seating_history_created_idx on seating_history (created_at desc);

alter table seating_tables enable row level security;
alter table seating_assignments enable row level security;
alter table seating_history enable row level security;

drop policy if exists "admin_read_seating_tables" on seating_tables;
create policy "admin_read_seating_tables" on seating_tables for select to authenticated using (is_admin());
drop policy if exists "admin_read_seating_assignments" on seating_assignments;
create policy "admin_read_seating_assignments" on seating_assignments for select to authenticated using (is_admin());
drop policy if exists "admin_read_seating_history" on seating_history;
create policy "admin_read_seating_history" on seating_history for select to authenticated using (is_admin());

revoke all on seating_tables, seating_assignments, seating_history from anon;
revoke insert, update, delete, truncate on seating_tables, seating_assignments, seating_history from authenticated;
grant select on seating_tables, seating_assignments, seating_history to authenticated;

-- ---------------------------------------------------------------------
-- 2. Outils internes
-- ---------------------------------------------------------------------
create or replace function seating_guard()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Accès réservé à l''administration.' using errcode = '42501';
  end if;
  -- une seule opération de placement à la fois : pas de double attribution
  perform pg_advisory_xact_lock(hashtext('seating_plan'));
end;
$$;

create or replace function seating_log(
  p_rsvp rsvp_responses, p_action text, p_reason text,
  p_from_table text, p_from_seats integer[], p_to_table text, p_to_seats integer[], p_actor text
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into seating_history (rsvp_id, guest_name, action, reason, from_table, from_seats, to_table, to_seats, actor)
  values (p_rsvp.id, btrim(coalesce(p_rsvp.status, '') || ' ' || p_rsvp.guest_name), p_action, p_reason,
          p_from_table, p_from_seats, p_to_table, p_to_seats, p_actor);
$$;

-- ---------------------------------------------------------------------
-- 3. Tables : création, modification, suppression
-- ---------------------------------------------------------------------
create or replace function seating_save_table(p_id uuid, p_name text, p_capacity integer)
returns seating_tables
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_other integer;
  v_max_seat integer;
  v_row seating_tables;
begin
  perform seating_guard();

  if v_name = '' or length(v_name) > 40 then
    raise exception 'Le nom de la table est obligatoire (40 caractères au plus).' using errcode = 'P0001';
  end if;
  if p_capacity is null or p_capacity < 1 or p_capacity > 24 then
    raise exception 'Une table compte entre 1 et 24 sièges.' using errcode = 'P0001';
  end if;
  if exists (select 1 from seating_tables where lower(btrim(name)) = lower(v_name) and id is distinct from p_id) then
    raise exception 'Une table porte déjà ce nom.' using errcode = 'P0001';
  end if;

  select coalesce(sum(capacity), 0) into v_other from seating_tables where id is distinct from p_id;
  if v_other + p_capacity > rsvp_capacity() then
    raise exception 'Capacité de la salle dépassée : il reste % siège(s) à répartir sur %.',
      greatest(rsvp_capacity() - v_other, 0), rsvp_capacity() using errcode = 'P0001';
  end if;

  if p_id is null then
    insert into seating_tables (name, capacity) values (v_name, p_capacity) returning * into v_row;
  else
    select max(seat_number) into v_max_seat from seating_assignments where table_id = p_id;
    if v_max_seat is not null and v_max_seat > p_capacity then
      raise exception 'Le siège % est occupé : déplacez d''abord les invités placés au-delà du siège %.',
        v_max_seat, p_capacity using errcode = 'P0001';
    end if;
    update seating_tables set name = v_name, capacity = p_capacity, updated_at = now()
    where id = p_id returning * into v_row;
    if not found then
      raise exception 'Table introuvable.' using errcode = 'P0001';
    end if;
  end if;
  return v_row;
end;
$$;

-- p_release = false : refuse si la table a des sièges attribués.
-- p_release = true  : retire d'abord les invités (ils redeviennent « sans siège »), puis supprime.
create or replace function seating_delete_table(p_id uuid, p_release boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table seating_tables;
  v_released integer := 0;
  g record;
  v_rsvp rsvp_responses;
begin
  perform seating_guard();
  select * into v_table from seating_tables where id = p_id;
  if not found then
    raise exception 'Table introuvable.' using errcode = 'P0001';
  end if;

  select count(distinct rsvp_id) into v_released from seating_assignments where table_id = p_id;
  if v_released > 0 and not coalesce(p_release, false) then
    raise exception 'Cette table contient des sièges attribués : déplacez ou retirez d''abord ses invités.' using errcode = 'P0001';
  end if;

  for g in
    select rsvp_id, array_agg(seat_number order by seat_number) as seats
    from seating_assignments where table_id = p_id group by rsvp_id
  loop
    select * into v_rsvp from rsvp_responses where id = g.rsvp_id;
    perform seating_log(v_rsvp, 'retrait', 'Table supprimée', v_table.name, g.seats, null, null, 'admin');
  end loop;
  delete from seating_assignments where table_id = p_id;
  delete from seating_tables where id = p_id;
  return jsonb_build_object('result', 'deleted', 'released', v_released);
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Attribution, déplacement et retrait d'un invité
-- ---------------------------------------------------------------------
create or replace function seating_assign(p_rsvp_id uuid, p_table_id uuid, p_seats integer[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rsvp rsvp_responses;
  v_table seating_tables;
  v_need integer;
  v_seats integer[];
  v_taken integer;
  v_old_table text;
  v_old_table_id uuid;
  v_old_seats integer[];
begin
  perform seating_guard();

  select * into v_rsvp from rsvp_responses where id = p_rsvp_id;
  if not found then
    raise exception 'Invité introuvable.' using errcode = 'P0001';
  end if;
  if not (v_rsvp.attending and v_rsvp.reservation_status = 'confirmee') then
    raise exception 'Seules les réservations confirmées peuvent recevoir un siège.' using errcode = 'P0001';
  end if;

  select * into v_table from seating_tables where id = p_table_id;
  if not found then
    raise exception 'Table introuvable.' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(s order by s), '{}') into v_seats from (select distinct unnest(p_seats) as s) d where s is not null;
  v_need := rsvp_seats(v_rsvp.status);
  if cardinality(v_seats) <> v_need then
    if v_need = 2 then
      raise exception 'Un couple (M. & Mme) doit recevoir deux sièges à la même table.' using errcode = 'P0001';
    end if;
    raise exception 'Cet invité occupe un seul siège.' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(v_seats) s where s < 1 or s > v_table.capacity) then
    raise exception 'Siège inexistant : la table « % » compte % siège(s).', v_table.name, v_table.capacity using errcode = 'P0001';
  end if;

  select min(seat_number) into v_taken from seating_assignments
  where table_id = p_table_id and seat_number = any (v_seats) and rsvp_id <> p_rsvp_id;
  if v_taken is not null then
    raise exception 'Le siège % de la table « % » est déjà attribué.', v_taken, v_table.name using errcode = 'P0001';
  end if;

  -- placement actuel (une seule table par invité)
  select t.name, t.id, array_agg(a.seat_number order by a.seat_number)
  into v_old_table, v_old_table_id, v_old_seats
  from seating_assignments a join seating_tables t on t.id = a.table_id
  where a.rsvp_id = p_rsvp_id group by t.id, t.name limit 1;

  if v_old_table_id = p_table_id and v_old_seats = v_seats then
    return jsonb_build_object('result', 'unchanged');
  end if;

  delete from seating_assignments where rsvp_id = p_rsvp_id;
  insert into seating_assignments (table_id, seat_number, rsvp_id)
  select p_table_id, s, p_rsvp_id from unnest(v_seats) s;

  perform seating_log(v_rsvp, case when v_old_seats is null then 'attribution' else 'deplacement' end, null,
                      v_old_table, v_old_seats, v_table.name, v_seats, 'admin');
  return jsonb_build_object('result', case when v_old_seats is null then 'assigned' else 'moved' end);
exception
  when unique_violation then
    raise exception 'Ce siège vient d''être attribué à un autre invité.' using errcode = 'P0001';
end;
$$;

create or replace function seating_unassign(p_rsvp_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rsvp rsvp_responses;
  v_old_table text;
  v_old_seats integer[];
begin
  perform seating_guard();
  select * into v_rsvp from rsvp_responses where id = p_rsvp_id;
  if not found then
    raise exception 'Invité introuvable.' using errcode = 'P0001';
  end if;

  select t.name, array_agg(a.seat_number order by a.seat_number) into v_old_table, v_old_seats
  from seating_assignments a join seating_tables t on t.id = a.table_id
  where a.rsvp_id = p_rsvp_id group by t.id, t.name limit 1;
  if v_old_seats is null then
    return jsonb_build_object('result', 'none');
  end if;

  delete from seating_assignments where rsvp_id = p_rsvp_id;
  perform seating_log(v_rsvp, 'retrait', null, v_old_table, v_old_seats, null, null, 'admin');
  return jsonb_build_object('result', 'removed');
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Synchronisation avec les réservations
-- ---------------------------------------------------------------------
create or replace function seating_sync_rsvp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row rsvp_responses;
  v_need integer := 0;
  v_table text;
  v_seats integer[];
  v_drop integer[];
  v_reason text;
begin
  if tg_op = 'DELETE' then
    v_row := old;
    v_reason := 'Inscription supprimée';
  else
    v_row := new;
    if new.attending and new.reservation_status = 'confirmee' then
      v_need := rsvp_seats(new.status);
      v_reason := 'Statut modifié : un seul siège nécessaire';
    elsif new.reservation_status = 'annulee' then
      v_reason := 'Réservation annulée';
    else
      v_reason := 'Invité absent';
    end if;
  end if;

  select t.name, array_agg(a.seat_number order by a.seat_number) into v_table, v_seats
  from seating_assignments a join seating_tables t on t.id = a.table_id
  where a.rsvp_id = v_row.id group by t.id, t.name limit 1;

  -- rien à libérer : aucun siège, ou pas plus de sièges que nécessaire
  if v_seats is null or cardinality(v_seats) <= v_need then
    return coalesce(new, old);
  end if;

  v_drop := v_seats[v_need + 1 : cardinality(v_seats)];
  perform seating_log(v_row, 'liberation', v_reason, v_table, v_drop, null, null, 'systeme');
  if tg_op <> 'DELETE' then
    delete from seating_assignments where rsvp_id = v_row.id and seat_number = any (v_drop);
  end if; -- suppression : les sièges partent avec l'inscription (on delete cascade)
  return coalesce(new, old);
end;
$$;

drop trigger if exists seating_sync_rsvp_update on rsvp_responses;
create trigger seating_sync_rsvp_update
  after update of status, attending, reservation_status on rsvp_responses
  for each row execute function seating_sync_rsvp();

drop trigger if exists seating_sync_rsvp_delete on rsvp_responses;
create trigger seating_sync_rsvp_delete
  before delete on rsvp_responses
  for each row execute function seating_sync_rsvp();

-- ---------------------------------------------------------------------
-- 6. Droits d'exécution
-- ---------------------------------------------------------------------
revoke all on function seating_guard() from public, anon, authenticated;
revoke all on function seating_log(rsvp_responses, text, text, text, integer[], text, integer[], text) from public, anon, authenticated;
revoke all on function seating_sync_rsvp() from public, anon, authenticated;

revoke all on function seating_save_table(uuid, text, integer) from public, anon;
revoke all on function seating_delete_table(uuid, boolean) from public, anon;
revoke all on function seating_assign(uuid, uuid, integer[]) from public, anon;
revoke all on function seating_unassign(uuid) from public, anon;
grant execute on function seating_save_table(uuid, text, integer) to authenticated;
grant execute on function seating_delete_table(uuid, boolean) to authenticated;
grant execute on function seating_assign(uuid, uuid, integer[]) to authenticated;
grant execute on function seating_unassign(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 7. Temps réel : l'administration voit les changements de placement
--    sans recharger la page (les lignes restent filtrées par la RLS)
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['seating_tables', 'seating_assignments'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;


-- ===== 00010_ticket_after_seating.sql =====

-- =====================================================================
-- Billet envoyé après l'attribution des sièges.
--
-- Ce fichier peut être exécuté plusieurs fois sans risque.
-- À exécuter après 00009_seating_plan.sql.
--
-- Nouveau déroulement :
-- 1. L'invité répond : l'inscription est enregistrée et seuls les
--    organisateurs sont prévenus. Aucun billet n'est envoyé à l'invité.
-- 2. L'administrateur attribue les sièges (un siège, ou deux pour
--    « M. & Mme ») : dès que le placement complet est enregistré, la base
--    met en file l'envoi du billet avec la table et les sièges.
-- 3. Si le placement change, un billet actualisé est mis en file et les
--    envois devenus sans objet sont marqués « annule » (jamais envoyés).
--
-- La fonction send-ticket envoie ces notifications. Elle relit le
-- placement réel au moment de l'envoi : le billet correspond toujours aux
-- sièges effectivement attribués.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Nouveaux événements et nouvel état des notifications
--    placement   : premier billet après attribution des sièges
--    replacement : billet actualisé après un changement de placement
--    annule      : envoi devenu sans objet (jamais parti)
-- ---------------------------------------------------------------------
alter table rsvp_notifications drop constraint if exists rsvp_notifications_event_check;
alter table rsvp_notifications add constraint rsvp_notifications_event_check
  check (event in ('inscription', 'modification', 'annulation', 'reactivation', 'renvoi', 'placement', 'replacement'));

alter table rsvp_notifications drop constraint if exists rsvp_notifications_status_check;
alter table rsvp_notifications add constraint rsvp_notifications_status_check
  check (status in ('en_attente', 'envoi_en_cours', 'envoye', 'echec', 'annule'));

-- ---------------------------------------------------------------------
-- 2. Inscription : seuls les organisateurs sont prévenus.
--    Modification, annulation et réactivation : inchangées (l'invité
--    reçoit toujours sa confirmation, sans billet).
-- ---------------------------------------------------------------------
create or replace function rsvp_notify(r rsvp_responses, p_event text, p_changes jsonb default '[]'::jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into rsvp_notifications (rsvp_id, event, audience, recipient, details)
  select r.id, p_event, a.audience, case when a.audience = 'invite' then r.email end,
         jsonb_build_object('guest', rsvp_snapshot(r), 'changes', coalesce(p_changes, '[]'::jsonb), 'at', now())
  from (values ('invite'), ('organisateur')) as a(audience)
  where not (p_event = 'inscription' and a.audience = 'invite');
$$;

-- Billets de l'ancien déroulement encore en attente : ils ne partiront plus à l'inscription
update rsvp_notifications
set status = 'annule', error = 'Billet désormais envoyé après l''attribution des sièges'
where audience = 'invite' and event = 'inscription' and status in ('en_attente', 'echec');

-- ---------------------------------------------------------------------
-- 3. File d'envoi du billet
-- ---------------------------------------------------------------------
-- Annule les billets pas encore partis d'une inscription (placement retiré ou remplacé)
create or replace function seating_ticket_clear(p_rsvp_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update rsvp_notifications
  set status = 'annule', error = 'Placement modifié avant l''envoi'
  where rsvp_id = p_rsvp_id and audience = 'invite'
    and event in ('placement', 'replacement', 'renvoi')
    and status in ('en_attente', 'echec');

  update rsvp_responses set email_status = 'en_attente', email_error = null
  where id = p_rsvp_id and email_status is distinct from 'en_attente';
$$;

-- Met en file le billet correspondant au placement complet qui vient d'être enregistré
create or replace function seating_ticket_queue(p_rsvp rsvp_responses, p_table text, p_seats integer[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event text;
begin
  perform seating_ticket_clear(p_rsvp.id);
  -- un billet avec placement est-il déjà parti ? alors celui-ci est une mise à jour
  v_event := case when exists (
    select 1 from rsvp_notifications
    where rsvp_id = p_rsvp.id and audience = 'invite' and status = 'envoye'
      and event in ('placement', 'replacement', 'renvoi') and details ? 'placement'
  ) then 'replacement' else 'placement' end;

  insert into rsvp_notifications (rsvp_id, event, audience, recipient, details)
  values (p_rsvp.id, v_event, 'invite', p_rsvp.email,
          jsonb_build_object('guest', rsvp_snapshot(p_rsvp), 'changes', '[]'::jsonb, 'at', now(),
                             'placement', jsonb_build_object('table', p_table, 'seats', to_jsonb(p_seats))));
end;
$$;

revoke all on function seating_ticket_clear(uuid) from public, anon, authenticated;
revoke all on function seating_ticket_queue(rsvp_responses, text, integer[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Fonctions de placement (migration 00009) : elles alimentent
--    maintenant la file d'envoi du billet. Le reste est inchangé.
-- ---------------------------------------------------------------------
create or replace function seating_delete_table(p_id uuid, p_release boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table seating_tables;
  v_released integer := 0;
  g record;
  v_rsvp rsvp_responses;
begin
  perform seating_guard();
  select * into v_table from seating_tables where id = p_id;
  if not found then
    raise exception 'Table introuvable.' using errcode = 'P0001';
  end if;

  select count(distinct rsvp_id) into v_released from seating_assignments where table_id = p_id;
  if v_released > 0 and not coalesce(p_release, false) then
    raise exception 'Cette table contient des sièges attribués : déplacez ou retirez d''abord ses invités.' using errcode = 'P0001';
  end if;

  for g in
    select rsvp_id, array_agg(seat_number order by seat_number) as seats
    from seating_assignments where table_id = p_id group by rsvp_id
  loop
    select * into v_rsvp from rsvp_responses where id = g.rsvp_id;
    perform seating_log(v_rsvp, 'retrait', 'Table supprimée', v_table.name, g.seats, null, null, 'admin');
    perform seating_ticket_clear(g.rsvp_id);
  end loop;
  delete from seating_assignments where table_id = p_id;
  delete from seating_tables where id = p_id;
  return jsonb_build_object('result', 'deleted', 'released', v_released);
end;
$$;

create or replace function seating_assign(p_rsvp_id uuid, p_table_id uuid, p_seats integer[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rsvp rsvp_responses;
  v_table seating_tables;
  v_need integer;
  v_seats integer[];
  v_taken integer;
  v_old_table text;
  v_old_table_id uuid;
  v_old_seats integer[];
begin
  perform seating_guard();

  select * into v_rsvp from rsvp_responses where id = p_rsvp_id;
  if not found then
    raise exception 'Invité introuvable.' using errcode = 'P0001';
  end if;
  if not (v_rsvp.attending and v_rsvp.reservation_status = 'confirmee') then
    raise exception 'Seules les réservations confirmées peuvent recevoir un siège.' using errcode = 'P0001';
  end if;

  select * into v_table from seating_tables where id = p_table_id;
  if not found then
    raise exception 'Table introuvable.' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(s order by s), '{}') into v_seats from (select distinct unnest(p_seats) as s) d where s is not null;
  v_need := rsvp_seats(v_rsvp.status);
  if cardinality(v_seats) <> v_need then
    if v_need = 2 then
      raise exception 'Un couple (M. & Mme) doit recevoir deux sièges à la même table.' using errcode = 'P0001';
    end if;
    raise exception 'Cet invité occupe un seul siège.' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(v_seats) s where s < 1 or s > v_table.capacity) then
    raise exception 'Siège inexistant : la table « % » compte % siège(s).', v_table.name, v_table.capacity using errcode = 'P0001';
  end if;

  select min(seat_number) into v_taken from seating_assignments
  where table_id = p_table_id and seat_number = any (v_seats) and rsvp_id <> p_rsvp_id;
  if v_taken is not null then
    raise exception 'Le siège % de la table « % » est déjà attribué.', v_taken, v_table.name using errcode = 'P0001';
  end if;

  -- placement actuel (une seule table par invité)
  select t.name, t.id, array_agg(a.seat_number order by a.seat_number)
  into v_old_table, v_old_table_id, v_old_seats
  from seating_assignments a join seating_tables t on t.id = a.table_id
  where a.rsvp_id = p_rsvp_id group by t.id, t.name limit 1;

  if v_old_table_id = p_table_id and v_old_seats = v_seats then
    return jsonb_build_object('result', 'unchanged');
  end if;

  delete from seating_assignments where rsvp_id = p_rsvp_id;
  insert into seating_assignments (table_id, seat_number, rsvp_id)
  select p_table_id, s, p_rsvp_id from unnest(v_seats) s;

  perform seating_log(v_rsvp, case when v_old_seats is null then 'attribution' else 'deplacement' end, null,
                      v_old_table, v_old_seats, v_table.name, v_seats, 'admin');
  -- placement complet et enregistré : le billet (table et sièges) est mis en file d'envoi
  perform seating_ticket_queue(v_rsvp, v_table.name, v_seats);
  return jsonb_build_object('result', case when v_old_seats is null then 'assigned' else 'moved' end);
exception
  when unique_violation then
    raise exception 'Ce siège vient d''être attribué à un autre invité.' using errcode = 'P0001';
end;
$$;

create or replace function seating_unassign(p_rsvp_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rsvp rsvp_responses;
  v_old_table text;
  v_old_seats integer[];
begin
  perform seating_guard();
  select * into v_rsvp from rsvp_responses where id = p_rsvp_id;
  if not found then
    raise exception 'Invité introuvable.' using errcode = 'P0001';
  end if;

  select t.name, array_agg(a.seat_number order by a.seat_number) into v_old_table, v_old_seats
  from seating_assignments a join seating_tables t on t.id = a.table_id
  where a.rsvp_id = p_rsvp_id group by t.id, t.name limit 1;
  if v_old_seats is null then
    return jsonb_build_object('result', 'none');
  end if;

  delete from seating_assignments where rsvp_id = p_rsvp_id;
  perform seating_log(v_rsvp, 'retrait', null, v_old_table, v_old_seats, null, null, 'admin');
  perform seating_ticket_clear(p_rsvp_id);
  return jsonb_build_object('result', 'removed');
end;
$$;

create or replace function seating_sync_rsvp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row rsvp_responses;
  v_need integer := 0;
  v_table text;
  v_seats integer[];
  v_drop integer[];
  v_reason text;
begin
  if tg_op = 'DELETE' then
    v_row := old;
    v_reason := 'Inscription supprimée';
  else
    v_row := new;
    if new.attending and new.reservation_status = 'confirmee' then
      v_need := rsvp_seats(new.status);
      v_reason := 'Statut modifié : un seul siège nécessaire';
    elsif new.reservation_status = 'annulee' then
      v_reason := 'Réservation annulée';
    else
      v_reason := 'Invité absent';
    end if;
  end if;

  select t.name, array_agg(a.seat_number order by a.seat_number) into v_table, v_seats
  from seating_assignments a join seating_tables t on t.id = a.table_id
  where a.rsvp_id = v_row.id group by t.id, t.name limit 1;

  -- rien à libérer : aucun siège, ou pas plus de sièges que nécessaire
  if v_seats is null or cardinality(v_seats) <= v_need then
    return coalesce(new, old);
  end if;

  v_drop := v_seats[v_need + 1 : cardinality(v_seats)];
  perform seating_log(v_row, 'liberation', v_reason, v_table, v_drop, null, null, 'systeme');
  if tg_op <> 'DELETE' then
    delete from seating_assignments where rsvp_id = v_row.id and seat_number = any (v_drop);
    if v_need > 0 then
      -- couple devenu personne seule : il reste un siège, le billet est à actualiser
      perform seating_ticket_queue(v_row, v_table, v_seats[1 : v_need]);
    else
      perform seating_ticket_clear(v_row.id);
    end if;
  end if; -- suppression : les sièges partent avec l'inscription (on delete cascade)
  return coalesce(new, old);
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Billet : la table et les sièges sont renvoyés quand le placement
--    est complet (placement = null sinon : billet en préparation)
-- ---------------------------------------------------------------------
create or replace function get_ticket(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'status', r.status,
    'guest_name', r.guest_name,
    'attending', r.attending,
    'guest_count', r.guest_count,
    'relationship', r.relationship,
    'ticket_status', r.ticket_status,
    'reservation_status', r.reservation_status,
    'reference', upper(substr(replace(r.ticket_token::text, '-', ''), 1, 8)),
    'updated_at', r.updated_at,
    'placement', (
      select jsonb_build_object('table', t.name, 'seats', jsonb_agg(a.seat_number order by a.seat_number))
      from seating_assignments a join seating_tables t on t.id = a.table_id
      where a.rsvp_id = r.id and r.attending and r.reservation_status = 'confirmee'
      group by t.id, t.name
      having count(*) = rsvp_seats(r.status)
      limit 1
    )
  )
  from rsvp_responses r
  where r.ticket_token = p_token;
$$;

revoke all on function get_ticket(uuid) from public;
grant execute on function get_ticket(uuid) to anon, authenticated;


-- ===== 00011_couple_drinks.sql =====

-- =====================================================================
-- Boisson souhaitée : deux choix pour un couple « M. & Mme ».
--
-- Ce fichier peut être exécuté plusieurs fois sans risque.
-- À exécuter après 00010_ticket_after_seating.sql.
--
-- - Le champ existant drink_preference reste la boisson de l'invité
--   (ou de la première personne d'un couple) : aucune donnée n'est modifiée.
-- - Une colonne drink_preference_2 reçoit la boisson de la seconde
--   personne d'un couple. Elle est vidée dès que le statut ne désigne
--   plus un couple.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Colonne de la seconde boisson
-- ---------------------------------------------------------------------
alter table rsvp_responses add column if not exists drink_preference_2 text;

-- Une personne seule n'a qu'une boisson : la seconde n'est conservée que pour
-- « M. & Mme », quelle que soit l'origine de la modification (invité ou administration)
create or replace function rsvp_single_drink()
returns trigger
language plpgsql
as $$
begin
  if new.status is distinct from 'M. & Mme' then
    new.drink_preference_2 := null;
  else
    new.drink_preference_2 := nullif(left(trim(coalesce(new.drink_preference_2, '')), 80), '');
  end if;
  return new;
end;
$$;

drop trigger if exists rsvp_single_drink_trigger on rsvp_responses;
create trigger rsvp_single_drink_trigger
  before insert or update on rsvp_responses
  for each row execute function rsvp_single_drink();

-- ---------------------------------------------------------------------
-- 2. Historique, recherche, notifications : la seconde boisson suit la première
-- ---------------------------------------------------------------------
create or replace function rsvp_keep_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text;
begin
  if new.reservation_status is distinct from old.reservation_status then
    v_action := case when new.reservation_status = 'annulee' then 'annulation' else 'reactivation' end;
  elsif (new.status, new.guest_name, new.email, new.phone_number, new.drink_preference, new.drink_preference_2,
         new.relationship, new.attending, new.guest_count, new.message)
        is distinct from
        (old.status, old.guest_name, old.email, old.phone_number, old.drink_preference, old.drink_preference_2,
         old.relationship, old.attending, old.guest_count, old.message) then
    v_action := 'modification';
  else
    return new; -- changement technique (statut d'e-mail, notes) : pas d'historique
  end if;

  insert into rsvp_history (rsvp_id, action, actor, previous)
  values (
    old.id,
    v_action,
    case when auth.uid() is not null then 'admin' else 'invite' end,
    jsonb_build_object(
      'status', old.status,
      'guest_name', old.guest_name,
      'email', old.email,
      'phone_number', old.phone_number,
      'drink_preference', old.drink_preference,
      'drink_preference_2', old.drink_preference_2,
      'relationship', old.relationship,
      'attending', old.attending,
      'guest_count', old.guest_count,
      'message', old.message,
      'reservation_status', old.reservation_status
    )
  );
  return new;
end;
$$;

create or replace function find_rsvp(p_email text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'status', status,
    'guest_name', guest_name,
    'email', email,
    'phone_number', phone_number,
    'drink_preference', drink_preference,
    'drink_preference_2', drink_preference_2,
    'relationship', relationship,
    'attending', attending,
    'guest_count', guest_count,
    'message', message,
    'reservation_status', reservation_status,
    'cancelled_at', cancelled_at,
    'updated_at', updated_at,
    'token', ticket_token,
    'open', rsvp_is_open()
  )
  from rsvp_responses
  where lower(email) = lower(trim(coalesce(p_email, '')));
$$;

create or replace function rsvp_snapshot(r rsvp_responses)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'status', r.status,
    'guest_name', r.guest_name,
    'email', r.email,
    'phone_number', r.phone_number,
    'drink_preference', r.drink_preference,
    'drink_preference_2', r.drink_preference_2,
    'relationship', r.relationship,
    'attending', r.attending,
    'guest_count', r.guest_count,
    'message', r.message,
    'reservation_status', r.reservation_status
  );
$$;

create or replace function rsvp_changes(o rsvp_responses, n rsvp_responses)
returns jsonb
language sql
immutable
as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'before', b, 'after', a) order by ord), '[]'::jsonb)
  from (values
    (1, 'Statut', o.status, n.status),
    (2, 'Prénom et nom', o.guest_name, n.guest_name),
    (3, 'Téléphone', o.phone_number, n.phone_number),
    (4, case when 'M. & Mme' in (o.status, n.status) then 'Boisson souhaitée - Personne 1' else 'Boisson souhaitée' end,
        o.drink_preference, n.drink_preference),
    (5, 'Boisson souhaitée - Personne 2', o.drink_preference_2, n.drink_preference_2),
    (6, 'Relation avec le couple', o.relationship, n.relationship),
    (7, 'Présence', case when o.attending then 'Présent(e)' else 'Absent(e)' end,
                    case when n.attending then 'Présent(e)' else 'Absent(e)' end),
    (8, 'Places réservées', case when o.attending then o.guest_count::text else '0' end,
                            case when n.attending then n.guest_count::text else '0' end),
    (9, 'Message', o.message, n.message)
  ) as t(ord, label, b, a)
  where b is distinct from a;
$$;

-- ---------------------------------------------------------------------
-- 3. Enregistrement public : nouveau paramètre facultatif
--    p_drink_preference_2 (obligatoire pour « M. & Mme », ignoré sinon).
--    L'ancienne version à 10 paramètres est remplacée.
-- ---------------------------------------------------------------------
drop function if exists submit_rsvp(text, text, text, text, text, text, boolean, integer, text, boolean);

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
  p_update boolean default false,
  p_drink_preference_2 text default null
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
  -- seconde boisson : uniquement pour un couple, sinon elle n'est pas conservée
  v_drink2 text := case when p_status = 'M. & Mme' then nullif(trim(coalesce(p_drink_preference_2, '')), '') end;
  v_message text := nullif(trim(coalesce(p_message, '')), '');
  v_row rsvp_responses;
  v_old rsvp_responses;
  v_was_cancelled boolean;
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
  if p_status = 'M. & Mme' and (v_drink2 is null or char_length(v_drink2) > 80) then
    raise exception 'Boisson de la deuxième personne manquante ou invalide' using errcode = '22023';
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
  if v_message is not null and char_length(v_message) > 1000 then
    raise exception 'Message trop long (1000 caractères maximum)' using errcode = '22023';
  end if;

  -- verrou sur la ligne : deux enregistrements simultanés se suivent au lieu de se croiser
  select * into v_row from rsvp_responses where lower(email) = v_email for update;

  if found and not coalesce(p_update, false) then
    return jsonb_build_object('result', 'exists');
  end if;

  if found then
    v_old := v_row;
    v_was_cancelled := v_row.reservation_status = 'annulee';

    if v_was_cancelled and not rsvp_is_open() then
      raise exception 'Les inscriptions sont closes' using errcode = '22023';
    end if;

    if not v_was_cancelled
       and (v_row.status, v_row.guest_name, v_row.phone_number, v_row.drink_preference, v_row.drink_preference_2,
            v_row.relationship, v_row.attending, v_row.message)
           is not distinct from
           (p_status, v_name, v_phone, v_drink, v_drink2, p_relationship, p_attending, v_message) then
      return jsonb_build_object('result', 'unchanged', 'token', v_row.ticket_token, 'attending', v_row.attending);
    end if;

    -- le déclencheur rsvp_enforce_seats recalcule les places et vérifie la capacité
    update rsvp_responses set
      status = p_status,
      guest_name = v_name,
      phone_number = v_phone,
      drink_preference = v_drink,
      drink_preference_2 = v_drink2,
      relationship = p_relationship,
      attending = p_attending,
      message = v_message,
      reservation_status = 'confirmee',
      cancelled_at = null,
      ticket_status = 'genere',
      ticket_generated_at = now(),
      email_status = 'en_attente',
      email_error = null
    where id = v_row.id
    returning * into v_row;

    perform rsvp_notify(
      v_row,
      case when v_was_cancelled then 'reactivation' else 'modification' end,
      rsvp_changes(v_old, v_row)
    );
    return jsonb_build_object(
      'result', case when v_was_cancelled then 'reactivated' else 'updated' end,
      'token', v_row.ticket_token,
      'attending', v_row.attending
    );
  end if;

  insert into rsvp_responses (
    status, guest_name, email, phone_number, drink_preference, drink_preference_2,
    relationship, attending, message
  ) values (
    p_status, v_name, v_email, v_phone, v_drink, v_drink2,
    p_relationship, p_attending, v_message
  )
  returning * into v_row;

  perform rsvp_notify(v_row, 'inscription');
  return jsonb_build_object('result', 'created', 'token', v_row.ticket_token, 'attending', v_row.attending);
exception
  when unique_violation then
    -- deux premières inscriptions simultanées avec le même e-mail
    return jsonb_build_object('result', 'exists');
end;
$$;

revoke all on function submit_rsvp(text, text, text, text, text, text, boolean, integer, text, boolean, text) from public;
grant execute on function submit_rsvp(text, text, text, text, text, text, boolean, integer, text, boolean, text) to anon, authenticated;
