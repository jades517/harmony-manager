-- november-insert.sql 로 넣은 11월 테스트 데이터만 지우기. 직접 입력한 기록과 회원 목록은 그대로
-- (더미 모임에 나중에 손으로 체크한 출석, 더미 송년회비의 납부 체크는 모임·징수와 함께 지워짐)
begin;

delete from public.club_sessions where id in (
  select md5('dummy-2026-11:session:' || d)::uuid
  from unnest(array['2026-11-07', '2026-11-14', '2026-11-21', '2026-11-28']) d
);
delete from public.extra_charges where id = md5('dummy-2026-11:charge')::uuid;
delete from public.dues_payments where id = md5('dummy-2026-11:dues:' || member_id)::uuid;
delete from public.ledger_entries where id in (
  select md5('dummy-2026-11:ledger:' || n)::uuid from generate_series(1, 8) n
);

commit;
