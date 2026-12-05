// 추가 고정 관리자 이메일이 필요할 때만 입력 (기본 최고 관리자는 서버 보안 규칙으로 보호됨)
window.ADMIN_EMAILS = [];

// Firebase 웹 앱 설정값
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyAp_iFfRQb_U0HAvmmZK1_cT6sTmsBumio",
  authDomain: "seocotrickcal.firebaseapp.com",
  projectId: "seocotrickcal",
  storageBucket: "seocotrickcal.firebasestorage.app",
  messagingSenderId: "464494587816",
  appId: "1:464494587816:web:95c13e93b2dec8844b379d",
  measurementId: "G-D1J4XWRFV7"
};

// X OAuth 2.0 + Cloudflare Worker 설정 (무료 플랜 자동 작가 인증용)
window.X_AUTH_CONFIG = {
  clientId: "U3diY2ZoeE40azFLendNLUxudEs6MTpjaQ",
  workerUrl: "https://seoco-x-auth.hyunmokjo110610.workers.dev"
};
