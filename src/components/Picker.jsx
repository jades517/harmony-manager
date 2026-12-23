import { ChevronLeft, ChevronRight } from 'lucide-react';

// ‹ 2026년 3월 › 처럼 앞뒤로 넘기는 선택기 (월·연도 공용)
export default function Picker({ label, onPrev, onNext, nextDisabled }) {
  return (
    <div className="picker">
      <button className="icon-btn" aria-label="이전" onClick={onPrev}>
        <ChevronLeft size={18} />
      </button>
      <b>{label}</b>
      <button className="icon-btn" aria-label="다음" onClick={onNext} disabled={nextDisabled}>
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

// 페이지·섹션 제목
export function Title({ eyebrow, title, sub, children }) {
  return (
    <div className="title">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {children && <div className="title-actions">{children}</div>}
    </div>
  );
}
