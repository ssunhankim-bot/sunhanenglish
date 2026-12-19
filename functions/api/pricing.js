// GET /api/pricing — 결제 페이지가 현재 가격을 확인하는 주소 (저장·캐시하지 않음)
import { PRODUCTS, refundAmount, refundZeroDay } from "../_lib/pricing.js";

export function onRequestGet() {
  const products = {};
  for (const [key, p] of Object.entries(PRODUCTS)) {
    const plans = {};
    for (const [m, plan] of Object.entries(p.plans)) {
      plans[m] = { ...plan, refund90: refundAmount(plan.price, 90, key), refundZeroDay: refundZeroDay(plan.price, key) };
    }
    products[key] = { name: p.name, dailyFee: Math.round(p.plans[1].price / 30), plans };
  }
  return new Response(JSON.stringify({ products }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
