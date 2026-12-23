-- 총무 보드 자체 로그인: 훈련기록 사이트 계정(auth.users, profiles)과 완전히 분리
-- · 가입 없음. 운영진이 명단(club_members)의 회원에게 아이디·비밀번호를 만들어 줌
-- · 로그인하면 세션 토큰을 받고, 브라우저는 모든 요청에 x-mgr-token 헤더로 보냄
-- · DB는 토큰으로 누구인지 확인: 보기는 로그인한 회원 모두, 수정은 운영진(admin)·총무(manager)만
-- · 비밀번호는 bcrypt 해시로만 저장, 토큰도 sha256 해시로만 저장. 5번 틀리면 10분 잠금

-- ── 1. 훈련기록 사이트 계정과의 연결 끊기 ──
do $$
declare
  t text;
begin
  foreach t in array array[
    'club_members', 'club_sessions', 'club_attendance', 'dues_payments',
    'extra_charges', 'extra_charge_members', 'ledger_entries'
  ] loop
    execute format('drop policy if exists "members read" on public.%I', t);
    execute format('drop policy if exists "managers insert" on public.%I', t);
    execute format('drop policy if exists "managers update" on public.%I', t);
    execute format('drop policy if exists "managers delete" on public.%I', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end;
$$;

drop function if exists public.set_manager(uuid, boolean);
drop function if exists public.is_manager();
alter table public.profiles drop column if exists can_manage;
alter table public.club_members drop column if exists profile_id;

-- ── 2. 회원 계정 정보 ──
alter table public.club_members
  add column login_id text unique check (login_id ~ '^[a-z0-9_.-]{3,20}$'),
  add column password_hash text,
  add column role text not null default 'member' check (role in ('admin', 'manager', 'member')),
  add column has_login boolean generated always as (login_id is not null and password_hash is not null) stored,
  add column failed_logins integer not null default 0,
  add column locked_until timestamptz;

create table public.mgr_sessions (
  token_hash text primary key,
  member_id uuid not null references public.club_members (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.mgr_sessions enable row level security; -- 정책 없음: 함수로만 접근
revoke all on public.mgr_sessions from anon, authenticated;

-- ── 3. 현재 로그인한 회원 확인 ──
create function public.mgr_token_hash() returns text
language sql stable set search_path = '' as $$
  select encode(
    extensions.digest(
      coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-mgr-token', ''),
      'sha256'
    ),
    'hex'
  );
$$;

create function public.mgr_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.member_id
  from public.mgr_sessions s
  join public.club_members m on m.id = s.member_id
  where s.token_hash = public.mgr_token_hash()
    and s.expires_at > now()
    and m.status <> 'left'
    and m.has_login;
$$;

create function public.mgr_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.club_members where id = public.mgr_member_id();
$$;

create function public.mgr_is_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.mgr_role() in ('admin', 'manager'), false);
$$;

-- 내 정보 (토큰이 유효하지 않으면 null)
create function public.mgr_me() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', id, 'name', name, 'role', role, 'login_id', login_id)
  from public.club_members where id = public.mgr_member_id();
$$;

-- ── 4. 로그인 · 로그아웃 · 비밀번호 변경 ──
-- 실패도 기록해야 하므로 예외 대신 {error} 를 돌려줌 (예외는 실패 횟수 기록까지 되돌림)
create function public.mgr_login(p_login_id text, p_password text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  m public.club_members;
  token text;
  wrong constant text := '아이디 또는 비밀번호가 올바르지 않아요.';
begin
  select * into m from public.club_members where login_id = lower(trim(p_login_id));
  if m.id is null or not m.has_login or m.status = 'left' then
    return json_build_object('error', wrong);
  end if;
  if m.locked_until > now() then
    return json_build_object('error', '비밀번호를 여러 번 틀려서 잠겼어요. 10분 뒤에 다시 시도하세요.');
  end if;
  if m.password_hash <> extensions.crypt(p_password, m.password_hash) then
    update public.club_members
    set failed_logins = case when failed_logins + 1 >= 5 then 0 else failed_logins + 1 end,
        locked_until = case when failed_logins + 1 >= 5 then now() + interval '10 minutes' end
    where id = m.id;
    return json_build_object('error', wrong);
  end if;

  update public.club_members set failed_logins = 0, locked_until = null where id = m.id;
  delete from public.mgr_sessions where expires_at < now();
  token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.mgr_sessions (token_hash, member_id, expires_at)
  values (encode(extensions.digest(token, 'sha256'), 'hex'), m.id, now() + interval '30 days');
  return json_build_object('token', token);
end;
$$;

create function public.mgr_logout() returns void
language sql security definer set search_path = '' as $$
  delete from public.mgr_sessions where token_hash = public.mgr_token_hash();
$$;

create function public.mgr_change_password(p_old text, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.mgr_member_id();
begin
  if me is null then
    raise exception '로그인이 필요해요.';
  end if;
  if length(coalesce(p_new, '')) < 4 then
    raise exception '새 비밀번호는 4자 이상이어야 해요.';
  end if;
  if not exists (
    select 1 from public.club_members where id = me and password_hash = extensions.crypt(p_old, password_hash)
  ) then
    raise exception '지금 비밀번호가 맞지 않아요.';
  end if;
  update public.club_members set password_hash = extensions.crypt(p_new, extensions.gen_salt('bf')) where id = me;
  -- 다른 기기의 로그인은 끊음
  delete from public.mgr_sessions where member_id = me and token_hash <> public.mgr_token_hash();
end;
$$;

-- ── 5. 운영진 전용: 아이디·비밀번호 부여, 권한 변경 ──
create function public.mgr_logins() returns table (member_id uuid, login_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.mgr_role() is distinct from 'admin' then
    raise exception '운영진만 볼 수 있어요.';
  end if;
  return query select id, club_members.login_id from public.club_members where club_members.login_id is not null;
end;
$$;

-- p_login_id 가 비어 있으면 로그인을 없앰. p_password 가 비어 있으면 비밀번호는 그대로
create function public.mgr_set_login(p_member uuid, p_login_id text, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  new_id text := nullif(lower(trim(coalesce(p_login_id, ''))), '');
begin
  if public.mgr_role() is distinct from 'admin' then
    raise exception '운영진만 아이디를 만들 수 있어요.';
  end if;
  if new_id is null then
    if p_member = public.mgr_member_id() then
      raise exception '내 로그인은 없앨 수 없어요.';
    end if;
    update public.club_members set login_id = null, password_hash = null where id = p_member;
    delete from public.mgr_sessions where member_id = p_member;
    return;
  end if;
  if new_id !~ '^[a-z0-9_.-]{3,20}$' then
    raise exception '아이디는 영문 소문자·숫자·_ . - 로 3~20자여야 해요.';
  end if;
  if exists (select 1 from public.club_members where login_id = new_id and id <> p_member) then
    raise exception '이미 쓰고 있는 아이디예요.';
  end if;
  if coalesce(p_password, '') <> '' and length(p_password) < 4 then
    raise exception '비밀번호는 4자 이상이어야 해요.';
  end if;
  if coalesce(p_password, '') = ''
     and (select password_hash from public.club_members where id = p_member) is null then
    raise exception '처음 만들 때는 비밀번호도 정해 주세요.';
  end if;

  update public.club_members
  set login_id = new_id,
      password_hash = case
        when coalesce(p_password, '') <> '' then extensions.crypt(p_password, extensions.gen_salt('bf'))
        else password_hash end,
      failed_logins = 0,
      locked_until = null
  where id = p_member;
  -- 비밀번호를 새로 정하면 그 회원의 기존 로그인은 끊음
  if coalesce(p_password, '') <> '' then
    delete from public.mgr_sessions where member_id = p_member;
  end if;
end;
$$;

create function public.mgr_set_role(p_member uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.mgr_role() is distinct from 'admin' then
    raise exception '운영진만 권한을 바꿀 수 있어요.';
  end if;
  if p_role not in ('admin', 'manager', 'member') then
    raise exception '잘못된 권한이에요.';
  end if;
  if p_role <> 'admin'
     and (select count(*) from public.club_members where role = 'admin' and id <> p_member) = 0 then
    raise exception '운영진이 최소 한 명은 있어야 해요.';
  end if;
  update public.club_members set role = p_role where id = p_member;
end;
$$;

-- 첫 운영진 만들기: 운영진이 한 명도 없을 때만 동작. SQL Editor 에서만 실행 가능
create function public.mgr_bootstrap_admin(p_name text, p_login_id text, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if exists (select 1 from public.club_members where role = 'admin') then
    raise exception '이미 운영진이 있어요. 사이트에서 운영진이 아이디를 만들어 주세요.';
  end if;
  select id into target from public.club_members where name = trim(p_name) limit 1;
  if target is null then
    insert into public.club_members (name) values (trim(p_name)) returning id into target;
  end if;
  update public.club_members
  set role = 'admin',
      login_id = lower(trim(p_login_id)),
      password_hash = extensions.crypt(p_password, extensions.gen_salt('bf'))
  where id = target;
end;
$$;

-- ── 6. 함수 실행 권한 ──
revoke execute on function
  public.mgr_token_hash(), public.mgr_member_id(), public.mgr_role(), public.mgr_is_manager(), public.mgr_me(),
  public.mgr_login(text, text), public.mgr_logout(), public.mgr_change_password(text, text), public.mgr_logins(),
  public.mgr_set_login(uuid, text, text), public.mgr_set_role(uuid, text), public.mgr_bootstrap_admin(text, text, text)
from public, anon, authenticated;

grant execute on function
  public.mgr_token_hash(), public.mgr_member_id(), public.mgr_role(), public.mgr_is_manager(), public.mgr_me(),
  public.mgr_login(text, text), public.mgr_logout(), public.mgr_change_password(text, text), public.mgr_logins(),
  public.mgr_set_login(uuid, text, text), public.mgr_set_role(uuid, text)
to anon, authenticated;

-- ── 7. 테이블 권한: 토큰 있는 회원만 보기, 운영진·총무만 쓰기 ──
-- 명단은 비밀번호·아이디·잠금 정보 열을 빼고 공개. 계정·권한 열은 위 함수로만 바꿈
grant select (id, name, monthly_fee, status, plan, memo, role, has_login, created_at)
  on public.club_members to anon, authenticated;
grant insert (name, monthly_fee, status, plan, memo) on public.club_members to anon, authenticated;
grant update (name, monthly_fee, status, plan, memo) on public.club_members to anon, authenticated;
grant delete on public.club_members to anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'club_sessions', 'club_attendance', 'dues_payments',
    'extra_charges', 'extra_charge_members', 'ledger_entries'
  ] loop
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
  end loop;

  foreach t in array array[
    'club_members', 'club_sessions', 'club_attendance', 'dues_payments',
    'extra_charges', 'extra_charge_members', 'ledger_entries'
  ] loop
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

notify pgrst, 'reload schema';
