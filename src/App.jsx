import Header from './components/Header';
import AuthForm from './components/AuthForm';
import ManagerApp from './ManagerApp';
import useAuth from './hooks/useAuth';
import { isSupabaseConfigured } from './lib/supabase';

// 로그인 게이트: 로그인 전에는 로그인 화면만, 로그인 후 총무 화면(ManagerApp)
export default function App() {
  const auth = useAuth();

  if (auth.user) return <ManagerApp key={auth.user.id} auth={auth} />;

  return (
    <>
      <Header />
      <main className="container">
        <section className="intro">
          <span className="eyebrow">HARMONY MANAGER</span>
          <h1>
            출석과 회비를
            <br />
            한눈에
          </h1>
          <p>운영진에게 받은 아이디로 로그인하세요.</p>
        </section>
        {!isSupabaseConfigured ? (
          <div className="note warn">
            Supabase 접속 정보가 없어요. <code>.env.example</code>을 <code>.env.local</code>로 복사해 URL과 키를
            채운 뒤 dev 서버를 다시 시작하세요.
          </div>
        ) : auth.loading ? (
          <div className="empty">불러오는 중…</div>
        ) : (
          <AuthForm auth={auth} />
        )}
      </main>
      <footer>HARMONY MANAGER · 하모니모니 총무</footer>
    </>
  );
}
