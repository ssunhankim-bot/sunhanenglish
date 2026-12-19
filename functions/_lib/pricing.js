// ★ 선한영어 가격 설정 — 가격은 이 파일 한 곳에서만 바꿉니다.
//
// 바꾸는 법: GitHub 에서 이 파일을 열고 연필(편집) → 아래 price 숫자만 수정 → Commit.
// 배포가 끝나면 랜딩, 결제창, 결제 승인 검증, 검색용 가격 정보, 환불정책 예시가 함께 바뀝니다.
//
// 예) 12개월권 특가를 끝낼 때:  price: 99000 → 129000,  label: "출시 특가" → ""
//     regular 는 정가입니다. price 보다 클 때만 취소선으로 표시되고, price 와 같아지면 저절로 사라집니다.
//     label 을 비우면 랜딩의 '특가' 문구도 함께 사라집니다.
//
// 날짜에 따라 자동으로 바뀌는 가격은 없습니다. 직접 고치기 전까지 그대로 유지됩니다.
// 주의: 1개월권 가격을 바꾸면 환불 1일 요금도 바뀌므로 고객관리 시트 '가격표'의 1개월 판매가도 같이 고쳐 주세요.

export const PRODUCTS = {
  news: {
    name: "통역사의 뉴스 영어",
    plans: {
      1:  { price: 19000, days: 30,  label: "" },
      3:  { price: 45000, days: 90,  label: "" },
      12: { price: 99000, days: 365, label: "출시 특가", regular: 129000 },
    },
  },
  // 테드·패키지는 판매하지 않습니다. 판매를 시작할 때 여기에 추가하면 승인도 함께 열립니다.
};

// ───────── 아래는 계산용이라 고치지 않아도 됩니다 ─────────

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export function getPlan(product, months) {
  if (!has(PRODUCTS, product)) return null;
  const plans = PRODUCTS[product].plans;
  return has(plans, months) ? plans[months] : null;
}

// 부분 환불: 실제 결제금액 − (1개월권 ÷ 30 × 이용 일수), 잔액의 10% 추가 공제, 10원 미만 절사, 음수는 0원
export function refundAmount(paid, usedDays, product = "news") {
  const monthly = PRODUCTS[product].plans[1].price;
  const x = (paid * 30 - monthly * usedDays) * 9; // 300배 한 값 (소수 오차 방지)
  return Math.max(0, Math.floor(x / 3000) * 10);
}

export function refundZeroDay(paid, product = "news") {
  let d = 1;
  while (refundAmount(paid, d, product) > 0) d++;
  return d;
}

export const won = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "원";
