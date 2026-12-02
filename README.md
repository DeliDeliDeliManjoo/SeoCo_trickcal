# 12월 서울 코믹페스티벌 — 트릭컬 부스 지도

모바일·PC에서 **청년부스(C구역)** 및 **지류부스(B구역)** 내 트릭컬 부스 위치와 굿즈 정보를 확인하고, 사용자 제보를 관리자(`hyunmokjo110610@gmail.com`)가 승인해 반영할 수 있는 정적 웹사이트입니다.

## 파일 구성
- `index.html`: 메인 웹 페이지
- `styles.css`: 반응형 UI, SVG 지도 및 관리자 승인함 모달 스타일
- `app.js`: SVG 지도 렌더링, 줌/드래그, 검색·필터, Firebase 실시간 승인 로직
- `data/booths.js`: 기본 트릭컬 부스 86개 데이터
- `data/firebase-config.js`: 관리자 이메일(`hyunmokjo110610@gmail.com`) 및 Firebase 설정
- `firestore.rules`: Firestore 보안 규칙 (관리자 계정만 승인·반영 가능)

---

## 관리자 승인 기능 켜기 (Firebase 무료 플랜)

GitHub Pages는 정적 호스팅이므로, **"누구나 수정 제보 → 관리자 Google 로그인으로 승인 → 모든 사용자에게 반영"** 기능을 위해 Firebase(무료 Spark 요금제)를 연결합니다.

1. [Firebase 콘솔](https://console.firebase.google.com)에서 새 프로젝트 생성
2. **Authentication → Sign-in method**에서 **Google** 로그인 활성화
   - **Authorized domains**에 본인의 GitHub Pages 도메인(`<아이디>.github.io`) 추가
3. **Firestore Database** 생성 (프로덕션 모드) 후 **규칙(Rules)** 탭에 `firestore.rules` 파일 내용을 그대로 붙여넣고 게시
4. **프로젝트 설정(톱니바퀴) → 내 앱 → 웹(`</>`) 추가** 후 발급된 `firebaseConfig` 값을 `data/firebase-config.js`에 입력
5. GitHub 저장소에 업로드하고 **Settings → Pages**에서 `main` 브랜치로 배포

이제 웹사이트 우측 상단의 **`관리자 로그인`** 버튼으로 `hyunmokjo110610@gmail.com` 로그인 시 **`승인함`**에서 제보를 확인하고 즉시 승인/반려할 수 있습니다.
