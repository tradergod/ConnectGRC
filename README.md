# ConnectGRC — 구미 러닝 크루(GRC) 안드로이드 APK & 무칩 대회 러닝 앱

**ConnectGRC**는 **GRC(Gumi Running Crew)** 주간 5km/10km 무칩(Chip-less) 달리기 대회 기록 측정, 스마트워치(가민·삼성·애플·코로스 등) 자동 데이터 연동, 신발 등급 인증 시스템, 인스타형 크루 피드를 제공하는 **안드로이드 APK 앱(Capacitor + Next.js)**입니다.

## 주요 기능

1. **최초 설치 온보딩 · 회원가입 · 로그인 & 등급/계급 시스템**
   - 최초 실행 시 **사용자 정보 + 소속 동호회(GRC 등) + 스마트워치 종류**를 선택해 가입합니다.
   - **러너 신발 등급 4단계**: 신규 가입자는 **🩴 짚신**으로 시작하며, 크루 인증 후 **👟 운동화 → 🏃 조깅화 → ⚡ 레이싱화**로 승급합니다.
   - **별도 운영 계급**: **🛡️ 매니저**, **👑 회장** 계급은 회원 등급 인증/승급 관리와 대회 개설 권한을 가집니다.
2. **앱 내 자동 업데이트 체크 & APK 설치 (`업데이트` 버튼)**
   - 앱 상단/프로필의 `업데이트` 버튼으로 GitHub Releases 최신 태그와 현재 설치 버전을 비교합니다.
   - 새 버전 APK가 등록되면 안드로이드 단말에서 APK 다운로드 및 설치 화면을 바로 실행합니다.
3. **스마트워치 우선 자동 연동 (기본) + 4종목 수동 입력 (보조)**
   - 가입 시 등록한 스마트워치(가민, 삼성 갤럭시워치, 애플워치, 코로스/폴라, 샤오미/어메이즈핏)의 **Android Health Connect / 동반 앱(Garmin Connect, Samsung Health) / BLE 직접 연결 / `.GPX`·`.TCX` 파싱**으로 심박수(Z1~Z5), 케이던스, 페이스, GPS 경로를 자동 수신합니다.
   - 달리기 · 트레일러닝 · 걷기 · 웨이트 4종목 수동 입력도 함께 지원합니다.
4. **무칩(Chip-less) 5K/10K 대회 측정 & 라이브 가상 트랙 현황판**
   - 대회 측정 진입 시 **Race Track Dark** 다크 전광판 자동 전환, 동시 출발(`Gun Time`) + 개별 출발(`Net Time`), 1.2초 길게 누르기 `END`, 거리 검증, 1:1 워치 지표 비교 및 코칭 조언 댓글, 인스타형 사진 공유 피드.

## 개발 및 Android APK 빌드

```bash
npm install
npm test
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

생성된 APK 위치: `android/app/build/outputs/apk/debug/app-debug.apk`

## 태그 기반 자동 APK 릴리즈 (GitHub Actions)

`v*` 태그(예: `v1.0.1`)를 푸시하면 `.github/workflows/android-release.yml`이 자동으로 테스트 → 정적 빌드 → Capacitor 동기화 → Android APK 빌드 → GitHub Releases 업로드를 수행합니다. 앱의 `업데이트` 버튼이 이 릴리즈를 자동 감지합니다.
