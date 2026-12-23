import { PLAN, STATUS, TITLE } from '../lib/stats';

// 상태 색 클래스: 유효는 참석 유형(plan-twice·plan-once), 그 외는 resting·left
export const statusClass = (m) => (m.status === 'valid' ? `plan-${m.plan}` : m.status);
export const statusTitle = (m) => (m.status === 'valid' ? `${STATUS.valid} · ${PLAN[m.plan]}` : STATUS[m.status]);

// 이름 옆 표시: 직책(감독·코치) + 상태. 유효 회원은 글자는 '유효'로 같고 참석 유형은 색으로 구분
// hideValid: 아바타 색으로 이미 상태를 보여주는 곳에서는 유효 배지를 생략 (휴식·탈퇴만 표시)
export default function MemberTags({ member, hideValid = false }) {
  return (
    <>
      {member.title && <em className={`title-badge ${member.title}`}>{TITLE[member.title]}</em>}
      {member.injured && <em className="tag injured">부상</em>}
      {!(hideValid && member.status === 'valid') && (
        <em className={`tag ${statusClass(member)}`} title={statusTitle(member)}>
          {STATUS[member.status]}
        </em>
      )}
    </>
  );
}

// 색 안내: 유효(주2회) · 유효(주1회) · 휴식 · 탈퇴
export function TagLegend() {
  return (
    <div className="legend">
      {Object.entries(PLAN).map(([plan, label]) => (
        <span key={plan}>
          <em className={`tag plan-${plan}`}>{STATUS.valid}</em> {label}
        </span>
      ))}
      <span>
        <em className="tag resting">{STATUS.resting}</em> 쉬는 중
      </span>
      <span>
        <em className="tag left">{STATUS.left}</em>
      </span>
      <span>
        <em className="tag injured">부상</em> 표시만
      </span>
    </div>
  );
}
