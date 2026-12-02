# 12월 서울 코믹페스티벌 — 트릭컬 부스 지도

모바일·PC에서 **청년부스(C구역)** 및 **지류부스(B구역)** 내 트릭컬 부스 위치와 굿즈 정보를 확인하고, 사용자 제보를 관리자가 승인해 반영할 수 있는 정적 웹사이트입니다.

## 파일 구성
- `index.html`: 메인 웹 페이지
- `styles.css`: 반응형 UI, SVG 지도 및 관리자 승인함 모달 스타일
- `app.js`: SVG 지도 렌더링, 줌/드래그, 검색·필터, Firebase 실시간 승인 로직
- `data/booths.js`: 기본 트릭컬 부스 86개 데이터
- `data/firebase-config.js`: 관리자 이메일(`hyunmokjo110610@gmail.com`) 및 Firebase 설정
- `firestore.rules`: Firestore 보안 규칙 (관리자 계정만 승인·반영 가능)
