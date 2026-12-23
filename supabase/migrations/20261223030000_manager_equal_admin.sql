-- 총무도 운영진과 같은 권한: 아이디·비밀번호 부여, 권한 변경까지 가능
-- · 운영진(admin)과 총무(manager)는 이름만 다르고 할 수 있는 일은 같음
-- · 수정 권한이 있는 사람(운영진·총무)이 최소 한 명은 남아야 함

create or replace function public.mgr_logins() returns table (member_id uuid, login_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.mgr_is_manager() then
    raise exception '운영진·총무만 볼 수 있어요.';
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
    raise exception '운영진·총무만 아이디를 만들 수 있어요.';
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
    raise exception '운영진·총무만 권한을 바꿀 수 있어요.';
  end if;
  if p_role not in ('admin', 'manager', 'member') then
    raise exception '잘못된 권한이에요.';
  end if;
  if p_role = 'member'
     and (select count(*) from public.club_members where role in ('admin', 'manager') and id <> p_member) = 0 then
    raise exception '운영진이나 총무가 최소 한 명은 있어야 해요.';
  end if;
  update public.club_members set role = p_role where id = p_member;
end;
$$;

notify pgrst, 'reload schema';
