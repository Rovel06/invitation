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
