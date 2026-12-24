import { useState } from 'react';
import { Check, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import Picker, { Title } from '../components/Picker';
import MemberTags, { TagLegend } from '../components/MemberTags';
import { formatDate, monthLabel, shiftMonth, sum, thisMonth, today, won } from '../lib/format';
import Popup from '../lib/popup';
import { STATUS, inRoster, isValid } from '../lib/stats';
import EventsView from './EventsView';

const VIEWS = ['월별', '연간', '회식·이벤트'];
const FILTERS = ['전체', '미납', '납부'];

// 회비: 월별 납부 체크 + 연간 현황 + 추가 징수 + 회식·이벤트 정산. 체크는 운영진·총무만
export default function DuesPage(props) {
  const [view, setView] = useState('월별');
  return (
    <>
      <Title eyebrow="DUES" title="회비">
        <div className="segment">
          {VIEWS.map((v) => (
            <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
              {v}
            </button>
          ))}
        </div>
      </Title>
      {view === '회식·이벤트' ? (
        <EventsView {...props} />
      ) : (
        <>
          <TagLegend />
          {view === '월별' ? <MonthlyDues {...props} /> : <YearlyDues {...props} />}
          <ExtraCharges {...props} />
        </>
      )}
    </>
  );
}

function MonthlyDues({ me, members, payments }) {
  const [month, setMonth] = useState(thisMonth());
  const [filter, setFilter] = useState('전체');
  const paidOf = (memberId) => payments.rows.find((p) => p.month === month && p.member_id === memberId);
  // 회비 대상: 유효 회원 + 이 달에 냈지만 지금은 휴식·탈퇴인 사람
  const roster = members.filter((m) => isValid(m) || paidOf(m.id));
  const paid = roster.filter((m) => paidOf(m.id));
  const expected = sum(roster.filter(isValid), (m) => m.monthly_fee);
  const resting = members.filter((m) => m.status === 'resting' && !paidOf(m.id));
  const collected = sum(paid, (m) => paidOf(m.id).amount);
  const shown = roster.filter((m) => filter === '전체' || (filter === '납부') === Boolean(paidOf(m.id)));

  const toggle = async (member) => {
    const payment = paidOf(member.id);
    if (!payment) {
      payments.insert({ member_id: member.id, month, amount: member.monthly_fee, paid_on: today() });
      return;
    }
    const ok = await Popup.confirm({
      title: '납부 기록을 취소할까요?',
      message: `${member.name}님 · ${monthLabel(month)}`,
      okText: '납부 취소',
      cancelText: '닫기',
      danger: true,
    });
    if (ok) payments.remove(payment.id);
  };

  return (
    <>
      <div className="toolbar">
        <Picker
          label={monthLabel(month)}
          onPrev={() => setMonth(shiftMonth(month, -1))}
          onNext={() => setMonth(shiftMonth(month, 1))}
        />
        <div className="segment small">
          {FILTERS.map((f) => (
            <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
      </div>
      <div className="card summary">
        <div>
          <span>납부</span>
          <b>
            {paid.length}
            <small> / {roster.length}명</small>
          </b>
        </div>
        <div>
          <span>걷은 금액</span>
          <b>{won(collected)}</b>
        </div>
        <div>
          <span>남은 금액</span>
          <b className="warn">{won(Math.max(expected - collected, 0))}</b>
        </div>
      </div>
      {shown.length ? (
        <div className="card list">
          {shown.map((m) => {
            const payment = paidOf(m.id);
            return (
              <div className={`row${m.id === me.member?.id ? ' me' : ''}`} key={m.id}>
                <div className="row-main">
                  <b>
                    {m.name}
                    <MemberTags member={m} />
                  </b>
                  <small>{payment ? `${formatDate(payment.paid_on)} 납부 · ${won(payment.amount)}` : won(m.monthly_fee)}</small>
                </div>
                {me.canManage ? (
                  <button className={`pay-btn${payment ? ' on' : ''}`} onClick={() => toggle(m)}>
                    {payment ? (
                      <>
                        <Check size={14} strokeWidth={3} /> 납부
                      </>
                    ) : (
                      '미납'
                    )}
                  </button>
                ) : (
                  <span className={`status ${payment ? 'ok' : 'warn'}`}>{payment ? '납부' : '미납'}</span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty">{filter === '미납' ? '모두 냈어요! 🎉' : '해당하는 회원이 없어요.'}</div>
      )}
      {resting.length > 0 && (
        <p className="sub hint">
          {STATUS.resting} 중이라 회비 대상에서 빠진 회원: {resting.map((m) => m.name).join(', ')}
        </p>
      )}
    </>
  );
}

// 회원 × 12개월 납부 표
function YearlyDues({ me, members, payments }) {
  const [year, setYear] = useState(Number(today().slice(0, 4)));
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  const paidSet = new Set(payments.rows.map((p) => `${p.member_id}|${p.month}`));
  const yearPayments = payments.rows.filter((p) => p.month.startsWith(String(year)));
  const roster = members.filter((m) => inRoster(m) || yearPayments.some((p) => p.member_id === m.id));

  return (
    <>
      <div className="toolbar">
        <Picker label={`${year}년`} onPrev={() => setYear(year - 1)} onNext={() => setYear(year + 1)} />
        <span className="sub">올해 회비 수입 {won(sum(yearPayments, (p) => p.amount))}</span>
      </div>
      {roster.length ? (
        <div className="card grid-wrap">
          <table className="dues-grid">
            <thead>
              <tr>
                <th>이름</th>
                {months.map((m) => (
                  <th key={m}>{Number(m.slice(5))}월</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {roster.map((member) => (
                <tr key={member.id} className={member.id === me.member?.id ? 'me' : ''}>
                  <th>
                    {member.name}
                    <MemberTags member={member} />
                  </th>
                  {months.map((m) => (
                    <td key={m}>{paidSet.has(`${member.id}|${m}`) ? <Check size={14} strokeWidth={3} /> : null}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">명단이 비어 있어요.</div>
      )}
    </>
  );
}

// 추가 징수: 구장비가 모자랄 때 대상자만 따로 걷기
function ExtraCharges({ me, members, activeMembers, charges, chargeMembers }) {
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);

  const removeCharge = async (charge) => {
    const ok = await Popup.confirm({ title: `'${charge.title}'을(를) 삭제할까요?`, okText: '삭제', danger: true });
    if (!ok) return;
    await charges.remove(charge.id);
    chargeMembers.reload();
  };

  return (
    <>
      <Title eyebrow="EXTRA" title="추가 징수" sub="구장비가 모자랄 때 대상자만 따로 걷는 돈이에요.">
        {me.canManage && !creating && (
          <button className="primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> 새로 만들기
          </button>
        )}
      </Title>
      {creating && (
        <ChargeForm
          activeMembers={activeMembers}
          onCancel={() => setCreating(false)}
          onSave={async (charge, memberIds) => {
            const rows = await charges.insert(charge);
            if (!rows) return;
            if (memberIds.length) {
              await chargeMembers.insert(memberIds.map((id) => ({ charge_id: rows[0].id, member_id: id })));
            }
            setCreating(false);
            setOpenId(rows[0].id);
          }}
        />
      )}
      {charges.rows.length ? (
        <div className="charge-list">
          {charges.rows.map((c) => {
            const targets = chargeMembers.rows.filter((x) => x.charge_id === c.id);
            const paidCount = targets.filter((x) => x.paid).length;
            const open = openId === c.id;
            const nameOf = (id) => members.find((m) => m.id === id)?.name ?? '(삭제된 회원)';
            const sorted = [...targets].sort((a, b) => nameOf(a.member_id).localeCompare(nameOf(b.member_id), 'ko'));
            return (
              <div className={`card charge${open ? ' open' : ''}`} key={c.id}>
                <button className="charge-head" onClick={() => setOpenId(open ? null : c.id)}>
                  <div className="row-main">
                    <b>{c.title}</b>
                    <small>
                      {formatDate(c.date)} · 1인 {won(c.amount)}
                      {c.memo && ` · ${c.memo}`}
                    </small>
                  </div>
                  <span className={`status ${paidCount === targets.length ? 'ok' : 'warn'}`}>
                    {paidCount}/{targets.length}명
                  </span>
                  <ChevronDown size={18} className="chevron" />
                </button>
                {open && (
                  <div className="charge-body">
                    <div className="check-grid">
                      {sorted.map((x) => (
                        <button
                          key={x.id}
                          className={`check${x.paid ? ' on' : ''}${x.member_id === me.member?.id ? ' me' : ''}`}
                          disabled={!me.canManage}
                          onClick={() =>
                            chargeMembers.update(x.id, { paid: !x.paid, paid_on: x.paid ? null : today() })
                          }
                        >
                          <span className="box">{x.paid && <Check size={14} strokeWidth={3} />}</span>
                          {nameOf(x.member_id)}
                        </button>
                      ))}
                    </div>
                    <p className="sub">
                      걷은 금액 {won(paidCount * c.amount)} / {won(targets.length * c.amount)}
                    </p>
                    {me.canManage && (
                      <div className="form-actions">
                        <button
                          className="text-btn muted"
                          onClick={() => removeCharge(c)}
                        >
                          <Trash2 size={14} /> 삭제
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        !creating && <div className="empty">추가 징수 기록이 없어요.</div>
      )}
    </>
  );
}

function ChargeForm({ activeMembers, onSave, onCancel }) {
  const [form, setForm] = useState({ title: '', date: today(), amount: '', memo: '' });
  const [picked, setPicked] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const togglePick = (id) =>
    setPicked((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const submit = async (e) => {
    e.preventDefault();
    if (
      !picked.size &&
      !(await Popup.confirm({ title: '대상자를 아무도 고르지 않았어요', message: '그래도 만들까요?', okText: '만들기' }))
    )
      return;
    setBusy(true);
    await onSave(
      { title: form.title.trim(), date: form.date, amount: Number(form.amount), memo: form.memo.trim() },
      [...picked],
    );
    setBusy(false);
  };

  return (
    <form className="card form" onSubmit={submit}>
      <div className="form-grid">
        <label className="wide">
          이름
          <input value={form.title} onChange={set('title')} placeholder="예: 12월 실내풋살장 부족분" required />
        </label>
        <label>
          날짜
          <input type="date" value={form.date} onChange={set('date')} required />
        </label>
        <label>
          1인당 금액
          <input type="number" min="0" step="1000" value={form.amount} onChange={set('amount')} placeholder="5000" required />
        </label>
        <label className="wide">
          메모 (선택)
          <input value={form.memo} onChange={set('memo')} />
        </label>
      </div>
      <div className="pick-head">
        <span>
          대상자 <b>{picked.size}명</b>
          {form.amount ? ` · 총 ${won(picked.size * Number(form.amount))}` : ''}
        </span>
        <div className="title-actions">
          <button
            type="button"
            className="text-btn"
            onClick={() => setPicked(new Set(activeMembers.filter(isValid).map((m) => m.id)))}
          >
            {STATUS.valid} 회원 전체
          </button>
          <button type="button" className="text-btn muted" onClick={() => setPicked(new Set())}>
            선택 해제
          </button>
        </div>
      </div>
      <div className="check-grid">
        {activeMembers.map((m) => (
          <button type="button" key={m.id} className={`check${picked.has(m.id) ? ' on' : ''}`} onClick={() => togglePick(m.id)}>
            <span className="box">{picked.has(m.id) && <Check size={14} strokeWidth={3} />}</span>
            {m.name}
            <MemberTags member={m} />
          </button>
        ))}
      </div>
      <div className="form-actions">
        <button type="button" className="outline" onClick={onCancel}>
          <X size={14} /> 취소
        </button>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? '저장 중…' : '만들기'}
        </button>
      </div>
    </form>
  );
}
