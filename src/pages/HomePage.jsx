import { ChevronRight, FileText } from 'lucide-react';
import { Title } from '../components/Picker';
import { formatDate, monthLabel, thisMonth, today, weekday, won } from '../lib/format';
import { monthlyReport, reportMonthToAnnounce } from '../lib/report';
import { REPORT_TAB, attendanceRanking, balanceOf } from '../lib/stats';

// 'D-3', '오늘'
const dday = (date) => {
  const diff = Math.round((new Date(`${date}T00:00:00`) - new Date(`${today()}T00:00:00`)) / 86400000);
  return diff === 0 ? '오늘' : `D-${diff}`;
};

export default function HomePage({
  me,
  members,
  validMembers,
  sessions,
  attendance,
  payments,
  charges,
  chargeMembers,
  ledger,
  setTab,
}) {
  const year = today().slice(0, 4);
  const month = thisMonth();
  const { balance } = balanceOf({
    payments: payments.rows,
    charges: charges.rows,
    chargeMembers: chargeMembers.rows,
    ledger: ledger.rows,
  });
  const ranking = attendanceRanking({ year, members, sessions: sessions.rows, attendance: attendance.rows });
  const paidThisMonth = new Set(payments.rows.filter((p) => p.month === month).map((p) => p.member_id));
  const paidCount = validMembers.filter((m) => paidThisMonth.has(m.id)).length;
  const now = today();
  // 오늘 포함 앞으로의 모임 (가까운 순 4개)
  const upcoming = sessions.rows.filter((s) => s.date >= now).slice(0, 4);
  const lastSession = sessions.rows.filter((s) => s.date <= now).at(-1);
  const lastCount = lastSession ? attendance.rows.filter((a) => a.session_id === lastSession.id).length : 0;

  // 로그인한 사람이 명단과 연결돼 있으면 내 출석 현황
  const mine = me.member && (ranking.list.find((r) => r.member.id === me.member.id) ?? { count: 0 });
  const rate = ranking.total ? Math.round((mine?.count / ranking.total) * 100) : 0;

  // 매월 첫째 주에만 지난달 리포트 안내 (기록이 있는 달만)
  const reportMonth = reportMonthToAnnounce(now);
  const report =
    reportMonth &&
    monthlyReport(reportMonth, {
      payments: payments.rows,
      charges: charges.rows,
      chargeMembers: chargeMembers.rows,
      ledger: ledger.rows,
      sessions: sessions.rows,
      attendance: attendance.rows,
    });

  return (
    <>
      <section className="hero">
        <span className="eyebrow">TEAM BALANCE</span>
        <div className="hero-row">
          <div>
            <p className="hero-label">현재 잔액</p>
            <strong className="hero-amount">{won(balance)}</strong>
          </div>
          <button className="hero-btn" onClick={() => setTab('장부')}>
            장부 보기 <ChevronRight size={16} />
          </button>
        </div>
      </section>

      {report && !report.isEmpty && (
        <button className="card report-notice" onClick={() => setTab(REPORT_TAB)}>
          <FileText size={20} />
          <span>
            <b>{Number(reportMonth.slice(5))}월 리포트가 나왔어요</b>
            <small>
              들어온 돈 {won(report.income)} · 나간 돈 {won(report.expense)}
            </small>
          </span>
          <ChevronRight size={18} />
        </button>
      )}

      <div className="stat-grid">
        <button className="card stat" onClick={() => setTab('회비')}>
          <span>{monthLabel(month)} 회비</span>
          <b>
            {paidCount}
            <small> / {validMembers.length}명</small>
          </b>
          <div className="bar">
            <i style={{ width: `${validMembers.length ? (paidCount / validMembers.length) * 100 : 0}%` }} />
          </div>
        </button>
        <button className="card stat" onClick={() => setTab('출석')}>
          <span>{year}년 모임</span>
          <b>
            {ranking.total}
            <small>회</small>
          </b>
          <p>{lastSession ? `최근 ${formatDate(lastSession.date)} · ${lastCount}명` : '아직 기록이 없어요'}</p>
        </button>
      </div>

      {mine && (
        <>
          <Title eyebrow="MY STATUS" title="내 출석" />
          <button className="card my-status" onClick={() => setTab('출석')}>
            <div>
              <span>{year}년 출석</span>
              <b>
                {mine.count}
                <small> / {ranking.total}회</small>
              </b>
            </div>
            <div>
              <span>출석률</span>
              <b>{rate}%</b>
            </div>
            <div>
              <span>순위</span>
              <b>{mine.count ? `${mine.rank}위` : '-'}</b>
            </div>
          </button>
        </>
      )}

      <Title eyebrow="SCHEDULE" title="모임 일정">
        <button className="text-btn" onClick={() => setTab('출석')}>
          전체 보기 <ChevronRight size={16} />
        </button>
      </Title>
      {upcoming.length ? (
        <div className="card list schedule-list">
          {upcoming.map((s) => (
            <div className={`row schedule${s.date === now ? ' today' : ''}`} key={s.id}>
              <div className="day">
                <b>{Number(s.date.slice(8))}</b>
                <small>{weekday(s.date)}</small>
              </div>
              <div className="row-main">
                <b>{`${Number(s.date.slice(5, 7))}월 ${Number(s.date.slice(8))}일 (${weekday(s.date)})`}</b>
                <small>{s.memo || '메모 없음'}</small>
              </div>
              <span className="dday">{dday(s.date)}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">
          예정된 모임이 없어요.
          {me.canManage && ' 출석 탭에서 앞으로의 모임일을 추가해 보세요.'}
        </div>
      )}

      <Title eyebrow="RECENT" title="살림 내역">
        <button className="text-btn" onClick={() => setTab('장부')}>
          전체 보기 <ChevronRight size={16} />
        </button>
      </Title>
      {ledger.rows.length ? (
        <div className="card list">
          {ledger.rows.slice(0, 3).map((e) => (
            <div className="row" key={e.id}>
              <div className="row-main">
                <b>{e.category}</b>
                <small>
                  {formatDate(e.date)}
                  {e.memo && ` · ${e.memo}`}
                </small>
              </div>
              <span className={`amount ${e.kind}`}>
                {e.kind === 'expense' ? '-' : '+'}
                {won(e.amount)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">장부 기록이 아직 없어요.</div>
      )}
    </>
  );
}
