const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 로컬 기준 YYYY-MM-DD / YYYY-MM
export const today = () => new Date().toLocaleDateString('sv-SE');
export const thisMonth = () => today().slice(0, 7);

// '2026-03' 에서 n개월 이동
export const shiftMonth = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const monthLabel = (month) => `${month.slice(0, 4)}년 ${Number(month.slice(5))}월`;

export const weekday = (date) => WEEKDAYS[new Date(`${date}T00:00:00`).getDay()];

// '2026-03-07' → '3.7 (토)'
export const formatDate = (date) => `${Number(date.slice(5, 7))}.${Number(date.slice(8))} (${weekday(date)})`;

// 동그란 아바타 글자: 성을 빼고 이름 두 글자 (강경순 → 경순). 두 글자 이하 이름은 그대로
export const initials = (name = '') => (name.length >= 3 ? name.slice(1, 3) : name);

export const won = (n) => `${(n ?? 0).toLocaleString('ko-KR')}원`;

export const sum = (rows, pick) => rows.reduce((total, r) => total + (pick(r) || 0), 0);
