-- 부상 배지: 표시용 (상태·회비·출석에는 영향 없음)
alter table public.club_members add column injured boolean not null default false;

grant select (injured) on public.club_members to anon, authenticated;
grant insert (injured), update (injured) on public.club_members to anon, authenticated;

notify pgrst, 'reload schema';
