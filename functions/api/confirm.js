import { getPlan } from "../_lib/pricing.js";

// Cloudflare Pages Function — POST /api/confirm
// 1) 토스페이먼츠 결제 승인  2) 승인 성공 시 구글 시트 기록 + 알림 메일 (Apps Script 웹앱)
//
// Cloudflare > Pages 프로젝트 > Settings > Variables and Secrets (Production)
//   TOSS_SECRET_KEY       토스 시크릿 키 (test_gsk_... / live_gsk_...)
//   SHEET_WEBHOOK_URL     Apps Script 웹앱 URL (https://script.google.com/macros/s/.../exec)
//   SHEET_WEBHOOK_SECRET  Apps Script 코드의 SECRET 과 같은 값
// 가격과 판매 중인 상품은 functions/_lib/pricing.js 에서만 관리합니다. 브라우저가 보낸 금액은 이 설정과 같을 때만 승인합니다.
// 시트 관련 두 값이 없으면 기록·알림만 건너뛰고 결제 승인은 그대로 진행합니다.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

const clean = (v, max) => String(v ?? "").replace(/[\r\n\t]/g, " ").trim().slice(0, max);

async function notifySheet(env, payload) {
  if (!env.SHEET_WEBHOOK_URL || !env.SHEET_WEBHOOK_SECRET) return;
  try {
    await fetch(env.SHEET_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: env.SHEET_WEBHOOK_SECRET, ...payload })
    });
  } catch (e) {
    console.log("sheet notify failed", e && e.message);
  }
}

// 이미 끝난 결제인지 토스에서 직접 확인 (완료 화면 새로고침, 중복 요청, 가격 변경 직후 대비)
async function findDonePayment(env, paymentKey, orderId) {
  const res = await fetch("https://api.tosspayments.com/v1/payments/" + encodeURIComponent(paymentKey), {
    headers: { Authorization: "Basic " + btoa(env.TOSS_SECRET_KEY + ":") }
  });
  if (!res.ok) return null;
  const p = await res.json();
  return p.status === "DONE" && p.orderId === orderId ? p : null;
}

// 완료 화면에 필요한 값만 돌려줌
const receipt = (p, already) => json({
  status: p.status, orderId: p.orderId, totalAmount: p.totalAmount, approvedAt: p.approvedAt, alreadyProcessed: already
});

export async function onRequestPost({ request, env, waitUntil }) {
  let body;
  try { body = await request.json(); } catch { return json({ message: "잘못된 요청입니다." }, 400); }
  const { paymentKey, orderId } = body;
  const amount = Number(body.amount);

  // orderId 형식: SH-{product}-{months}-{random}  → 금액 위변조 검증
  const m = /^SH-([a-z]+)-(\d+)-[A-Za-z0-9]+$/.exec(orderId || "");
  if (!paymentKey || !m) return json({ message: "주문 정보가 올바르지 않습니다." }, 400);
  if (!env.TOSS_SECRET_KEY) return json({ message: "서버 설정(TOSS_SECRET_KEY)이 없습니다." }, 500);

  const plan = getPlan(m[1], m[2]);
  if (!plan || plan.price !== amount) {
    // 예전 가격으로 이미 결제를 마친 고객이 완료 화면을 새로고침한 경우는 완료로 안내
    const done = await findDonePayment(env, paymentKey, orderId).catch(() => null);
    if (done) return receipt(done, true);
    return plan
      ? json({ code: "PRICE_CHANGED", message: "이용권 가격이 바뀌어 결제하지 않았습니다. 새 금액을 확인하고 다시 신청해 주세요." }, 400)
      : json({ message: "현재 판매하지 않는 상품입니다." }, 400);
  }

  const res = await fetch("https://api.tosspayments.com/v1/payments/confirm", {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(env.TOSS_SECRET_KEY + ":"),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ paymentKey, orderId, amount })
  });
  const data = await res.json();

  // 같은 결제를 두 번 승인 요청하면 토스가 거절함 → 완료된 결제로 안내하고 시트에는 다시 적지 않음
  if (data.code === "ALREADY_PROCESSED_PAYMENT") {
    const done = await findDonePayment(env, paymentKey, orderId).catch(() => null);
    if (done) return receipt(done, true);
  }

  // 결제 완료(DONE)일 때만 시트 기록 (가상계좌 입금 대기 등은 제외)
  if (res.ok && data.status === "DONE") {
    const buyer = body.buyer || {};
    const task = notifySheet(env, {
      orderId,
      product: m[1],
      months: Number(m[2]),
      amount: data.totalAmount ?? amount,
      approvedAt: data.approvedAt || new Date().toISOString(),
      method: clean(data.method, 30),
      name: clean(buyer.name, 40),
      phone: clean(buyer.phone, 20).replace(/\D/g, ""),
      email: clean(buyer.email, 100),
      test: env.TOSS_SECRET_KEY.startsWith("test_")
    });
    // 고객 화면은 기다리지 않게, 응답 후 백그라운드로 기록
    if (typeof waitUntil === "function") waitUntil(task); else await task;
  }

  return json(data, res.status);
}
