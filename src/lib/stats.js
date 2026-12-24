import { sum } from './format';

export const NAV = ['홈', '출석', '회비', '장부', '회원'];
// 메뉴에는 없는 화면
export const PASSWORD_TAB = '비밀번호'; // 프로필에서 들어감
export const REPORT_TAB = '리포트'; // 홈(첫째 주 안내)·장부에서 들어감

export const EXPENSE_CATEGORIES = ['구장 대여비', '비품 구매', '기타 지출'];
export const INCOME_CATEGORIES = ['이월금', '기타 수입'];

// 회원 상태: 유효(회비 대상) / 휴식(부상 등, 회비 대상 아님) / 탈퇴(명단에서 빠짐)
export const STATUS = { valid: '유효', resting: '휴식', left: '탈퇴' };
export const PLAN = { twice: '주2회', once: '주1회' };
// 직책 배지 (표시용, 권한과 무관). '' = 없음
export const TITLE = { '': '없음', head_coach: '감독', coach: '코치' };
// 참석 유형별 기본 월회비 (회원별로 따로 바꿀 수도 있음)
export const PLAN_FEE = { twice: 35000, once: 30000 };
export const isValid = (m) => m.status === 'valid';
export const inRoster = (m) => m.status !== 'left';

export const byName = (a, b) => a.name.localeCompare(b.name, 'ko');

// 장부 잔액: 회비 + 추가 징수(낸 사람만) + 기타 수입 - 지출
export function balanceOf({ payments, charges, chargeMembers, ledger }) {
  const chargeAmount = Object.fromEntries(charges.map((c) => [c.id, c.amount]));
  const dues = sum(payments, (p) => p.amount);
  const extra = sum(
    chargeMembers.filter((x) => x.paid),
    (x) => chargeAmount[x.charge_id],
  );
  const income = sum(
    ledger.filter((e) => e.kind === 'income'),
    (e) => e.amount,
  );
  const expense = sum(
    ledger.filter((e) => e.kind === 'expense'),
    (e) => e.amount,
  );
  return { dues, extra, income, expense, balance: dues + extra + income - expense };
}

// 한 해의 출석 순위. 같은 횟수는 같은 순위 (1, 1, 3 …)
export function attendanceRanking({ year, members, sessions, attendance }) {
  const yearSessions = sessions.filter((s) => s.date.startsWith(String(year)));
  const ids = new Set(yearSessions.map((s) => s.id));
  const counts = {};
  attendance.forEach((a) => {
    if (ids.has(a.session_id)) counts[a.member_id] = (counts[a.member_id] || 0) + 1;
  });
  const list = members
    .filter((m) => counts[m.id] || inRoster(m))
    .map((m) => ({ member: m, count: counts[m.id] || 0 }))
    .sort((a, b) => b.count - a.count || byName(a.member, b.member));
  list.forEach((row, i) => {
    row.rank = i > 0 && list[i - 1].count === row.count ? list[i - 1].rank : i + 1;
  });
  return { total: yearSessions.length, list };
}

// 기록이 있는 연도들 + 올해 (최신순)
export function yearsOf(dates, current) {
  const years = new Set([Number(current), ...dates.map((d) => Number(d.slice(0, 4)))]);
  return [...years].sort((a, b) => b - a);
}
