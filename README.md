# 12월 서울 코믹페스티벌 — 트릭컬 부스 지도

모바일·PC에서 **청년부스(C구역)** 및 **지류부스(B구역)** 내 트릭컬 부스 위치와 굿즈 정보를 빠르게 확인하고, 찜/방문 여부를 체크할 수 있는 정적 웹사이트입니다.

## 파일 구성
- `index.html`: 메인 웹 페이지
- `styles.css`: 반응형 UI 및 SVG 지도 스타일
- `app.js`: SVG 지도 렌더링, 줌/드래그, 검색·필터, `localStorage` 저장 로직
- `data/booths.js`: 트릭컬 부스 및 굿즈 데이터

## 로컬에서 바로 실행하기
별도 설치 없이 `index.html` 파일을 더블클릭하여 브라우저(Chrome, Edge 등)로 열면 바로 동작합니다.

## GitHub Pages로 배포하기 (무료 호스팅)
1. GitHub에서 새 저장소(Repository, Public 권장)를 생성합니다.
2. 이 폴더의 모든 파일(`index.html`, `styles.css`, `app.js`, `data/booths.js`)을 저장소에 업로드합니다.
   - Git이 설치되어 있지 않다면 GitHub 웹페이지에서 **Add file → Upload files**로 폴더째 드래그해 올릴 수 있습니다.
3. 저장소의 **Settings → Pages**로 이동합니다.
4. **Build and deployment**의 Source를 **Deploy from a branch**로 두고, Branch를 `main` / `/ (root)`로 선택한 뒤 **Save**를 누릅니다.
5. 1~2분 후 상단에 표시되는 `https://<아이디>.github.io/<저장소이름>/` 주소로 접속합니다.
