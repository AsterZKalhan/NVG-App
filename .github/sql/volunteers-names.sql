-- Prénom, pseudo et nom dans le planning, les messages et les réponses.
-- À exécuter dans l'éditeur SQL Supabase.

create or replace function public.nvg_volunteer_planning()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  return jsonb_build_object(
    'volunteers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', u.id,
        'name', u.name,
        'first_name', u.first_name,
        'last_name', u.last_name,
        'roles', coalesce(v.roles, '{}'),
        'presence', coalesce((
          select jsonb_agg(jsonb_build_object('day', p.day, 'slot', p.slot))
          from public.nvg_volunteer_presence p
          where p.user_id = u.id
        ), '[]'::jsonb)
      ) order by u.first_name, u.last_name, u.name)
      from public.nvg_volunteers v
      join public.nvg_users u on u.id = v.user_id
      where v.status in ('pending', 'confirmed', 'waitlist')
    ), '[]'::jsonb),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'sector', a.sector, 'day', a.day, 'slot', a.slot,
        'title', a.title, 'details', a.details, 'needed', a.needed,
        'members', coalesce((
          select jsonb_agg(m.user_id)
          from public.nvg_volunteer_activity_members m
          where m.activity_id = a.id
        ), '[]'::jsonb)
      ) order by a.day, a.slot, a.sector, a.title)
      from public.nvg_volunteer_activities a
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.nvg_volunteer_admin_messages()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', msg.id, 'user_id', msg.user_id, 'name', u.name, 'email', u.email,
      'first_name', u.first_name, 'last_name', u.last_name,
      'subject', msg.subject, 'body', msg.body, 'reply', msg.reply, 'created_at', msg.created_at
    ) order by msg.created_at desc)
    from public.nvg_volunteer_messages msg
    join public.nvg_users u on u.id = msg.user_id
  ), '[]'::jsonb);
end;
$$;

create or replace function public.nvg_volunteer_admin_questions()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.nvg_is_admin() then
    raise exception 'réservé à l''organisation';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id, 'label', q.label, 'help', q.help, 'kind', q.kind,
      'choices', q.choices, 'target', q.target, 'sector', q.sector,
      'users', coalesce((
        select jsonb_agg(qu.user_id) from public.nvg_volunteer_question_users qu where qu.question_id = q.id
      ), '[]'::jsonb),
      'answers', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', u.name, 'first_name', u.first_name, 'last_name', u.last_name, 'answer', ans.answer
        ) order by u.first_name, u.last_name, u.name)
        from public.nvg_volunteer_answers ans
        join public.nvg_users u on u.id = ans.user_id
        where ans.question_id = q.id
      ), '[]'::jsonb)
    ) order by q.created_at desc)
    from public.nvg_volunteer_questions q
  ), '[]'::jsonb);
end;
$$;
