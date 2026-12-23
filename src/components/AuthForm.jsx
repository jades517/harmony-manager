import { useState } from 'react';

// 가입 없음: 운영진에게 받은 아이디·비밀번호로 로그인
export default function AuthForm({ auth }) {
  const [form, setForm] = useState({ loginId: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const message = await auth.signIn(form.loginId.trim(), form.password);
    setBusy(false);
    if (message) setError(message);
  };

  return (
    <form className="card form auth-card" onSubmit={submit}>
      <h2>로그인</h2>
      <label>
        아이디
        <input
          value={form.loginId}
          onChange={set('loginId')}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </label>
      <label>
        비밀번호
        <input type="password" value={form.password} onChange={set('password')} autoComplete="current-password" required />
      </label>
      {error && <p className="msg error">{error}</p>}
      <button type="submit" className="primary block" disabled={busy}>
        {busy ? '잠시만요…' : '로그인'}
      </button>
      <p className="sub center">아이디가 없으면 운영진에게 받으세요.</p>
    </form>
  );
}
