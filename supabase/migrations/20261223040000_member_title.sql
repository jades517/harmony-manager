-- 직책 배지: 감독 / 코치 (표시용. 권한과는 무관)
alter table public.club_members
  add column title text check (title in ('head_coach', 'coach'));

grant select (title) on public.club_members to anon, authenticated;
grant insert (title), update (title) on public.club_members to anon, authenticated;

notify pgrst, 'reload schema';
