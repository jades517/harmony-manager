-- 하모니 매니저(총무용): 팀 명단 · 출석 · 회비 · 추가 징수 · 장부
-- · 훈련기록 사이트(harmony-mony)와 같은 Supabase 프로젝트를 씀: 계정, profiles, 운영진(admin) 권한 공유
-- · 보기는 로그인한 회원 모두, 수정은 운영진 또는 총무 권한(can_manage)이 있는 사람만
-- · 사이트에 가입하지 않은 팀원도 명단(club_members)에 올릴 수 있고, 가입하면 계정과 연결(profile_id)

-- ── 총무 권한 ──
alter table public.profiles add column if not exists can_manage boolean not null default false;

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and (role = 'admin' or can_manage)
  );
$$;

-- 총무 권한 주기·회수는 운영진만 (profiles 의 다른 열은 본인도 못 바꿈)
create or replace function public.set_manager(target uuid, value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception '운영진만 총무 권한을 바꿀 수 있어요.';
  end if;
  update public.profiles set can_manage = value where id = target;
end;
$$;

revoke execute on function public.is_manager() from public, anon;
grant execute on function public.is_manager() to authenticated;
revoke execute on function public.set_manager(uuid, boolean) from public, anon;
grant execute on function public.set_manager(uuid, boolean) to authenticated;

-- ── 팀 명단 ──
create table public.club_members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  monthly_fee integer not null default 35000 check (monthly_fee >= 0),
  active boolean not null default true,
  profile_id uuid unique references public.profiles (id) on delete set null,
  memo text not null default '',
  created_at timestamptz not null default now()
);

-- ── 출석: 모임한 날(club_sessions)과 그날 온 사람(club_attendance) ──
create table public.club_sessions (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  memo text not null default '',
  created_at timestamptz not null default now()
);

create table public.club_attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.club_sessions (id) on delete cascade,
  member_id uuid not null references public.club_members (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (session_id, member_id)
);

-- ── 월회비: 회원별·월별 납부 기록 (month 는 'YYYY-MM') ──
create table public.dues_payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.club_members (id) on delete restrict,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount integer not null check (amount >= 0),
  paid_on date not null default current_date,
  created_at timestamptz not null default now(),
  unique (member_id, month)
);

-- ── 추가 징수: 구장비가 모자랄 때 대상자만 따로 걷기 (amount 는 1인당) ──
create table public.extra_charges (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  date date not null,
  amount integer not null check (amount >= 0),
  memo text not null default '',
  created_at timestamptz not null default now()
);

create table public.extra_charge_members (
  id uuid primary key default gen_random_uuid(),
  charge_id uuid not null references public.extra_charges (id) on delete cascade,
  member_id uuid not null references public.club_members (id) on delete restrict,
  paid boolean not null default false,
  paid_on date,
  unique (charge_id, member_id)
);

-- ── 장부: 회비 외 수입(이월금 등)과 지출(구장 대여비, 비품 구매 등) ──
create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('income', 'expense')),
  category text not null,
  date date not null,
  amount integer not null check (amount > 0),
  memo text not null default '',
  created_at timestamptz not null default now()
);

-- ── 권한: 읽기는 로그인한 회원 모두, 쓰기는 운영진·총무만, 비로그인은 차단 ──
do $$
declare
  t text;
begin
  foreach t in array array[
    'club_members', 'club_sessions', 'club_attendance', 'dues_payments',
    'extra_charges', 'extra_charge_members', 'ledger_entries'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "members read" on public.%I for select to authenticated using (true)', t);
    execute format(
      'create policy "managers insert" on public.%I for insert to authenticated with check ((select public.is_manager()))', t);
    execute format(
      'create policy "managers update" on public.%I for update to authenticated using ((select public.is_manager())) with check ((select public.is_manager()))', t);
    execute format(
      'create policy "managers delete" on public.%I for delete to authenticated using ((select public.is_manager()))', t);
  end loop;
end;
$$;

-- 이미 가입한 계정은 명단에 미리 올려 두기 (계정과 연결된 상태로)
insert into public.club_members (name, profile_id)
select name, id from public.profiles
on conflict (profile_id) do nothing;
