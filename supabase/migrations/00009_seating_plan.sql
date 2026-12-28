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
