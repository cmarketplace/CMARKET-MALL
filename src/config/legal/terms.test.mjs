// 이용약관 요약(상품 상세 «배송·반품» 칸)·바닥글 고객센터가 약관 본문과 어긋나지 않는지 — `npm test` (node --test, 의존성 없음).
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("../../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context) : next(specifier, context);
  },
});

const { TERMS, RETURN_SUMMARY } = await import("./terms.ts");
const { TENANT } = await import("../tenant.ts");

const sectionText = id => {
  const section = TERMS.sections.find(item => item.id === id);
  assert.ok(section, `약관에 «${id}» 조가 없다`);
  return section.body.filter(block => typeof block === "string").join("\n");
};

// «3개월» «30일» «7일» «3영업일» 처럼 기간을 정하는 말만 모은다.
const periods = text => new Set(text.match(/\d+(?:개월|영업일|일)/g) ?? []);

test("요약이 가리키는 조가 제12조(교환, 반품과 환불)다", () => {
  const section = TERMS.sections.find(item => item.id === RETURN_SUMMARY.sectionId);
  assert.equal(section?.title, "제12조 교환, 반품과 환불");
});

test("요약의 기간·영업일은 제12조와 같다 — 한쪽만 고치면 깨진다", () => {
  const summary = RETURN_SUMMARY.rows.map(([, value]) => value).join("\n");
  assert.deepEqual([...periods(summary)].sort(), [...periods(sectionText("return"))].sort());
});

test("바닥글·요약의 고객센터 번호는 제21조의 고객센터와 같다", () => {
  assert.ok(sectionText("dispute").includes(`고객센터(${TENANT.business.tel})`));
  assert.ok(RETURN_SUMMARY.rows.some(([, value]) => value.includes(TENANT.business.tel)));
});
