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
