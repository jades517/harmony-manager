import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import Picker, { Title } from '../components/Picker';
import { formatDate, monthLabel, shiftMonth, thisMonth, won } from '../lib/format';
import { monthlyReport } from '../lib/report';

const signed = (n) => `${n > 0 ? '+' : n < 0 ? '-' : ''}${won(Math.abs(n))}`;

// 월별 리포트: 지난달 수입·지출·모임 요약. 홈의 첫째 주 안내나 장부에서 들어옴
export default function ReportPage({ payments, charges, chargeMembers, ledger, sessions, attendance, onDone }) {
  const [month, setMonth] = useState(shiftMonth(thisMonth(), -1));
  const data = {
    payments: payments.rows,
    charges: charges.rows,
    chargeMembers: chargeMembers.rows,
    ledger: ledger.rows,
    sessions: sessions.rows,
    attendance: attendance.rows,
  };
  const report = monthlyReport(month, data);
  const expenseChange = report.expense - monthlyReport(shiftMonth(month, -1), data).expense;
  const ongoing = month === thisMonth();

  return (
    <>
      <Title eyebrow="REPORT" title="월별 리포트">
        <button className="outline" onClick={onDone}>
          <ChevronLeft size={15} /> 돌아가기
        </button>
      </Title>
      <div className="toolbar">
        <Picker
          label={monthLabel(month)}
          onPrev={() => setMonth(shiftMonth(month, -1))}
          onNext={() => setMonth(shiftMonth(month, 1))}
          nextDisabled={ongoing}
        />
        {ongoing && <span className="sub">아직 진행 중인 달이에요</span>}
      </div>

      {report.isEmpty ? (
        <div className="empty">{monthLabel(month)}에는 기록이 없어요.</div>
      ) : (
        <>
          <section className="hero compact">
            <p className="hero-label">{ongoing ? '지금까지 남은 돈' : '월말에 남은 돈'}</p>
            <strong className="hero-amount">{won(report.closing)}</strong>
            <dl className="hero-breakdown thirds">
              <div>
                <dt>전달에서 이월</dt>
                <dd>{won(report.opening)}</dd>
              </div>
              <div>
                <dt>들어온 돈</dt>
                <dd>{signed(report.income)}</dd>
              </div>
              <div>
                <dt>나간 돈</dt>
                <dd>{signed(-report.expense)}</dd>
              </div>
            </dl>
          </section>

          <h3 className="group-title">
            나간 돈{' '}
            <small>
              {won(report.expense)}
              {expenseChange !== 0 && ` · 전달보다 ${won(Math.abs(expenseChange))} ${expenseChange > 0 ? '더' : '덜'} 썼어요`}
            </small>
          </h3>
          {report.expenses.length ? (
            <div className="card list">
              {report.expenses.map((group) => (
                <div className="report-group" key={group.category}>
                  <div className="report-line">
                    <b>{group.category}</b>
                    <span className="amount expense">-{won(group.amount)}</span>
                  </div>
                  <div className="bar thin">
                    <i style={{ width: `${(group.amount / report.expense) * 100}%` }} />
                  </div>
                  <ul>
                    {group.rows.map((e) => (
                      <li key={e.id}>
                        <span>
                          {formatDate(e.date)}
                          {e.memo && ` · ${e.memo}`}
                        </span>
                        <span>{won(e.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">지출이 없었어요.</div>
          )}

          <h3 className="group-title">
            들어온 돈 <small>{won(report.income)}</small>
          </h3>
          {report.income ? (
            <div className="card list">
              {report.dues.count > 0 && (
                <IncomeRow title="월회비" detail={`${report.dues.count}명 납부`} amount={report.dues.amount} />
              )}
              {report.extras.map((x) => (
                <IncomeRow key={x.id} title={x.title} detail={`추가 징수 · ${x.count}명 납부`} amount={x.amount} />
              ))}
              {report.otherIncome.map((e) => (
                <IncomeRow
                  key={e.id}
                  title={e.category}
                  detail={[formatDate(e.date), e.memo].filter(Boolean).join(' · ')}
                  amount={e.amount}
                />
              ))}
            </div>
          ) : (
            <div className="empty">들어온 돈이 없었어요.</div>
          )}

          <h3 className="group-title">모임</h3>
          <div className="stat-grid">
            <div className="card stat">
              <span>모임 횟수</span>
              <b>
                {report.sessionCount}
                <small>회</small>
              </b>
            </div>
            <div className="card stat">
              <span>평균 출석</span>
              <b>
                {report.averageAttendance}
                <small>명</small>
              </b>
            </div>
          </div>
          <p className="sub hint">
            회비는 낸 날짜와 상관없이 {Number(month.slice(5))}월 회비를 모두 더한 금액이에요. 늦게 낸 회비를 체크하면 이 달
            리포트도 바뀌어요.
          </p>
        </>
      )}
    </>
  );
}

function IncomeRow({ title, detail, amount }) {
  return (
    <div className="row">
      <div className="row-main">
        <b>{title}</b>
        <small>{detail}</small>
      </div>
      <span className="amount income">+{won(amount)}</span>
    </div>
  );
}
