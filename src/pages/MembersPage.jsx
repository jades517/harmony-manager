import { useEffect, useState } from 'react';
import { KeyRound, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { Title } from '../components/Picker';
import MemberTags, { TagLegend, statusClass, statusTitle } from '../components/MemberTags';
import { ROLE_LABEL, roleClass } from '../components/Header';
import { initials, won } from '../lib/format';
import Popup from '../lib/popup';
import { PLAN, PLAN_FEE, STATUS, TITLE, inRoster } from '../lib/stats';
import { supabase } from '../lib/supabase';

const DEFAULT_FEE = PLAN_FEE.twice;

const STATUS_HINT = {
  valid: '월회비 대상',
  resting: '쉬는 중 · 월회비 대상 아님',
  left: '명단에서 빠짐 · 로그인 불가 · 지난 기록은 남음',
};

// 회원: 팀 명단 관리. 운영진은 회원에게 아이디·비밀번호와 권한(회원/총무/운영진)을 줌
export default function MembersPage(props) {
  const { me, members } = props;
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  // 운영진만: 회원별 아이디 (아이디는 명단에서 공개되지 않아 함수로 따로 받음)
  const [logins, setLogins] = useState({});
  const loadLogins = async () => {
    if (!me.canManage) return;
    const { data } = await supabase.rpc('mgr_logins');
    setLogins(Object.fromEntries((data ?? []).map((x) => [x.member_id, x.login_id])));
  };
  useEffect(() => {
    loadLogins();
  }, [me.canManage]);

  const groups = Object.keys(STATUS).map((status) => ({
    status,
    rows: members.filter((m) => m.status === status),
  }));
  const valid = groups[0].rows;
  const count = (plan) => valid.filter((m) => m.plan === plan).length;
  const summary = [
    `${STATUS.valid} ${valid.length}명 (${PLAN.twice} ${count('twice')} · ${PLAN.once} ${count('once')})`,
    ...groups
      .slice(1)
      .filter((g) => g.rows.length)
      .map((g) => `${STATUS[g.status]} ${g.rows.length}명`),
  ].join(' · ');
  const editors = members.filter((m) => m.role !== 'member');
  const formProps = { ...props, logins, onSaved: loadLogins };

  const renderRow = (m) =>
    editingId === m.id ? (
      <MemberForm key={m.id} {...formProps} member={m} onDone={() => setEditingId(null)} />
    ) : (
      <div className={`row${m.id === me.id ? ' me' : ''}`} key={m.id}>
        {/* 아바타 색 = 상태 (유효 주2회·주1회 / 휴식 / 탈퇴) */}
        <span className={`avatar small ${statusClass(m)}`} title={statusTitle(m)}>
          {initials(m.name)}
        </span>
        <div className="row-main">
          <b>
            {m.name}
            <MemberTags member={m} hideValid />
            {m.role !== 'member' && <em className={`role-badge ${roleClass(m.role)}`}>{ROLE_LABEL[m.role]}</em>}
          </b>
          {/* 아이디(운영진만)와 메모. 둘 다 없으면 줄을 비움 */}
          {(me.canManage || m.memo) && (
            <small>
              {[me.canManage && (logins[m.id] ? `아이디 ${logins[m.id]}` : '아이디 없음'), m.memo]
                .filter(Boolean)
                .join(' · ')}
            </small>
          )}
        </div>
        {me.canManage && (
          <button className="icon-btn" aria-label="수정" onClick={() => setEditingId(m.id)}>
            <Pencil size={15} />
          </button>
        )}
      </div>
    );

  return (
    <>
      <Title eyebrow="MEMBERS" title="팀 명단" sub={summary}>
        {me.canManage && !adding && (
          <>
            <button className="outline" onClick={() => setAdding('bulk')}>
              <Users size={15} /> 여러 명 추가
            </button>
            <button className="primary" onClick={() => setAdding('one')}>
              <Plus size={16} /> 팀원 추가
            </button>
          </>
        )}
      </Title>
      <TagLegend />
      {adding === 'one' && <MemberForm {...formProps} onDone={() => setAdding(false)} />}
      {adding === 'bulk' && <BulkAdd {...formProps} onDone={() => setAdding(false)} />}
      {!members.length && <div className="empty">명단이 비어 있어요.</div>}
      {groups
        .filter((g) => g.rows.length)
        .map((g) => (
          <section key={g.status}>
            <h3 className="group-title">
              {STATUS[g.status]} <small>{g.rows.length}명 · {STATUS_HINT[g.status]}</small>
            </h3>
            <div className={`card list${g.status === 'left' ? ' muted' : ''}`}>{g.rows.map(renderRow)}</div>
          </section>
        ))}
      <p className="sub hint">
        수정 권한: {editors.map((m) => `${m.name}(${ROLE_LABEL[m.role]})`).join(', ') || '없음'}
        {me.canManage && ' · 아이디와 권한은 이름 옆 연필을 눌러 정해요.'}
      </p>
    </>
  );
}

// 여러 명 한 번에 추가: 한 줄에 한 명. 운영진은 '이름, 아이디, 비밀번호'로 로그인까지 한 번에
function BulkAdd({ me, members, membersTable, onSaved, onDone }) {
  const [text, setText] = useState('');
  const [plan, setPlan] = useState('twice');
  const [fee, setFee] = useState(DEFAULT_FEE);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  // 탈퇴한 회원과는 이름이 같아도 됨
  const existing = new Set(members.filter(inRoster).map((m) => m.name));
  const lines = text
    .split('\n')
    .map((line) => line.split(/[,\t]/).map((x) => x.trim()))
    .filter(([name]) => name)
    .map(([name, loginId = '', password = '']) => ({ name, loginId: me.canManage ? loginId : '', password }));
  const fresh = lines.filter((l) => !existing.has(l.name));
  const duplicates = lines.filter((l) => existing.has(l.name));

  const submit = async (e) => {
    e.preventDefault();
    if (!fresh.length) return;
    setBusy(true);
    const rows = await membersTable.insert(
      fresh.map((l) => ({ name: l.name, plan, monthly_fee: Number(fee), status: 'valid', memo: '' })),
    );
    if (!rows) return setBusy(false);
    // 로그인 정보가 있는 줄만 아이디 만들기
    const failed = [];
    for (const l of fresh.filter((x) => x.loginId)) {
      const row = rows.find((r) => r.name === l.name);
      const { error } = await supabase.rpc('mgr_set_login', {
        p_member: row.id,
        p_login_id: l.loginId,
        p_password: l.password,
      });
      if (error) failed.push(`${l.name}: ${error.message}`);
    }
    await onSaved();
    setBusy(false);
    setResult({ added: rows.length, failed });
  };

  if (result) {
    return (
      <div className="card form">
        <p className="msg">{result.added}명을 추가했어요.</p>
        {result.failed.length > 0 && (
          <p className="msg error">
            로그인 설정 실패 (연필을 눌러 다시 설정해 주세요)
            <br />
            {result.failed.join('\n')}
          </p>
        )}
        <div className="form-actions">
          <button className="primary" onClick={onDone}>
            닫기
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="card form editing" onSubmit={submit}>
      <label>
        {me.canManage ? '한 줄에 한 명 · 이름만 또는 「이름, 아이디, 비밀번호」' : '한 줄에 한 명씩 이름'}
        <textarea
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={me.canManage ? '홍길동, hong12, 1234\n김철수\n이영희, lee99, 5678' : '홍길동\n김철수\n이영희'}
          autoFocus
        />
      </label>
      <div className="form-grid">
        <div className="field">
          <span>참석 유형 (모두 같게)</span>
          <Segment
            options={PLAN}
            value={plan}
            onChange={(next) => {
              setPlan(next);
              setFee(PLAN_FEE[next]);
            }}
          />
        </div>
        <label>
          월회비 (모두 같게)
          <input type="number" min="0" step="1000" value={fee} onChange={(e) => setFee(e.target.value)} required />
        </label>
      </div>
      <p className="sub">
        추가될 사람 <b>{fresh.length}명</b>
        {duplicates.length > 0 && ` · 이미 명단에 있어 건너뜀: ${duplicates.map((l) => l.name).join(', ')}`}
        <br />
        다른 사람은 추가한 뒤 연필을 눌러 하나씩 바꾸면 돼요.
      </p>
      <div className="form-actions">
        <button type="button" className="outline" onClick={onDone}>
          <X size={14} /> 취소
        </button>
        <button type="submit" className="primary" disabled={busy || !fresh.length}>
          {busy ? '추가 중…' : `${fresh.length}명 추가`}
        </button>
      </div>
    </form>
  );
}

// { key: 라벨 } 중 하나를 고르는 버튼 묶음
function Segment({ options, value, onChange }) {
  return (
    <div className="segment">
      {Object.entries(options).map(([key, label]) => (
        <button type="button" key={key} className={value === key ? 'active' : ''} onClick={() => onChange(key)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function MemberForm({ me, member, members, membersTable, attendance, payments, chargeMembers, logins, onSaved, onDone }) {
  const [form, setForm] = useState({
    name: member?.name ?? '',
    monthly_fee: member?.monthly_fee ?? DEFAULT_FEE,
    memo: member?.memo ?? '',
    status: member?.status ?? 'valid',
    plan: member?.plan ?? 'twice',
    title: member?.title ?? '',
    injured: member?.injured ?? false,
  });
  // 운영진·총무만 보는 로그인 칸
  const savedLogin = (member && logins[member.id]) || '';
  const [account, setAccount] = useState({ loginId: savedLogin, password: '', role: member?.role ?? 'member' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setAcc = (key) => (e) => setAccount((a) => ({ ...a, [key]: e.target.value }));
  const hasRecords =
    member && [attendance, payments, chargeMembers].some((t) => t.rows.some((r) => r.member_id === member.id));

  // 같은 이름의 다른 회원(탈퇴 제외)이 있으면 경고 (아이디와 달리 이름은 중복을 막지 않음)
  // 저장 중에는 방금 추가된 본인이 명단에 들어오므로 비교하지 않음
  const sameName = !busy && members.some((m) => inRoster(m) && m.id !== member?.id && m.name === form.name.trim());

  const submit = async (e) => {
    e.preventDefault();
    if (
      sameName &&
      !(await Popup.confirm({
        title: `'${form.name.trim()}' 이름의 회원이 이미 있어요`,
        message: '그래도 저장할까요?',
        okText: '저장',
      }))
    )
      return;
    setBusy(true);
    setError('');
    const values = {
      ...form,
      name: form.name.trim(),
      memo: form.memo.trim(),
      monthly_fee: Number(form.monthly_fee),
      title: form.title || null,
    };
    const saved = member ? await membersTable.update(member.id, values) : await membersTable.insert(values);
    if (!saved) return setBusy(false);
    const id = member?.id ?? saved[0].id;
    // 새 팀원은 이미 명단에 추가됐으므로, 로그인 설정이 실패하면 폼을 닫고 알림 (다시 저장하면 중복 추가되므로)
    const fail = async (message) => {
      if (member) {
        setError(message);
        setBusy(false);
        return;
      }
      await onSaved();
      await Popup.alert({
        title: '로그인 설정은 실패했어요',
        message: `${values.name}님은 명단에 추가했어요.\n${message}\n연필을 눌러 다시 설정해 주세요.`,
      });
      onDone();
    };

    // 아이디·비밀번호·권한 (운영진만, 바뀐 것만)
    if (me.canManage) {
      const loginId = account.loginId.trim().toLowerCase();
      if (loginId !== savedLogin || account.password) {
        if (!loginId && savedLogin) {
          const ok = await Popup.confirm({ title: `${values.name}님의 로그인을 없앨까요?`, okText: '없애기', danger: true });
          if (!ok) return setBusy(false);
        }
        const { error } = await supabase.rpc('mgr_set_login', {
          p_member: id,
          p_login_id: loginId,
          p_password: account.password,
        });
        if (error) return fail(error.message);
      }
      if (account.role !== (member?.role ?? 'member')) {
        const { error } = await supabase.rpc('mgr_set_role', { p_member: id, p_role: account.role });
        if (error) return fail(error.message);
      }
      // 내 비밀번호를 바꾸면 내 로그인도 끊기므로 새 정보로 다시 로그인
      if (id === me.id && account.password) {
        await Popup.alert({
          title: '로그인 정보를 바꿨어요',
          message: `아이디: ${loginId}\n\n새 비밀번호로 다시 로그인해 주세요.`,
          dismissible: false,
        });
        window.location.reload();
        return;
      }
      await Promise.all([onSaved(), membersTable.reload()]);
      if (account.password) {
        // 비밀번호는 다시 볼 수 없으므로 바깥을 잘못 눌러 닫히지 않게
        await Popup.alert({
          title: `${values.name}님의 로그인 정보`,
          message: `아이디: ${loginId}\n비밀번호: ${account.password}\n\n이 내용을 본인에게 전달해 주세요.`,
          dismissible: false,
        });
      }
    }
    setBusy(false);
    onDone();
  };

  const remove = async () => {
    const ok = await Popup.confirm({ title: `${member.name}님을 명단에서 삭제할까요?`, okText: '삭제', danger: true });
    if (!ok) return;
    if (await membersTable.remove(member.id)) onDone();
  };

  return (
    <form className="card form editing" onSubmit={submit}>
      <div className="form-grid">
        <label>
          이름
          <input value={form.name} onChange={set('name')} maxLength={20} required autoFocus />
          {sameName && <small className="warn">같은 이름의 회원이 이미 있어요</small>}
        </label>
        <label>
          월회비
          <input type="number" min="0" step="1000" value={form.monthly_fee} onChange={set('monthly_fee')} required />
        </label>
        <div className="field">
          <span>상태</span>
          <Segment options={STATUS} value={form.status} onChange={(status) => setForm((f) => ({ ...f, status }))} />
          <small>{STATUS_HINT[form.status]}</small>
        </div>
        {form.status === 'valid' && (
          <div className="field">
            <span>참석 유형</span>
            {/* 참석 유형을 바꾸면 월회비도 그 유형의 기본 금액으로 */}
            <Segment
              options={PLAN}
              value={form.plan}
              onChange={(plan) => setForm((f) => ({ ...f, plan, monthly_fee: PLAN_FEE[plan] }))}
            />
            <small>
              {PLAN.twice} {won(PLAN_FEE.twice)} · {PLAN.once} {won(PLAN_FEE.once)} 자동 · 목록에서는 색으로 구분
            </small>
          </div>
        )}
        <div className="field">
          <span>직책 배지</span>
          <Segment options={TITLE} value={form.title} onChange={(title) => setForm((f) => ({ ...f, title }))} />
          <small>표시용이에요. 권한과는 상관없어요</small>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={form.injured}
            onChange={(e) => setForm((f) => ({ ...f, injured: e.target.checked }))}
          />
          부상 중 <small>(배지로 표시만 해요)</small>
        </label>
        <label className="wide">
          메모 (선택)
          <input
            value={form.memo}
            onChange={set('memo')}
            placeholder={form.status === 'resting' ? '예: 무릎 부상, 2월까지 휴식' : '예: 12월 입단'}
          />
        </label>
      </div>

      {me.canManage && (
        <fieldset className="account">
          <legend>
            <KeyRound size={14} /> 로그인 (운영진·총무만 보여요)
          </legend>
          <div className="form-grid">
            <label>
              아이디
              <input
                value={account.loginId}
                onChange={setAcc('loginId')}
                placeholder="예: hong12"
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
              />
            </label>
            <label>
              {savedLogin ? '새 비밀번호' : '비밀번호'}
              <input
                value={account.password}
                onChange={setAcc('password')}
                placeholder={savedLogin ? '바꿀 때만 입력' : '4자 이상'}
                autoComplete="new-password"
              />
            </label>
            <div className="field">
              <span>권한 (회장·부회장·총무는 모두 운영진 권한)</span>
              <Segment options={ROLE_LABEL} value={account.role} onChange={(role) => setAccount((a) => ({ ...a, role }))} />
            </div>
          </div>
          <small>아이디는 영문 소문자·숫자로 3~20자. 비우고 저장하면 로그인을 없애요. 비밀번호는 본인이 나중에 바꿀 수 있어요.</small>
        </fieldset>
      )}

      {error && <p className="msg error">{error}</p>}
      <div className="form-actions">
        {member && member.id !== me.id && (
          <button
            type="button"
            className="text-btn muted push-left"
            onClick={remove}
            disabled={hasRecords}
            title={hasRecords ? `출석·회비 기록이 있어 삭제할 수 없어요. 상태를 '${STATUS.left}'로 바꿔 주세요.` : ''}
          >
            <Trash2 size={14} /> {hasRecords ? `기록이 있어 삭제 불가 (${STATUS.left}로 바꾸세요)` : '삭제'}
          </button>
        )}
        <button type="button" className="outline" onClick={onDone}>
          <X size={14} /> 취소
        </button>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? '저장 중…' : member ? '저장' : '추가'}
        </button>
      </div>
    </form>
  );
}
