import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const TOKEN_KEY = 'harmony-manager-token';

export const isSupabaseConfigured = Boolean(url && key);

// 총무 보드는 Supabase 계정(이메일)을 쓰지 않고 자체 아이디 로그인을 씀.
// 로그인하면 받은 토큰을 모든 요청에 x-mgr-token 헤더로 실어 보내고, DB가 이 토큰으로 회원을 확인
const make = (token) =>
  createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: token ? { 'x-mgr-token': token } : {} },
  });

export const getToken = () => localStorage.getItem(TOKEN_KEY);

// 다른 파일에서 import 한 supabase 도 바뀐 클라이언트를 가리킴 (ES 모듈 live binding)
export let supabase = isSupabaseConfigured ? make(getToken()) : null;

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  if (isSupabaseConfigured) supabase = make(token);
}
