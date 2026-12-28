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
