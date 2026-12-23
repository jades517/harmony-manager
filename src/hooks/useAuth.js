import { useEffect, useState } from 'react';
import { getToken, setToken, supabase } from '../lib/supabase';

// 자체 아이디 로그인 상태. user = { id, name, role, login_id } (club_members 의 회원)
export default function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(supabase && getToken()));

  const loadMe = async () => {
    const { data, error } = await supabase.rpc('mgr_me');
    // 토큰이 만료됐거나 비밀번호가 바뀌어 끊긴 경우
    if (error || !data) {
      setToken(null);
      setUser(null);
    } else setUser(data);
    setLoading(false);
  };

  useEffect(() => {
    if (supabase && getToken()) loadMe();
  }, []);

  return {
    loading,
    user,
    // 성공 시 null, 실패 시 오류 문구
    signIn: async (loginId, password) => {
      const { data, error } = await supabase.rpc('mgr_login', { p_login_id: loginId, p_password: password });
      if (error) return error.message;
      if (data.error) return data.error;
      setToken(data.token);
      await loadMe();
      return null;
    },
    signOut: async () => {
      await supabase.rpc('mgr_logout');
      setToken(null);
      setUser(null);
    },
    changePassword: async (oldPassword, newPassword) => {
      const { error } = await supabase.rpc('mgr_change_password', { p_old: oldPassword, p_new: newPassword });
      return error?.message ?? null;
    },
  };
}
