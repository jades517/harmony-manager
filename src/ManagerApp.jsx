import { useEffect, useState } from 'react';
import Header, { TabBar } from './components/Header';
import HomePage from './pages/HomePage';
import AttendancePage from './pages/AttendancePage';
import DuesPage from './pages/DuesPage';
import LedgerPage from './pages/LedgerPage';
import MembersPage from './pages/MembersPage';
import PasswordPage from './pages/PasswordPage';
import ReportPage from './pages/ReportPage';
import useTable from './hooks/useTable';
import { PASSWORD_TAB, REPORT_TAB, byName, inRoster, isValid } from './lib/stats';

const MEMBER_COLUMNS = 'id, name, monthly_fee, status, plan, memo, role, title, injured, has_login, created_at';

// 로그인한 팀원 화면. 로그인 후에 마운트되므로 데이터도 이때 불러옴
export default function ManagerApp({ auth }) {
  const [tab, setTabState] = useState('홈');

  // 탭 이동을 브라우저 기록에 남겨서 휴대폰 뒤로가기로 이전 화면에 돌아감
  useEffect(() => {
    window.history.replaceState({ tab: '홈' }, '');
    const onPop = (e) => {
      setTabState(e.state?.tab ?? '홈');
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const setTab = (next) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (next === tab) return;
    window.history.pushState({ tab: next }, '');
    setTabState(next);
  };

  // 메뉴에 없는 화면(비밀번호·리포트)을 나가면 보던 화면으로 (이미 뒤로가기로 나갔으면 그대로)
  const leave = () => {
    if (window.history.state?.tab === tab) window.history.back();
  };

  // 명단은 공개된 열만 조회 가능 (아이디·비밀번호 열은 DB에서 막혀 있음)
  const membersTable = useTable('club_members', { select: MEMBER_COLUMNS });
  const sessions = useTable('club_sessions', { order: 'date' });
  const attendance = useTable('club_attendance');
  const payments = useTable('dues_payments');
  const charges = useTable('extra_charges', { order: 'date', ascending: false });
  const chargeMembers = useTable('extra_charge_members', { order: 'id' });
  const ledger = useTable('ledger_entries', { order: 'date', ascending: false });

  const members = [...membersTable.rows].sort(byName);
  // 로그인한 사람 = 명단의 회원. 이름·권한은 명단에서 바뀐 값을 바로 반영
  // 화면에서 버튼을 숨기는 용도. 실제 권한은 DB(RLS)에서 막음
  const member = members.find((m) => m.id === auth.user.id) ?? null;
  const role = member?.role ?? auth.user.role;
  const me = {
    id: auth.user.id,
    name: member?.name ?? auth.user.name,
    loginId: auth.user.login_id,
    role,
    canManage: role !== 'member',
    member,
  };

  const tables = { membersTable, sessions, attendance, payments, charges, chargeMembers, ledger };
  const shared = {
    ...tables,
    me,
    members,
    // 명단 인원(유효 + 휴식)과 월회비 대상(유효만)
    activeMembers: members.filter(inRoster),
    validMembers: members.filter(isValid),
    setTab,
  };

  const loading = Object.values(tables).some((t) => t.loading);
  const error = Object.values(tables)
    .map((t) => t.error)
    .find(Boolean);

  return (
    <>
      <Header tab={tab} setTab={setTab} me={me} auth={auth} />
      <main className="container page">
        {error && <div className="note error">저장 오류 · {error}</div>}
        {loading ? (
          <div className="empty">불러오는 중…</div>
        ) : (
          <>
            {tab === '홈' && <HomePage {...shared} />}
            {tab === '출석' && <AttendancePage {...shared} />}
            {tab === '회비' && <DuesPage {...shared} />}
            {tab === '장부' && <LedgerPage {...shared} />}
            {tab === '회원' && <MembersPage {...shared} />}
            {tab === PASSWORD_TAB && <PasswordPage me={me} auth={auth} onDone={leave} />}
            {tab === REPORT_TAB && <ReportPage {...shared} onDone={leave} />}
          </>
        )}
      </main>
      <footer>HARMONY MANAGER · 하모니모니 총무</footer>
      <TabBar tab={tab} setTab={setTab} />
    </>
  );
}
