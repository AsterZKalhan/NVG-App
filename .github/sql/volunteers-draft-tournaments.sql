-- Le planning bénévoles peut viser un tournoi encore en brouillon,
-- comme le Tournoi des 9 Mondes. Les bénévoles ne le voient pas
-- tant qu'il n'est pas publié.
-- À exécuter dans l'éditeur SQL Supabase.

create or replace function public.nvg_volunteer_calendar()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_admin boolean := public.nvg_is_admin();
begin
  if v_uid is null then
    raise exception 'connexion requise';
  end if;
  if not v_admin and not public.nvg_is_volunteer(v_uid) then
    raise exception 'réservé aux bénévoles';
  end if;

  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.starts_at nulls last, x.name)
    from (
      select t.id,
             t.name,
             t.starts_at,
             t.ends_at,
             t.published,
             c.prep_start,
             c.prep_end,
             c.teardown_start,
             c.teardown_end,
             coalesce((
               select jsonb_agg(jsonb_build_object('day', s.day, 'phase', s.phase) order by s.day)
               from public.nvg_volunteer_campaign_span(t.id) s
             ), '[]'::jsonb) as days,
             a.status as application_status
      from public.nvg_tournaments t
      left join public.nvg_volunteer_campaigns c on c.tournament_id = t.id
      left join public.nvg_volunteer_applications a
        on a.tournament_id = t.id and a.user_id = v_uid
      where t.status not in ('cancelled', 'finished')
        and (
          (
            t.published = true
            and t.starts_at is not null
            and coalesce(t.ends_at, t.starts_at) >= now() - interval '1 day'
          )
          or (v_admin and coalesce(t.published, false) = false)
        )
    ) x
  ), '[]'::jsonb);
end;
$$;
