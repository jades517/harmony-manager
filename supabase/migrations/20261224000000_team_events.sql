-- 회식·이벤트 1/n 정산. 총무가 결제하고 참석자에게 따로 받는 돈이라 팀 장부 잔액에는 들어가지 않음
-- · total: 총 금액, share: 1인당 받을 금액 (만들 때 계산한 값)
begin;

create table public.team_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  date date not null,
  total integer not null check (total > 0),
  share integer not null check (share > 0),
  memo text not null default '',
  created_at timestamptz not null default now()
);

create table public.team_event_members (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.team_events (id) on delete cascade,
  member_id uuid not null references public.club_members (id) on delete restrict,
  paid boolean not null default false,
  paid_on date,
  unique (event_id, member_id)
);

-- 권한은 다른 테이블과 같게: 로그인한 회원은 보기, 운영진만 쓰기
do $$
declare
  t text;
begin
  foreach t in array array['team_events', 'team_event_members'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    execute format(
      'create policy "login read" on public.%I for select to anon, authenticated using ((select public.mgr_member_id()) is not null)', t);
    execute format(
      'create policy "manager insert" on public.%I for insert to anon, authenticated with check ((select public.mgr_is_manager()))', t);
    execute format(
      'create policy "manager update" on public.%I for update to anon, authenticated using ((select public.mgr_is_manager())) with check ((select public.mgr_is_manager()))', t);
    execute format(
      'create policy "manager delete" on public.%I for delete to anon, authenticated using ((select public.mgr_is_manager()))', t);
  end loop;
end;
$$;

commit;

notify pgrst, 'reload schema';
