import { useState } from 'react';
import { Title } from '../components/Picker';
import Popup from '../lib/popup';

const MIN_LENGTH = 4; // DB(mgr_change_password)의 최소 길이와 같게

// 내 비밀번호 변경. 프로필 메뉴의 열쇠 아이콘으로 들어옴
export default function PasswordPage({ me, auth, onDone }) {
  const [form, setForm] = useState({ old: '', next: '', again: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setError('');
  };
  const mismatch = form.again !== '' && form.next !== form.again;

  const submit = async (e) => {
    e.preventDefault();
    if (form.next !== form.again) return setError('새 비밀번호가 서로 달라요.');
    if (form.next === form.old) return setError('지금 비밀번호와 다른 비밀번호를 넣어 주세요.');
    setBusy(true);
    setError('');
    const message = await auth.changePassword(form.old, form.next);
    setBusy(false);
    if (message) return setError(message);
    await Popup.alert({ title: '비밀번호를 바꿨어요', message: '다음 로그인부터 새 비밀번호를 써 주세요.\n다른 기기에서는 로그아웃돼요.' });
    onDone();
  };

  return (
    <>
      <Title eyebrow="PASSWORD" title="비밀번호 변경" />
      <form className="card form password-form" onSubmit={submit}>
        {/* 비밀번호 저장 기능이 어느 아이디인지 알 수 있게 */}
        <input type="text" name="username" value={me.loginId ?? ''} autoComplete="username" readOnly hidden />
        <label>
          지금 비밀번호
          <input type="password" value={form.old} onChange={set('old')} autoComplete="current-password" required autoFocus />
        </label>
        <label>
          새 비밀번호 ({MIN_LENGTH}자 이상)
          <input
            type="password"
            value={form.next}
            onChange={set('next')}
            minLength={MIN_LENGTH}
            autoComplete="new-password"
            required
          />
        </label>
        <label>
          새 비밀번호 한 번 더
          <input type="password" value={form.again} onChange={set('again')} autoComplete="new-password" required />
          {mismatch && <small className="warn">새 비밀번호가 서로 달라요</small>}
        </label>
        {error && (
          <p className="msg error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="button" className="outline" onClick={onDone}>
            취소
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? '바꾸는 중…' : '비밀번호 바꾸기'}
          </button>
        </div>
      </form>
    </>
  );
}
