# Expense Auto Classifier Dashboard

가계부 CSV를 업로드하면 지출을 자동 분류해 대시보드로 보여주는 **서버리스 React + TypeScript 웹앱**입니다.

## 주요 기능
- CSV 업로드(`date,merchant,amount,type,memo`)
- 자동 카테고리 분류(룰 기반)
- 카테고리별 지출/예산 비교
- 거래내역 수동 분류 수정
- 브라우저 로컬 저장(IndexedDB/localStorage 확장 가능)
- JSON 백업/복원(내보내기)

## 확장성 (추후 서버 연동)
코드에 `TransactionRepository` 인터페이스를 두어 저장소를 분리했습니다.
- 현재: `LocalRepository` 사용
- 추후: `createApiRepository(baseUrl)`로 교체해 서버 API 연동 가능

## 개발
```bash
npm install
npm run dev
```

## 빌드
```bash
npm run build
```
