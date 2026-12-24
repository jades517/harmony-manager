import { useState } from 'react';
import { Check, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { Title } from '../components/Picker';
import useTable from '../hooks/useTable';
import { formatDate, today, won } from '../lib/format';
import Popup from '../lib/popup';
import { byName, isValid } from '../lib/stats';

const UNIT = 100; // 1인당 금액은 100원 단위로 올림
const shareOf = (total, count) => (count ? Math.ceil(total / count / UNIT) * UNIT : 0);

// 회식·이벤트 1/n 정산. 총무가 결제하고 따로 받는 돈이라 팀 장부에는 넣지 않음
export default function EventsView({ me, members, activeMembers }) {
  const events = useTable('team_events', { order: 'date', ascending: false });
  const eventMembers = useTable('team_event_members', { order: 'id' });
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);

  const error = events.error ?? eventMembers.error;
  const loading = events.loading || eventMembers.loading;
  const rows = [...events.rows].sort((a, b) => b.date.localeCompare(a.date));
  // 결제한 총무: 내가 총무면 나, 아니면 명단의 총무. 총무가 없으면 기록하는 사람
  const payer = me.role === 'treasurer' ? me.member : (members.find((m) => m.role === 'treasurer') ?? me.member);

  const save = async (event, memberIds) => {
    const saved = await events.insert(event);
    if (!saved) return;
    const added = await eventMembers.insert(
      memberIds.map((id) => ({
        event_id: saved[0].id,
        member_id: id,
        paid: id === payer?.id,
        paid_on: id === payer?.id ? today() : null,
      })),
    );
    // 참석자 저장이 실패하면 참석자 없는 기록이 남지 않게 되돌림
    if (!added) return void (await events.remove(saved[0].id));
    setCreating(false);
    setOpenId(saved[0].id);
  };

  const remove = async (event) => {
    const ok = await Popup.confirm({
      title: `'${event.title}' 기록을 삭제할까요?`,
      message: '참석자와 정산 체크도 같이 지워져요.',
      okText: '삭제',
      danger: true,
    });
    if (!ok) return;
    await events.remove(event.id);
    eventMembers.reload();
  };

  return (
    <>
      <Title eyebrow="EVENT" title="회식·이벤트" sub="총무가 결제하고 1/n로 따로 받아요. 팀 장부 잔액에는 들어가지 않아요.">
        {me.canManage && !creating && !loading && (
          <button className="primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> 새로 만들기
          </button>
        )}
      </Title>
      {error && <div className="note error">저장 오류 · {error}</div>}
      {creating && (
        <EventForm activeMembers={activeMembers} payer={payer} onSave={save} onCancel={() => setCreating(false)} />
      )}
      {loading ? (
        <div className="empty">불러오는 중…</div>
      ) : rows.length ? (
        <div className="charge-list">
          {rows.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              people={eventMembers.rows.filter((x) => x.event_id === event.id)}
              members={members}
              me={me}
              open={openId === event.id}
              onOpen={() => setOpenId(openId === event.id ? null : event.id)}
              onToggle={(x) => eventMembers.update(x.id, { paid: !x.paid, paid_on: x.paid ? null : today() })}
              onRemove={() => remove(event)}
            />
          ))}
        </div>
      ) : (
        !creating && !error && <div className="empty">회식·이벤트 기록이 없어요.</div>
      )}
    </>
  );
}

function EventCard({ event, people, members, me, open, onOpen, onToggle, onRemove }) {
  const list = people
    .map((x) => ({ ...x, name: members.find((m) => m.id === x.member_id)?.name ?? '(삭제된 회원)' }))
    .sort(byName);
  const unpaid = list.filter((x) => !x.paid);
  return (
    <div className={`card charge${open ? ' open' : ''}`}>
      <button className="charge-head" aria-expanded={open} onClick={onOpen}>
        <div className="row-main">
          <b>{event.title}</b>
          <small>
            {formatDate(event.date)} · {list.length}명 · 1인 {won(event.share)}
          </small>
        </div>
        <span className={`status ${unpaid.length ? 'warn' : 'ok'}`}>
          {unpaid.length ? `${unpaid.length}명 남음` : '정산 완료'}
        </span>
        <ChevronDown size={18} className="chevron" />
      </button>
      {open && (
        <div className="charge-body">
          <p className="sub">
            총 {won(event.total)}
            {event.memo && ` · ${event.memo}`}
            <br />
            {unpaid.length ? (
              <>
                아직 받을 돈 <b>{won(unpaid.length * event.share)}</b>
              </>
            ) : (
              '모두 보냈어요.'
            )}
          </p>
          <div className="check-grid">
            {list.map((x) => (
              <button
                key={x.id}
                className={`check${x.paid ? ' on' : ''}${x.member_id === me.id ? ' me' : ''}`}
                aria-pressed={x.paid}
                disabled={!me.canManage}
                onClick={() => onToggle(x)}
              >
                <span className="box">{x.paid && <Check size={14} strokeWidth={3} />}</span>
                {x.name}
              </button>
            ))}
          </div>
          {me.canManage && (
            <div className="form-actions">
              <button className="text-btn muted" onClick={onRemove}>
                <Trash2 size={14} /> 삭제
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EventForm({ activeMembers, payer, onSave, onCancel }) {
  const [form, setForm] = useState({ title: '', date: today(), total: '', memo: '' });
  // 결제한 총무는 처음부터 참석자로 (빠졌으면 눌러서 해제)
  const [picked, setPicked] = useState(() => new Set(payer ? [payer.id] : []));
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false); // 참석자 없이 저장을 눌렀는지
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const toggle = (id) =>
    setPicked((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const total = Number(form.total) || 0;
  const share = shareOf(total, picked.size);
  const extra = share * picked.size - total;

  const submit = async (e) => {
    e.preventDefault();
    if (!picked.size) return setTried(true);
    setBusy(true);
    await onSave({ title: form.title.trim(), date: form.date, total, share, memo: form.memo.trim() }, [...picked]);
    setBusy(false);
  };

  return (
    <form className="card form" onSubmit={submit}>
      <div className="form-grid">
        <label className="wide">
          이름
          <input value={form.title} onChange={set('title')} placeholder="예: 송년회 1차" maxLength={40} required />
        </label>
        <label>
          날짜
          <input type="date" value={form.date} onChange={set('date')} required />
        </label>
        <label>
          총 금액
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="100000000"
            value={form.total}
            onChange={set('total')}
            placeholder="320000"
            required
          />
        </label>
        <label className="wide">
          메모 (선택)
          <input value={form.memo} onChange={set('memo')} placeholder="예: 고깃집, 계좌번호" />
        </label>
      </div>
      <div className="pick-head">
        <span>
          참석자 <b>{picked.size}명</b>
        </span>
        <div className="title-actions">
          <button
            type="button"
            className="text-btn"
            onClick={() => setPicked(new Set(activeMembers.filter(isValid).map((m) => m.id)))}
          >
            유효 회원 전체
          </button>
          <button type="button" className="text-btn muted" onClick={() => setPicked(new Set())}>
            선택 해제
          </button>
        </div>
      </div>
      <div className="check-grid">
        {activeMembers.map((m) => (
          <button
            type="button"
            key={m.id}
            className={`check${picked.has(m.id) ? ' on' : ''}`}
            aria-pressed={picked.has(m.id)}
            onClick={() => toggle(m.id)}
          >
            <span className="box">{picked.has(m.id) && <Check size={14} strokeWidth={3} />}</span>
            {m.name}
          </button>
        ))}
      </div>
      {share > 0 && (
        <p className="msg">
          1인당 <b>{won(share)}</b>
          {extra > 0 && ` · ${UNIT}원 단위로 올려서 ${won(extra)}이 남아요`}
        </p>
      )}
      {tried && !picked.size && (
        <p className="msg error" role="alert">
          참석자를 골라 주세요.
        </p>
      )}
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
