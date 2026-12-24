import { useState } from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import Picker, { Title } from '../components/Picker';
import { formatDate, today } from '../lib/format';
import Popup from '../lib/popup';
import { attendanceRanking, inRoster, isValid, yearsOf } from '../lib/stats';
import MemberTags from '../components/MemberTags';
import InlineEdit from '../components/InlineEdit';

const MEDALS = ['🥇', '🥈', '🥉'];

// 출석: 모임한 날을 고르고(또는 추가하고) 명단에서 온 사람을 체크. 체크는 운영진·총무만
export default function AttendancePage({ me, members, activeMembers, sessions, attendance }) {
  const now = today();
  const years = yearsOf(
    sessions.rows.map((s) => s.date),
    now.slice(0, 4),
  );
  const [year, setYear] = useState(Number(now.slice(0, 4)));
  const yearSessions = sessions.rows.filter((s) => s.date.startsWith(String(year))).reverse();
  const [pickedId, setPickedId] = useState(null);
  const session = yearSessions.find((s) => s.id === pickedId) ?? yearSessions[0] ?? null;
  const [newDate, setNewDate] = useState(now);
  const [newMemo, setNewMemo] = useState('');

  const ranking = attendanceRanking({ year, members, sessions: sessions.rows, attendance: attendance.rows });
  const countOf = (sessionId) => attendance.rows.filter((a) => a.session_id === sessionId).length;
  const records = session ? attendance.rows.filter((a) => a.session_id === session.id) : [];
  const recordOf = (memberId) => records.find((a) => a.member_id === memberId);
  // 명단: 유효·휴식 회원 + 그날 출석했지만 지금은 탈퇴한 사람
  const roster = members.filter((m) => inRoster(m) || recordOf(m.id));
  const attendees = roster.filter((m) => recordOf(m.id));

  const moveYear = (n) => {
    setYear(year + n);
    setPickedId(null);
  };

  const addSession = async () => {
    const existing = sessions.rows.find((s) => s.date === newDate);
    if (!existing) {
      const rows = await sessions.insert({ date: newDate, memo: newMemo.trim() });
      if (!rows) return;
      setPickedId(rows[0].id);
    } else setPickedId(existing.id);
    setYear(Number(newDate.slice(0, 4)));
    setNewMemo('');
  };

  const removeSession = async () => {
    const ok = await Popup.confirm({
      title: `${formatDate(session.date)} 모임을 삭제할까요?`,
      message: records.length ? `출석 기록 ${records.length}명도 같이 지워져요.` : '',
      okText: '삭제',
      danger: true,
    });
    if (!ok) return;
    await sessions.remove(session.id);
    // 연결된 출석 기록은 DB에서 함께 지워지므로 다시 불러옴
    attendance.reload();
    setPickedId(null);
  };

  // 모임 메모를 그 자리에서 고치기
  const [editingMemo, setEditingMemo] = useState(false);
  const saveMemo = async (memo) => {
    if (memo === session.memo || (await sessions.update(session.id, { memo }))) setEditingMemo(false);
  };

  const toggle = (member) => {
    const record = recordOf(member.id);
    if (record) attendance.remove(record.id);
    else attendance.insert({ session_id: session.id, member_id: member.id });
  };

  const checkAll = () => {
    // 전원 체크는 유효 회원만 (휴식 회원은 온 날만 따로 체크)
    const missing = roster.filter((m) => isValid(m) && !recordOf(m.id));
    if (missing.length) attendance.insert(missing.map((m) => ({ session_id: session.id, member_id: m.id })));
  };

  return (
    <>
      <Title eyebrow="ATTENDANCE" title="출석체크" sub={me.canManage ? '모임한 날을 고르고 온 사람을 눌러 체크하세요.' : '모임별 출석 현황이에요.'}>
        <Picker label={`${year}년`} onPrev={() => moveYear(-1)} onNext={() => moveYear(1)} nextDisabled={year >= years[0]} />
      </Title>

      {me.canManage && (
        <div className="card form inline">
          <label>
            모임 날짜
            <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} required />
          </label>
          <label className="grow">
            메모 (선택)
            <input value={newMemo} onChange={(e) => setNewMemo(e.target.value)} placeholder="예: 19:00 ○○실내풋살장" />
          </label>
          <button className="primary" onClick={addSession} disabled={!newDate}>
            <Plus size={16} /> 모임일 추가
          </button>
        </div>
      )}

      {yearSessions.length ? (
        <div className="chips scroll">
          {yearSessions.map((s) => (
            <button
              key={s.id}
              className={`chip${session?.id === s.id ? ' active' : ''}`}
              onClick={() => {
                setPickedId(s.id);
                setEditingMemo(false);
              }}
            >
              {formatDate(s.date)}
              <small>{countOf(s.id)}명</small>
            </button>
          ))}
        </div>
      ) : (
        <div className="empty">{year}년 모임 기록이 없어요.</div>
      )}

      {session && (
        <section className="card session">
          <div className="session-head">
            <div>
              <h3>{formatDate(session.date)}</h3>
              {editingMemo ? (
                <InlineEdit
                  value={session.memo}
                  placeholder="예: 19:00 ○○실내풋살장"
                  onSave={saveMemo}
                  onCancel={() => setEditingMemo(false)}
                />
              ) : (
                (session.memo || me.canManage) && (
                  <p className="session-memo">
                    {session.memo || '메모 없음'}
                    {me.canManage && (
                      <button className="icon-btn" aria-label="메모 수정" onClick={() => setEditingMemo(true)}>
                        <Pencil size={13} />
                      </button>
                    )}
                  </p>
                )
              )}
              <p className="sub">
                출석 <b>{attendees.length}명</b>
                {me.canManage && ` / 명단 ${roster.length}명`}
              </p>
            </div>
            {me.canManage && (
              <div className="title-actions">
                <button className="outline" onClick={checkAll}>
                  전원 체크
                </button>
                <button className="icon-btn danger" title="모임 삭제" aria-label="모임 삭제" onClick={removeSession}>
                  <Trash2 size={17} />
                </button>
              </div>
            )}
          </div>
          {me.canManage ? (
            roster.length ? (
              <div className="check-grid">
                {roster.map((m) => (
                  <button key={m.id} className={`check${recordOf(m.id) ? ' on' : ''}`} onClick={() => toggle(m)}>
                    <span className="box">{recordOf(m.id) && <Check size={14} strokeWidth={3} />}</span>
                    {m.name}
                    <MemberTags member={m} />
                  </button>
                ))}
              </div>
            ) : (
              <div className="empty">명단이 비어 있어요. 회원 메뉴에서 팀원을 먼저 추가하세요.</div>
            )
          ) : attendees.length ? (
            <div className="chips">
              {attendees.map((m) => (
                <span className={`chip static${m.id === me.member?.id ? ' active' : ''}`} key={m.id}>
                  {m.name}
                </span>
              ))}
            </div>
          ) : (
            <div className="empty">아직 체크된 사람이 없어요.</div>
          )}
        </section>
      )}

      <Title eyebrow="RANKING" title={`${year} 출석 순위`} sub={`모임 ${ranking.total}회 기준 · 연말 출석왕 선정용`} />
      {ranking.total ? (
        <div className="card list ranking">
          {ranking.list.map((r) => (
            <div className={`row${r.member.id === me.member?.id ? ' me' : ''}`} key={r.member.id}>
              <span className="rank">{r.count && r.rank <= 3 ? MEDALS[r.rank - 1] : r.rank}</span>
              <div className="row-main">
                <b>
                  {r.member.name}
                  <MemberTags member={r.member} />
                </b>
                <div className="bar thin">
                  <i style={{ width: `${(r.count / ranking.total) * 100}%` }} />
                </div>
              </div>
              <span className="count">
                {r.count}회<small> · {Math.round((r.count / ranking.total) * 100)}%</small>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">{year}년 출석 기록이 없어요.</div>
      )}
      {!activeMembers.length && !me.canManage && <div className="note">아직 명단이 등록되지 않았어요.</div>}
    </>
  );
}
