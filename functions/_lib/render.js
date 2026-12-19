// HTML 의 data-sh="이름" 자리에 가격 설정(pricing.js)의 값을 넣어 보냅니다.
// 문제가 생기면 파일에 적힌 내용을 그대로 보여 줍니다.
import { PRODUCTS, refundAmount, refundZeroDay, won } from "./pricing.js";

export function priceValues() {
  const plans = PRODUCTS.news.plans;
  const y = plans[12];
  const v = {
    "bar": `12개월권 ${y.label ? y.label + " " : ""}${won(y.price)}`,
    "price-tag": y.label ? `12개월권 ${y.label}` : "이용권 안내",
    "dock": y.label ? "12개월 특가 보기" : "12개월권 보기",
    "label-12": y.label,
    "regular-12": y.regular > y.price ? `정가 ${won(y.regular)}` : "",
    "refund-zero-12": `${refundZeroDay(y.price)}일째`,
    "refund-base": won(plans[1].price),
  };
  for (const [m, p] of Object.entries(plans)) {
    v[`price-${m}`] = won(p.price);
    v[`month-${m}`] = `월 ${won(Math.round(p.price / Number(m)))}`;
  }
  return v;
}

export function refundRows() {
  const plans = PRODUCTS.news.plans;
  const row = (m, days, label) => {
    const paid = plans[m].price, back = refundAmount(paid, days);
    return `<tr><td>통역사의 뉴스 영어 ${m}개월권</td><td>${won(paid)}</td><td>${label || days + "일"}</td><td>${won(paid - back)}</td><td>${won(back)}</td></tr>`;
  };
  const zero = refundZeroDay(plans[12].price);
  return [row(1, 10), row(3, 30), row(12, 30), row(12, 90), row(12, zero, `${zero}일 이상`)].join("");
}

export function productJsonLd() {
  const p = PRODUCTS.news;
  return JSON.stringify({
    "@context": "https://schema.org", "@type": "Product",
    name: p.name,
    description: "통역사가 직접 고른 영어 뉴스를 월·수·금 카카오톡으로 받는 학습 이용권",
    image: "https://sunhanenglish.com/img/og.jpg",
    brand: { "@type": "Brand", name: "선한영어" },
    offers: Object.entries(p.plans).map(([m, plan]) => ({
      "@type": "Offer", name: `${m}개월권`, price: String(plan.price), priceCurrency: "KRW",
      availability: "https://schema.org/InStock",
      url: `https://sunhanenglish.com/checkout.html?product=news&months=${m}`
    }))
  });
}

export async function renderPage(context) {
  try {
    // 가격만 바뀌어도 새 내용이 보이도록 브라우저의 '변경 없음(304)' 확인을 쓰지 않음
    const req = new Request(context.request);
    req.headers.delete("If-None-Match");
    req.headers.delete("If-Modified-Since");
    const res = await context.env.ASSETS.fetch(req);
    if (res.status !== 200 || !(res.headers.get("Content-Type") || "").includes("text/html")) return res;

    const values = priceValues();
    const out = new HTMLRewriter()
      .on("[data-sh]", {
        element(el) {
          const key = el.getAttribute("data-sh");
          if (key === "refund-rows") return el.setInnerContent(refundRows(), { html: true });
          if (key === "product-jsonld") return el.setInnerContent(productJsonLd(), { html: true });
          if (!(key in values)) return;
          if (values[key] === "") el.remove(); else el.setInnerContent(values[key]);
        }
      })
      .transform(res);
    const headers = new Headers(out.headers);
    headers.delete("ETag");
    headers.delete("Last-Modified");
    headers.set("Cache-Control", "no-cache");
    return new Response(out.body, { status: 200, headers });
  } catch (e) {
    console.log("render failed", e && e.message);
    return context.next();
  }
}
