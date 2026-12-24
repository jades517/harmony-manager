import { shiftMonth, sum, today } from './format';
import { balanceOf } from './stats';

const monthOf = (date) => date.slice(0, 7);

// 한 달 리포트. 회비는 체크한 날이 아니라 '몇 월 회비인지'로, 추가 징수는 징수일로 그 달에 넣음.
// 모든 돈이 정확히 한 달에만 들어가므로 이월(opening) + 수입 - 지출 = 남은 돈(closing)이 항상 맞음
export function monthlyReport(month, { payments, charges, chargeMembers, ledger, sessions, attendance }) {
  const chargeMonth = Object.fromEntries(charges.map((c) => [c.id, monthOf(c.date)]));
  const pick = (test) => ({
    payments: payments.filter((p) => test(p.month)),
    charges,
    chargeMembers: chargeMembers.filter((x) => test(chargeMonth[x.charge_id] ?? '')),
    ledger: ledger.filter((e) => test(monthOf(e.date))),
  });
  const inMonth = pick((m) => m === month);
  const totals = balanceOf(inMonth);
  const opening = balanceOf(pick((m) => m < month)).balance;
  const income = totals.dues + totals.extra + totals.income;

  const byDate = (a, b) => a.date.localeCompare(b.date);
  const entries = (kind) => inMonth.ledger.filter((e) => e.kind === kind).sort(byDate);
  const expenses = {};
  entries('expense').forEach((e) => (expenses[e.category] ??= []).push(e));

  const monthSessions = sessions.filter((s) => monthOf(s.date) === month);
  const ids = new Set(monthSessions.map((s) => s.id));
  const visits = attendance.filter((a) => ids.has(a.session_id)).length;

  return {
    opening,
    income,
    expense: totals.expense,
    closing: opening + income - totals.expense,
    dues: { amount: totals.dues, count: inMonth.payments.length },
    // 추가 징수: 낸 사람이 있는 것만
    extras: charges
      .filter((c) => monthOf(c.date) === month)
      .sort(byDate)
      .map((c) => {
        const count = inMonth.chargeMembers.filter((x) => x.charge_id === c.id && x.paid).length;
        return { id: c.id, title: c.title, count, amount: count * c.amount };
      })
      .filter((x) => x.count),
    otherIncome: entries('income'),
    // 지출: 분류별로 묶어 큰 금액부터
    expenses: Object.entries(expenses)
      .map(([category, rows]) => ({ category, rows, amount: sum(rows, (e) => e.amount) }))
      .sort((a, b) => b.amount - a.amount),
    sessionCount: monthSessions.length,
    averageAttendance: monthSessions.length ? Math.round((visits / monthSessions.length) * 10) / 10 : 0,
    isEmpty: !inMonth.payments.length && !inMonth.ledger.length && !totals.extra && !monthSessions.length,
  };
}

// 매월 첫째 주(1~7일)에는 지난달, 그 외에는 null
export function reportMonthToAnnounce(date = today()) {
  return Number(date.slice(8)) <= 7 ? shiftMonth(monthOf(date), -1) : null;
}
