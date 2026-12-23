-- 운영진을 회장 · 부회장 · 총무로 나눠 표시. 셋 다 권한은 같음 (출석·회비·장부·명단·아이디·권한 모두 수정)
-- · role: president(회장) / vice_president(부회장) / treasurer(총무) / member(회원)
-- · 기존 admin → 회장, manager → 총무
-- · 운영진(회원이 아닌 사람)이 최소 한 명은 남아야 함
-- · 20261223030000(총무 = 운영진 권한) 내용도 포함하므로 그 파일을 실행하지 않았어도 이것만 실행하면 됨

alter table public.club_members drop constraint if exists club_members_role_check;
update public.club_members
set role = case role when 'admin' then 'president' when 'manager' then 'treasurer' else role end;
alter table public.club_members
  add constraint club_members_role_check check (role in ('president', 'vice_president', 'treasurer', 'member'));

-- 운영진 = 회원이 아닌 모든 직책
create or replace function public.mgr_is_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.mgr_role() <> 'member', false);
$$;

create or replace function public.mgr_logins() returns table (member_id uuid, login_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.mgr_is_manager() then
    raise exception '운영진만 볼 수 있어요.';
  end if;
  return query select id, club_members.login_id from public.club_members where club_members.login_id is not null;
end;
$$;

create or replace function public.mgr_set_login(p_member uuid, p_login_id text, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  new_id text := nullif(lower(trim(coalesce(p_login_id, ''))), '');
begin
  if not public.mgr_is_manager() then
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
  if coalesce(p_password, '') <> '' then
    delete from public.mgr_sessions where member_id = p_member;
  end if;
end;
$$;

create or replace function public.mgr_set_role(p_member uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.mgr_is_manager() then
    raise exception '운영진만 권한을 바꿀 수 있어요.';
  end if;
  if p_role not in ('president', 'vice_president', 'treasurer', 'member') then
    raise exception '잘못된 권한이에요.';
  end if;
  if p_role = 'member'
     and (select count(*) from public.club_members where role <> 'member' and id <> p_member) = 0 then
    raise exception '운영진이 최소 한 명은 있어야 해요.';
  end if;
  update public.club_members set role = p_role where id = p_member;
end;
$$;

create or replace function public.mgr_bootstrap_admin(p_name text, p_login_id text, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if exists (select 1 from public.club_members where role <> 'member') then
    raise exception '이미 운영진이 있어요. 사이트에서 운영진이 아이디를 만들어 주세요.';
  end if;
  select id into target from public.club_members where name = trim(p_name) limit 1;
  if target is null then
    insert into public.club_members (name) values (trim(p_name)) returning id into target;
  end if;
  update public.club_members
  set role = 'president',
      login_id = lower(trim(p_login_id)),
      password_hash = extensions.crypt(p_password, extensions.gen_salt('bf'))
  where id = target;
end;
$$;
revoke execute on function public.mgr_bootstrap_admin(text, text, text) from public, anon, authenticated;

notify pgrst, 'reload schema';
