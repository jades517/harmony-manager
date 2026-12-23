import { useEffect, useRef, useState } from 'react';
import { CalendarCheck, House, KeyRound, LogOut, ReceiptText, Users, Wallet } from 'lucide-react';
import { NAV } from '../lib/stats';
import { initials } from '../lib/format';

export const NAV_ICONS = { 홈: House, 출석: CalendarCheck, 회비: Wallet, 장부: ReceiptText, 회원: Users };

// 운영진 직책(회장·부회장·총무)은 권한이 모두 같고 표시만 다름
export const ROLE_LABEL = { president: '회장', vice_president: '부회장', treasurer: '총무', member: '회원' };
export const roleClass = (role) => (role === 'member' ? 'member' : 'staff');

// 운영진이 정해 준 비밀번호를 본인이 바꾸기 (간단히 입력창으로)
async function changePassword(auth) {
  const oldPassword = prompt('지금 비밀번호');
  if (!oldPassword) return;
  const newPassword = prompt('새 비밀번호 (4자 이상)');
  if (!newPassword) return;
  if (prompt('새 비밀번호 한 번 더') !== newPassword) {
    alert('새 비밀번호가 서로 달라요.');
    return;
  }
  const error = await auth.changePassword(oldPassword, newPassword);
  alert(error ?? '비밀번호를 바꿨어요.');
}

// 로그인 전(setTab 없음)에는 로고만. 로그인 후 PC는 상단 메뉴, 모바일은 하단 탭바(TabBar)
export default function Header({ tab, setTab, me, auth }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // 프로필 메뉴: 바깥 클릭이나 Esc로 닫기
  useEffect(() => {
    if (!open) return;
    const onClick = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <header className="header">
      <div className="container head">
        <button className="brand" onClick={() => setTab?.('홈')}>
          <span className="brand-icon">📋</span>
          <div>
            하모니 매니저 <small>HARMONY MANAGER</small>
          </div>
        </button>
        {setTab && (
          <>
            <nav>
              {NAV.map((x) => (
                <button className={tab === x ? 'active' : ''} key={x} onClick={() => setTab(x)}>
                  {x}
                </button>
              ))}
            </nav>
            <div className={`profile${open ? ' open' : ''}`} ref={ref}>
              <button className="avatar" title={me.name} aria-expanded={open} onClick={() => setOpen(!open)}>
                {initials(me.name)}
              </button>
              <span className="profile-info" aria-hidden={!open}>
                <b>{me.name}</b> 님<em className={`role-badge ${roleClass(me.role)}`}>{ROLE_LABEL[me.role]}</em>
                <button
                  className="icon-btn"
                  title="비밀번호 변경"
                  aria-label="비밀번호 변경"
                  onClick={() => changePassword(auth)}
                  tabIndex={open ? 0 : -1}
                >
                  <KeyRound size={16} />
                </button>
                <button
                  className="icon-btn"
                  title="로그아웃"
                  aria-label="로그아웃"
                  onClick={auth.signOut}
                  tabIndex={open ? 0 : -1}
                >
                  <LogOut size={16} />
                </button>
              </span>
            </div>
          </>
        )}
      </div>
    </header>
  );
}

// 모바일 하단 탭바
export function TabBar({ tab, setTab }) {
  return (
    <nav className="tabbar">
      {NAV.map((x) => {
        const Icon = NAV_ICONS[x];
        return (
          <button className={tab === x ? 'active' : ''} key={x} onClick={() => setTab(x)}>
            <Icon size={20} />
            {x}
          </button>
        );
      })}
    </nav>
  );
}
