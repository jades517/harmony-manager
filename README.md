# harmony-manager

하모니모니 총무용 사이트: 팀 명단, 출석체크, 회비, 추가 징수, 장부

- 훈련기록 사이트([harmony-mony](https://github.com/jades517/harmony-mony))와 같은 Supabase 프로젝트를 씁니다. 계정과 운영진 권한을 공유해요.
- 보기는 로그인한 회원 모두, 수정은 운영진 또는 총무 권한이 있는 사람만 할 수 있어요.

## 처음 설정

1. Supabase 대시보드의 SQL Editor에서 `supabase/migrations/` 의 SQL을 실행합니다.
2. `.env.example` 을 `.env.local` 로 복사해 URL과 키를 채웁니다. (훈련기록 사이트와 같은 값)
3. `npm install` 후 `npm run dev`

## 배포

main에 push하면 GitHub Actions가 GitHub Pages로 배포합니다. 저장소 Secrets에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` 가 있어야 해요.
