// 서비스 카드 사진 — `npm test` (node --test, 의존성 없음).
//
// 실사진(Pexels·Unsplash)만 쓰고 출처는 public/images/services/SOURCES.md 에 적는다.
// 대표 2026-12-22 «서비스 사진 세 장도 상표 없는 걸로» — 상표·글씨 자리만 흐린 세 장은 1200×900 이고, 무엇을 흐렸는지 SOURCES.md 에 적혀 있다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const { SERVICE_PHOTOS } = await import("./office-services.ts");

const ROOT = new URL("../../", import.meta.url).pathname;
const DIR = join(ROOT, "public/images/services");
const SOURCES = readFileSync(join(DIR, "SOURCES.md"), "utf8");

/** JPEG 의 가로·세로(SOF 표지에서 읽는다) */
function jpegSize(file) {
  const b = readFileSync(file);
  assert.equal(b.readUInt16BE(0), 0xffd8, `${file}: JPEG 아님`);
  for (let i = 2; i < b.length; ) {
    const marker = b.readUInt16BE(i);
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xffc0 && marker <= 0xffcf && ![0xffc4, 0xffc8, 0xffcc].includes(marker)) {
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error(`${file}: 크기를 못 읽음`);
}

test("서비스 사진마다 파일과 SOURCES.md 출처 줄이 있다", () => {
  for (const key of SERVICE_PHOTOS) {
    assert.ok(existsSync(join(DIR, `${key}.jpg`)), `${key}.jpg`);
    assert.match(SOURCES, new RegExp(`^${key} \\| .*\\| (Pexels|Unsplash) License \\| \\d{4}-\\d{2}-\\d{2}$`, "m"), key);
  }
});

test("상표·글씨를 흐린 세 장(대표 12-22)은 1200×900 이고, 무엇을 흐렸는지 SOURCES.md 에 적혀 있다", () => {
  for (const key of ["fire-safety", "aircon-cleaning", "bidet"]) {
    assert.deepEqual(jpegSize(join(DIR, `${key}.jpg`)), { width: 1200, height: 900 }, key);
    assert.match(SOURCES, new RegExp(`^${key} \\| (same Pexels photo|previous file)`, "m"), `${key}: 고친 기록`);
  }
  assert.match(SOURCES, /## Edits — brand marks removed \(2026-12-22\)/);
});
