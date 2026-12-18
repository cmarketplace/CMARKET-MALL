/** 약관·방침 본문의 모양 — 글은 `terms.ts`·`privacy.ts` 에만 있고, 그리는 일은 `LegalDocument` 가 한다. */

export interface LegalEntry {
  name: string
  fields: readonly (readonly [label: string, value: string])[]
}

export type LegalBlock =
  | string
  | { list: readonly string[] }
  | { entries: readonly LegalEntry[] }
  | { link: { label: string; url: string } }

export interface LegalSection {
  id: string
  title: string
  body: readonly LegalBlock[]
}

export interface LegalDocumentContent {
  title: string
  /** 화면에 적는 시행일 */
  effectiveDate: string
  intro: string
  sections: readonly LegalSection[]
}
