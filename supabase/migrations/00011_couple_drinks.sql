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
