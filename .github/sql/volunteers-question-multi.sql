-- Question à plusieurs cases cochées.
-- À exécuter dans l'éditeur SQL Supabase.

alter table public.nvg_volunteer_questions drop constraint if exists nvg_volunteer_questions_kind_chk;
alter table public.nvg_volunteer_questions add constraint nvg_volunteer_questions_kind_chk
  check (kind in ('text', 'choice', 'yesno', 'multi'));

create or replace function public.nvg_volunteer_answer(p_question uuid, p_answer text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_q record;
  v_parts text[];
begin
  if v_uid is null or not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux bénévoles';
  end if;
  if not public.nvg_volunteer_question_visible(p_question, v_uid) then
    raise exception 'cette question ne t''est pas destinée';
  end if;
  if char_length(trim(coalesce(p_answer, ''))) < 1 or char_length(p_answer) > 2000 then
    raise exception 'réponse invalide';
  end if;
  select * into v_q from public.nvg_volunteer_questions where id = p_question;
  if v_q.kind = 'yesno' and trim(p_answer) not in ('Oui', 'Non') then
    raise exception 'réponds par Oui ou Non';
  end if;
  if v_q.kind = 'choice' and not (trim(p_answer) = any(v_q.choices)) then
    raise exception 'ce choix ne fait pas partie de la liste';
  end if;
  if v_q.kind = 'multi' then
    select coalesce(array_agg(distinct trim(part)), '{}')
      into v_parts
    from unnest(string_to_array(p_answer, ',')) part
    where trim(part) <> '';
    if coalesce(array_length(v_parts, 1), 0) < 1
       or exists (select 1 from unnest(v_parts) part where not (part = any(v_q.choices))) then
      raise exception 'coche uniquement des choix de la liste';
    end if;
  end if;
  insert into public.nvg_volunteer_answers (question_id, user_id, answer)
  values (p_question, v_uid, trim(p_answer))
  on conflict (question_id, user_id) do update
  set answer = excluded.answer, updated_at = now();
end;
$$;

create or replace function public.nvg_volunteer_question_save(
  p_id uuid,
  p_label text,
  p_help text,
  p_kind text,
  p_choices text[],
  p_target text,
  p_sector text,
  p_users text[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_id;
  v_choices text[];
  v_sector text := nullif(p_sector, '');
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  if char_length(trim(coalesce(p_label, ''))) < 2 or char_length(p_label) > 200 then
    raise exception 'question invalide';
  end if;
  if char_length(coalesce(p_help, '')) > 1000 then
    raise exception 'précision trop longue';
  end if;
  if p_kind not in ('text', 'choice', 'yesno', 'multi') or p_target not in ('all', 'sector', 'users') then
    raise exception 'réglage de question inconnu';
  end if;
  if p_target = 'sector' and not public.nvg_volunteer_is_sector(v_sector) then
    raise exception 'choisis un secteur';
  end if;
  if p_target <> 'sector' then
    v_sector := null;
  end if;
  select coalesce(array_agg(distinct left(trim(c), 80)), '{}'::text[])
    into v_choices
  from unnest(coalesce(p_choices, '{}')) c
  where trim(c) <> '';
  if p_kind in ('choice', 'multi') and coalesce(array_length(v_choices, 1), 0) < 2 then
    raise exception 'une liste a besoin d''au moins deux choix';
  end if;
  if p_kind not in ('choice', 'multi') then
    v_choices := '{}';
  end if;

  if v_id is null then
    insert into public.nvg_volunteer_questions (label, help, kind, choices, target, sector)
    values (trim(p_label), nullif(trim(p_help), ''), p_kind, v_choices, p_target, v_sector)
    returning id into v_id;
  else
    update public.nvg_volunteer_questions
    set label = trim(p_label), help = nullif(trim(p_help), ''), kind = p_kind,
        choices = v_choices, target = p_target, sector = v_sector
    where id = v_id;
    if not found then
      raise exception 'question introuvable';
    end if;
  end if;

  delete from public.nvg_volunteer_question_users where question_id = v_id;
  if p_target = 'users' then
    insert into public.nvg_volunteer_question_users (question_id, user_id)
    select distinct v_id, u
    from unnest(coalesce(p_users, '{}')) u
    where exists (select 1 from public.nvg_volunteers v where v.user_id = u);
  end if;
  return v_id;
end;
$$;
