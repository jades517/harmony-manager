-- 11월 테스트 데이터 넣기 (Supabase SQL Editor에서 실행)
-- 지금 있는 회원(탈퇴 제외)으로 만들고, 이미 있는 기록은 건드리지 않음. 여러 번 실행해도 한 번만 들어감.
-- id를 'dummy-2026-11' 로 만들어서 november-delete.sql 로 이 데이터만 골라 지울 수 있음
begin;

insert into public.club_sessions (id, date, memo)
select md5('dummy-2026-11:session:' || d)::uuid, d::date, '[더미] 정기 모임'
from unnest(array['2026-11-07', '2026-11-14', '2026-11-21', '2026-11-28']) d
on conflict do nothing;

-- 출석: 모임마다 약 75%
insert into public.club_attendance (id, session_id, member_id)
select md5('dummy-2026-11:attendance:' || s.id || m.id)::uuid, s.id, m.id
from public.club_sessions s cross join public.club_members m
where s.id in (
    select md5('dummy-2026-11:session:' || d)::uuid
    from unnest(array['2026-11-07', '2026-11-14', '2026-11-21', '2026-11-28']) d
  )
  and m.status = 'valid'
  and get_byte(decode(md5(s.id::text || m.id::text), 'hex'), 0) < 192
on conflict do nothing;

-- 11월 회비: 유효 회원 중 약 90%가 냄
insert into public.dues_payments (id, member_id, month, amount, paid_on)
select md5('dummy-2026-11:dues:' || m.id)::uuid, m.id, '2026-11', m.monthly_fee, '2026-11-05'
from public.club_members m
where m.status = 'valid' and get_byte(decode(md5('dues' || m.id), 'hex'), 0) < 230
on conflict do nothing;

-- 추가 징수: 송년회비 1만원, 약 80%가 냄
insert into public.extra_charges (id, title, date, amount, memo)
values (md5('dummy-2026-11:charge')::uuid, '송년회비', '2026-11-20', 10000, '[더미]')
on conflict do nothing;

insert into public.extra_charge_members (id, charge_id, member_id, paid, paid_on)
select md5('dummy-2026-11:charge-member:' || id)::uuid, md5('dummy-2026-11:charge')::uuid, id, paid,
  case when paid then date '2026-11-22' end
from (
  select id, get_byte(decode(md5('charge' || id), 'hex'), 0) < 205 as paid
  from public.club_members where status = 'valid'
) m
on conflict do nothing;

insert into public.ledger_entries (id, kind, category, date, amount, memo)
select md5('dummy-2026-11:ledger:' || n)::uuid, kind, category, date::date, amount, '[더미] ' || memo
from (values
  (1, 'income',  '이월금',      '2026-10-31', 500000, '10월까지 통장 잔액'),
  (2, 'expense', '구장 대여비', '2026-11-07',  80000, '2시간'),
  (3, 'expense', '구장 대여비', '2026-11-14',  80000, '2시간'),
  (4, 'expense', '구장 대여비', '2026-11-21',  80000, '2시간'),
  (5, 'expense', '구장 대여비', '2026-11-28', 120000, '3시간'),
  (6, 'expense', '비품 구매',   '2026-11-12',  45000, '공 2개'),
  (7, 'expense', '기타 지출',   '2026-11-21',  28000, '음료수'),
  (8, 'income',  '기타 수입',   '2026-11-14',  50000, '찬조금')
) v(n, kind, category, date, amount, memo)
on conflict do nothing;

commit;

-- 넣은 결과 확인
select
  (select count(*) from public.club_sessions where memo like '[더미]%') as "모임",
  (select count(*) from public.dues_payments p join public.club_members m on m.id = p.member_id
    where p.id = md5('dummy-2026-11:dues:' || m.id)::uuid) as "회비 낸 사람",
  (select count(*) from public.ledger_entries where memo like '[더미]%') as "장부 기록";
