-- 회원 상태와 참석 유형
-- · status: valid(유효) / resting(휴식: 부상 등으로 쉬는 중, 월회비 대상에서 빠짐) / left(탈퇴: 명단에서 빠짐)
-- · plan: twice(주2회 참석) / once(주1회 참석). 금액은 회원별 monthly_fee 로 따로 정함
-- · 기존 active(활동 여부)는 status 로 대체

alter table public.club_members
  add column status text not null default 'valid' check (status in ('valid', 'resting', 'left')),
  add column plan text not null default 'twice' check (plan in ('twice', 'once'));

update public.club_members set status = 'left' where not active;

alter table public.club_members drop column active;

-- 새 열을 API가 바로 알아보도록
notify pgrst, 'reload schema';
