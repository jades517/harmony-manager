import { useState } from 'react';
import { FileText, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Title } from '../components/Picker';
import InlineEdit from '../components/InlineEdit';
import { formatDate, monthLabel, today, won } from '../lib/format';
import Popup from '../lib/popup';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, REPORT_TAB, balanceOf } from '../lib/stats';

const FILTERS = [
  ['all', '전체'],
  ['expense', '지출'],
  ['income', '수입'],
];

// 장부: 잔액 요약 + 회비 외 수입·지출 기록. 기록은 운영진·총무만
export default function LedgerPage({ me, payments, charges, chargeMembers, ledger, setTab }) {
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState('all');
  const totals = balanceOf({
    payments: payments.rows,
    charges: charges.rows,
    chargeMembers: chargeMembers.rows,
    ledger: ledger.rows,
  });
  // 메모만 그 자리에서 고치기 (고치는 중인 기록 id)
  const [editingId, setEditingId] = useState(null);
  const saveMemo = async (e, memo) => {
    if (memo === e.memo || (await ledger.update(e.id, { memo }))) setEditingId(null);
  };
  const removeEntry = async (e) => {
    const ok = await Popup.confirm({
      title: '기록을 삭제할까요?',
      message: `${e.category} ${won(e.amount)}`,
      okText: '삭제',
      danger: true,
    });
    if (ok) ledger.remove(e.id);
  };
  const shown = ledger.rows.filter((e) => filter === 'all' || e.kind === filter);
  // 월별로 묶어서 보여줌 (이미 날짜 최신순)
  const groups = [];
  shown.forEach((e) => {
    const month = e.date.slice(0, 7);
    if (groups.at(-1)?.month !== month) groups.push({ month, rows: [] });
    groups.at(-1).rows.push(e);
  });

  return (
    <>
      <Title eyebrow="LEDGER" title="장부">
        <button className="outline" onClick={() => setTab(REPORT_TAB)}>
          <FileText size={15} /> 월별 리포트
        </button>
        {me.canManage && !creating && (
          <button className="primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> 기록 추가
          </button>
        )}
      </Title>

      <section className="hero compact">
        <p className="hero-label">현재 잔액</p>
        <strong className="hero-amount">{won(totals.balance)}</strong>
        <dl className="hero-breakdown">
          <div>
            <dt>회비</dt>
            <dd>+{won(totals.dues)}</dd>
          </div>
          <div>
            <dt>추가 징수</dt>
            <dd>+{won(totals.extra)}</dd>
          </div>
          <div>
            <dt>기타 수입</dt>
            <dd>+{won(totals.income)}</dd>
          </div>
          <div>
            <dt>지출</dt>
            <dd>-{won(totals.expense)}</dd>
          </div>
        </dl>
      </section>
      <p className="sub hint">회비와 추가 징수는 납부 체크한 만큼 자동으로 더해져요. 통장에 있던 돈은 ‘이월금’으로 넣어 주세요.</p>

      {creating && <EntryForm ledger={ledger} onDone={() => setCreating(false)} />}

      <div className="toolbar">
        <div className="segment small">
          {FILTERS.map(([key, label]) => (
            <button key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {groups.length ? (
        groups.map((g) => (
          <section key={g.month}>
            <h3 className="group-title">{monthLabel(g.month)}</h3>
            <div className="card list">
              {g.rows.map((e) => (
                <div className="row" key={e.id}>
                  <div className="row-main">
                    <b>{e.category}</b>
                    {editingId === e.id ? (
                      <InlineEdit
                        value={e.memo}
                        placeholder={`${formatDate(e.date)} 메모`}
                        onSave={(memo) => saveMemo(e, memo)}
                        onCancel={() => setEditingId(null)}
                      />
                    ) : (
                      <small>
                        {formatDate(e.date)}
                        {e.memo && ` · ${e.memo}`}
                      </small>
                    )}
                  </div>
                  <span className={`amount ${e.kind}`}>
                    {e.kind === 'expense' ? '-' : '+'}
                    {won(e.amount)}
                  </span>
                  {me.canManage && editingId !== e.id && (
                    <button className="icon-btn" aria-label="메모 수정" title="메모 수정" onClick={() => setEditingId(e.id)}>
                      <Pencil size={15} />
                    </button>
                  )}
                  {me.canManage && (
                    <button
                      className="icon-btn danger"
                      aria-label="삭제"
                      onClick={() => removeEntry(e)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))
      ) : (
        <div className="empty">기록이 없어요.</div>
      )}
    </>
  );
}

function EntryForm({ ledger, onDone }) {
  const [form, setForm] = useState({ kind: 'expense', category: EXPENSE_CATEGORIES[0], date: today(), amount: '', memo: '' });
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const categories = form.kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const ok = await ledger.insert({ ...form, amount: Number(form.amount), memo: form.memo.trim() });
    setBusy(false);
    if (ok) onDone();
  };

  return (
    <form className="card form" onSubmit={submit}>
      <div className="segment">
        {[
          ['expense', '지출', EXPENSE_CATEGORIES],
          ['income', '수입', INCOME_CATEGORIES],
        ].map(([kind, label, cats]) => (
          <button
            type="button"
            key={kind}
            className={form.kind === kind ? 'active' : ''}
            onClick={() => setForm((f) => ({ ...f, kind, category: cats[0] }))}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="form-grid">
        <label>
          분류
          <select value={form.category} onChange={set('category')}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          날짜
          <input type="date" value={form.date} onChange={set('date')} required />
        </label>
        <label>
          금액
          <input type="number" min="1" step="1" value={form.amount} onChange={set('amount')} placeholder="0" required />
        </label>
        <label className="wide">
          메모 (선택)
          <input value={form.memo} onChange={set('memo')} placeholder="예: 12/7 OO풋살장 2시간" />
        </label>
      </div>
      <div className="form-actions">
        <button type="button" className="outline" onClick={onDone}>
          <X size={14} /> 취소
        </button>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? '저장 중…' : '저장'}
        </button>
      </div>
    </form>
  );
}
