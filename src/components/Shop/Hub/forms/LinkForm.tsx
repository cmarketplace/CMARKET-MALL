'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { CheckCircle2, Link2, Loader2 } from 'lucide-react'

import { useShop } from '@/app/providers/ShopProvider'
import type { Product } from '@/components/Shop/product.data'
import type { ItemRequest, ItemRequestDraft } from '@/lib/item-request-types'
import {
  ITEM_REQUEST_FIELDS,
  ITEM_REQUEST_LIMITS,
  itemRequestErrors,
  requestUrl,
  titleFromShare,
  type ItemRequestErrors,
} from '@/lib/item-request-validate'
import type { LinkPreview } from '@/lib/link-preview'
import { LINK_SHOPS, shopOf } from '@/lib/link-shops'
import { LoginRequiredError } from '@/lib/place-order'
import { sessionFilledLabels } from '@/lib/request-contact'
import { newRequestKey, sendItemRequest } from '@/lib/send-request'
import { contactStoreFor } from '@/lib/remembered'

import { SubmitError, useContactDraft, useSessionContact } from '../../Requests/RequestKit'

type FieldName = keyof ItemRequestDraft

interface PreviewState {
  status: 'idle' | 'loading' | 'done'
  url: string | null
  preview: LinkPreview | null
  matches: Product[]
}

const IDLE: PreviewState = { status: 'idle', url: null, preview: null, matches: [] }

// 휴대폰에서는 16px — 그보다 작으면 iOS 가 칸을 누를 때 화면을 확대한다. 틀린 칸은 테두리도 빨갛게.
const controlClass =
  'text-text block min-h-11 w-full rounded-control border border-border bg-white px-3 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-primary aria-invalid:border-[#B3261E] sm:text-sm'

/**
 * 링크로 물품등록 요청 — 인터넷에서 본 상품 링크를 남기면 담당자가 공급사를 찾아 세모네모에 올리고, 올라가면
 * 세모가 남긴 휴대폰·이메일로 알린다(2026-12-16 대표 결정, 그 전에는 «링크로 사기»). 원장은 세모 #2167.
 *
 * 붙여 넣으면 미리보기로 물품 이름을 채우고, 몰에 비슷한 상품이 이미 있으면 그 자리에서 보여 준다 — 기다리지 않고
 * 바로 사는 게 가장 빠르다. 미리보기는 못 불러와도 괜찮다(쇼핑몰이 자주 막는다). 이름만 적으면 접수된다.
 * 가격·결제는 묻지 않는다 — 요청만으로는 주문되지 않고, 등록된 물품을 몰에서 사면서 정해진다.
 */
export default function LinkForm({
  initialLink,
  initialQuantity,
  stub,
}: {
  initialLink: string
  initialQuantity: string
  stub: boolean
}) {
  const { cartOwner } = useShop()
  const { contact, set: setContact } = useContactDraft()
  const filledFromSession = sessionFilledLabels(contact, useSessionContact())
  const [link, setLink] = useState(initialLink)
  const [title, setTitle] = useState('')
  const [quantity, setQuantity] = useState(initialQuantity)
  const [memo, setMemo] = useState('')
  const [errors, setErrors] = useState<ItemRequestErrors>({})
  const [busy, setBusy] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [needsLogin, setNeedsLogin] = useState(false)
  const [created, setCreated] = useState<ItemRequest | null>(null)
  const [state, setState] = useState<PreviewState>(IDLE)

  const formRef = useRef<HTMLFormElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** 지금 보고 있는 주소 — 늦게 온 앞 링크의 답이 새 링크를 덮지 않게 */
  const previewing = useRef<string | null>(null)
  const titleTouched = useRef(false)
  /** 같은 내용을 다시 보내면 같은 키 — 세모에 한 건으로 남는다. 내용을 고치면 다른 요청이다. */
  const lastSend = useRef<{ content: string; key: string } | null>(null)

  const draft: ItemRequestDraft = {
    link,
    title,
    quantity,
    memo,
    organizationName: contact.organization,
    contactName: contact.name,
    contactPhone: contact.tel,
    contactEmail: contact.email ?? '',
  }
  const url = requestUrl(link)

  const fillTitle = (value: string) => {
    if (titleTouched.current || !value) return
    setTitle(value.slice(0, ITEM_REQUEST_LIMITS.title))
    setErrors(current => ({ ...current, title: undefined }))
  }

  const loadPreview = async (text: string) => {
    const target = requestUrl(text)
    if (!target) return
    previewing.current = target
    fillTitle(titleFromShare(text))
    setState({ status: 'loading', url: target, preview: null, matches: [] })
    let payload: { preview?: LinkPreview | null; matches?: Product[] } | null = null
    try {
      const response = await fetch(`/api/shop/link-preview?url=${encodeURIComponent(target)}`, { cache: 'no-store' })
      payload = await response.json()
    } catch {
      // 미리보기는 곁들이는 칸이다 — 없어도 접수된다.
    }
    if (previewing.current !== target) return
    setState({ status: 'done', url: target, preview: payload?.preview ?? null, matches: payload?.matches ?? [] })
    fillTitle(payload?.preview?.title ?? '')
  }

  // 링크를 들고 들어왔으면(`?url=`·`?qty=`) 한 번 불러온다.
  useEffect(() => {
    if (!requestUrl(initialLink)) return
    const handle = setTimeout(() => void loadPreview(initialLink), 0)
    return () => clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onLinkChange = (value: string) => {
    setLink(value)
    if (timer.current) clearTimeout(timer.current)
    const target = requestUrl(value)
    if (!target) {
      previewing.current = null
      setState(IDLE)
      return
    }
    if (target === state.url) return
    timer.current = setTimeout(() => void loadPreview(value), 500)
  }

  /** 고치는 동안에는 있던 오류만 거둔다. 새 오류는 칸을 벗어나거나 보낼 때 낸다. */
  const clearError = (...fields: FieldName[]) =>
    setErrors(current =>
      fields.some(field => current[field]) ? { ...current, ...Object.fromEntries(fields.map(field => [field, undefined])) } : current,
    )

  const checkOnBlur = (field: FieldName) => {
    if (!draft[field].trim()) return
    const message = itemRequestErrors(draft)[field]
    if (message) setErrors(current => ({ ...current, [field]: message }))
  }

  const bind = (field: FieldName, also: FieldName[] = []) => ({
    name: field,
    value: draft[field],
    error: errors[field],
    onInput: () => clearError(field, ...also),
    onBlur: () => checkOnBlur(field),
  })

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    const found = itemRequestErrors(draft)
    setErrors(found)
    setSendError(null)
    const first = ITEM_REQUEST_FIELDS.find(field => found[field])
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }

    const content = JSON.stringify(draft)
    if (lastSend.current?.content !== content) lastSend.current = { content, key: newRequestKey('item') }
    setBusy(true)
    setNeedsLogin(false)
    try {
      const request = await sendItemRequest(draft, lastSend.current.key)
      contactStoreFor(cartOwner).set(contact)
      setCreated(request)
    } catch (caught) {
      if (caught instanceof LoginRequiredError) {
        setNeedsLogin(true)
        setSendError('요청을 보내려면 로그인해 주세요.')
      } else {
        setSendError(caught instanceof Error ? caught.message : '요청을 보내지 못했습니다.')
      }
    } finally {
      setBusy(false)
    }
  }

  const another = () => {
    if (timer.current) clearTimeout(timer.current)
    previewing.current = null
    titleTouched.current = false
    lastSend.current = null
    setLink('')
    setTitle('')
    setQuantity('')
    setMemo('')
    setErrors({})
    setState(IDLE)
    setCreated(null)
  }

  if (created) return <Received request={created} stub={stub} onAnother={another} />

  return (
    <form
      ref={formRef}
      onSubmit={send}
      noValidate
      aria-label="링크로 물품등록 요청"
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8"
    >
      <div className="border-border space-y-6 rounded-2xl border bg-white p-5 sm:p-6">
        <Control {...bind('link')} label="상품 링크" required hint="쇼핑몰 앱에서 «공유하기»로 복사한 글을 그대로 붙여 넣어도 됩니다.">
          {props => (
            <span className="relative block">
              <Link2 size={16} aria-hidden="true" className="text-muted pointer-events-none absolute top-3.5 left-3" />
              <textarea
                {...props}
                className={`${props.className} pl-9 break-all`}
                rows={2}
                onChange={event => onLinkChange(event.target.value)}
                inputMode="url"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://"
              />
            </span>
          )}
        </Control>
        <p className="text-muted -mt-4 text-xs leading-5">
          {LINK_SHOPS.map(entry => entry.name).join(' · ')} 등 · 그 밖의 쇼핑몰 링크도 받습니다
        </p>

        {url && <PreviewCard state={state} shopName={shopOf(url)?.name ?? null} />}

        <Control {...bind('title')} label="물품 이름" required hint="링크에서 읽히면 채워 드립니다. 모델명·규격까지 적으면 더 정확합니다.">
          {props => (
            <input
              {...props}
              onChange={event => {
                titleTouched.current = event.target.value !== ''
                setTitle(event.target.value)
              }}
              maxLength={ITEM_REQUEST_LIMITS.title}
              enterKeyHint="next"
            />
          )}
        </Control>

        <Control {...bind('quantity')} label="필요한 수량" hint="예: 30개, 5박스">
          {props => <input {...props} onChange={event => setQuantity(event.target.value)} maxLength={ITEM_REQUEST_LIMITS.quantity} enterKeyHint="next" />}
        </Control>

        <Control {...bind('memo')} label="요청 내용" hint="색상·옵션, 필요한 날짜, 비슷한 제품도 괜찮은지">
          {props => <textarea {...props} rows={3} onChange={event => setMemo(event.target.value)} maxLength={ITEM_REQUEST_LIMITS.memo} />}
        </Control>
      </div>

      <div className="border-border space-y-5 rounded-2xl border bg-white p-5 lg:sticky lg:top-32 lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto">
        <fieldset className="space-y-4">
          <legend className="text-text text-base font-semibold">등록되면 알려 드릴 곳</legend>
          <p className="text-muted -mt-2 text-sm leading-6">휴대폰 번호와 이메일 중 하나는 꼭 적어 주세요. 등록되면 바로 구매할 수 있는 주소를 보내 드립니다.</p>
          {filledFromSession.length > 0 && (
            <p className="text-muted -mt-2 text-xs leading-5">로그인한 계정 정보로 채운 칸이 있습니다({filledFromSession.join('·')}). 다르면 고쳐 주세요.</p>
          )}
          <Control {...bind('organizationName')} label="기관·회사 이름">
            {props => (
              <input {...props} onChange={setContact('organization')} autoComplete="organization" maxLength={ITEM_REQUEST_LIMITS.organizationName} enterKeyHint="next" />
            )}
          </Control>
          <Control {...bind('contactName')} label="담당자 이름" required>
            {props => <input {...props} onChange={setContact('name')} autoComplete="name" maxLength={ITEM_REQUEST_LIMITS.contactName} enterKeyHint="next" />}
          </Control>
          <Control {...bind('contactPhone')} label="휴대폰 번호" hint="예: 010-1234-5678 · 등록 알림 문자를 받습니다">
            {props => (
              <input
                {...props}
                type="tel"
                inputMode="tel"
                onChange={setContact('tel')}
                autoComplete="tel"
                maxLength={ITEM_REQUEST_LIMITS.contactPhone}
                enterKeyHint="next"
              />
            )}
          </Control>
          <Control {...bind('contactEmail', ['contactPhone'])} label="이메일">
            {props => (
              <input
                {...props}
                type="email"
                onChange={setContact('email')}
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={ITEM_REQUEST_LIMITS.contactEmail}
                enterKeyHint="send"
              />
            )}
          </Control>
        </fieldset>

        <SubmitError error={sendError} needsLogin={needsLogin} next="/shop/request?type=link" />
        <button
          type="submit"
          disabled={busy}
          className="bg-primary hover:bg-primary-dark h-12 w-full cursor-pointer rounded-control text-sm font-semibold text-white transition-colors disabled:opacity-60"
        >
          {busy ? '보내는 중…' : '물품등록 요청하기'}
        </button>
        <p className="text-muted text-xs leading-5">
          요청만으로는 주문되지 않습니다. 등록되면 몰에서 가격을 보고 구매하시면 됩니다. 등록하지 못하면 그 까닭을 «내 요청»에 남겨 드립니다.
        </p>
      </div>
    </form>
  )
}

interface ControlProps {
  id: string
  name: string
  value: string
  required: boolean
  className: string
  'aria-invalid': true | undefined
  'aria-describedby': string | undefined
  onInput: () => void
  onBlur: () => void
}

/** 보이는 이름표 + 도움말 + 오류를 칸 하나에 묶는다. 오류는 칸 바로 밑에, 화면 읽기 프로그램이 칸과 함께 읽는다. */
function Control({
  name,
  label,
  hint,
  error,
  required = false,
  value,
  onInput,
  onBlur,
  children,
}: {
  name: string
  label: string
  hint?: string
  error?: string
  required?: boolean
  value: string
  onInput: () => void
  onBlur: () => void
  children: (props: ControlProps) => ReactNode
}) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div>
      <label htmlFor={id} className="text-text mb-1.5 block text-sm font-semibold">
        {label}
        {required && <span className="text-muted ml-1.5 text-xs font-normal">필수</span>}
      </label>
      {children({
        id,
        name,
        value,
        required,
        className: controlClass,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy || undefined,
        onInput,
        onBlur,
      })}
      {hint && (
        <p id={`${id}-hint`} className="text-muted mt-1.5 text-xs leading-5">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm leading-5 text-[#B3261E]">
          {error}
        </p>
      )}
    </div>
  )
}

function PreviewCard({ state, shopName }: { state: PreviewState; shopName: string | null }) {
  return (
    <div className="bg-blue-tint rounded-xl p-4" aria-live="polite">
      {state.status !== 'done' ? (
        <p className="text-muted flex items-center gap-2 text-sm">
          <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> 링크를 확인하는 중…
        </p>
      ) : state.preview?.title ? (
        <div className="flex gap-4">
          {state.preview.image && (
            // 외부 쇼핑몰 이미지 — next/image 원격 도메인 목록에 넣지 않으려고 img 를 쓴다(미리보기 한 장).
            // eslint-disable-next-line @next/next/no-img-element
            <img src={state.preview.image} alt="" referrerPolicy="no-referrer" className="h-20 w-20 shrink-0 rounded-media bg-white object-contain" />
          )}
          <div className="min-w-0">
            <span className="text-primary rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold">{state.preview.shop}</span>
            <p className="text-text mt-1.5 line-clamp-2 text-sm font-semibold">{state.preview.title}</p>
          </div>
        </div>
      ) : (
        <p className="text-muted text-sm leading-6">
          {shopName ? `${shopName} 링크입니다.` : '링크를 받았습니다.'} 상품 정보를 자동으로 읽지 못했으니 물품 이름을 확인해 주세요. 담당자가 링크를 열어 봅니다.
        </p>
      )}

      {state.matches.length > 0 && (
        <div className="border-border mt-4 border-t pt-3">
          <p className="text-text text-sm font-semibold">비슷한 상품이 세모네모에 이미 있어요. 같은 제품이면 바로 사는 게 가장 빠릅니다.</p>
          <ul className="mt-1">
            {state.matches.map(product => (
              <li key={product.id}>
                <Link
                  href={`/shop/${product.id}`}
                  className="text-primary flex min-h-11 items-center justify-between gap-3 text-sm font-semibold hover:underline"
                >
                  <span className="min-w-0 truncate">{product.name}</span>
                  <span className="shrink-0">보러 가기 ›</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function Received({ request, stub, onAnother }: { request: ItemRequest; stub: boolean; onAnother: () => void }) {
  return (
    <div className="bg-highlight-soft rounded-2xl px-6 py-6" role="status">
      <p className="text-highlight-strong flex items-center gap-2 text-base font-semibold">
        <CheckCircle2 size={20} aria-hidden="true" />
        물품등록 요청을 받았습니다
      </p>
      <p className="text-text mt-3 text-sm break-words">
        <span className="font-semibold tabular-nums">{request.requestNo}</span>
        <span className="text-muted"> · {request.title}</span>
      </p>
      <p className="text-muted mt-3 text-sm leading-6">
        담당자가 공급사를 찾아 세모네모에 등록합니다. 등록되면 남겨 주신 휴대폰·이메일로 바로 구매할 수 있는 주소를 보내 드립니다. 진행 상황은
        «내 요청»에서 볼 수 있습니다.
      </p>
      {stub && (
        <p className="text-highlight-strong mt-2 text-xs font-semibold">
          세모 연동이 없는 환경이라 이 요청은 로컬에만 남고 담당자에게 전달되지 않습니다.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/shop/requests"
          className="bg-primary hover:bg-primary-dark inline-flex min-h-11 items-center rounded-control px-5 text-sm font-semibold text-white transition-colors"
        >
          내 요청 보기
        </Link>
        <button
          type="button"
          onClick={onAnother}
          className="text-primary inline-flex min-h-11 cursor-pointer items-center rounded-control px-5 text-sm font-semibold transition-colors hover:bg-white/70"
        >
          다른 링크 남기기
        </button>
      </div>
    </div>
  )
}
