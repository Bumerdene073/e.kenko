# Wire (wire.mn) автомат QPay — суулгах заавар

Хэрэглэгч захиалга илгээнэ → pay.wire.mn хуудас нээгдэнэ (QPay QR + банкны аппын товч) → төлбөр ормогц Wire манай Worker руу мэдэгдэнэ → захиалга автоматаар **Төлөгдсөн** болно.

Бүрэлдэхүүн:
- `pay-worker/worker.mjs` — Cloudflare Worker `kenko-pay` (нууц түлхүүрүүд зөвхөн энд).
- `sql/wire-payment-setup.sql` — orders-д `wire_payment_intent` багана, RPC-д `wire` арга.
- `site/checkout.html`, `site/supabase-config.js` — сайтын тал. `KENKO_PAY_URL` хоосон бол хуучин QR/данс хэвээр ажиллана.

## 1. Wire бүртгэл
1. https://app.wire.mn — бүртгүүлж, И-мэйл, утас, ДАН-аар баталгаажуулна (эзэмшигч өөрийн нэр дээр).
2. Мөнгө хүлээн авах банкны дансаа холбоно.
3. QPay холболтыг идэвхжүүлнэ.
4. **Зээл (хуваан төлөх):** Connectors хэсгээс StorePay, Pocket Zero-г холбоно. Wire-ээр дамжуулан онлайн гэрээ хийх, эсвэл өөрийн гэрээтэй бол түлхүүрээ оруулна (мөнгө шууд таны данс руу орно). Холбогдсон сонголтууд pay.wire.mn хуудсанд автоматаар гарна; кодонд өөрчлөлт хэрэггүй.
5. Төсөл (project) үүсгээд `sk_live_…` нууц түлхүүрийг хуулж аваад аюулгүй газар хадгална. Хэнд ч, хаана ч бүү илгээ.

## 2. Supabase
1. Supabase → Kenko Store → **SQL Editor** → шинэ query → `sql/wire-payment-setup.sql`-ийг бүхэлд нь хуулж **Run**. "Success" гарна.
2. **Project Settings → API Keys** → **Secret key** (`sb_secret_…`) үүсгэж/хуулна. (Хуучин `service_role` түлхүүр ч болно.) Энэ түлхүүрийг сайтын кодонд хэзээ ч бүү хий.

## 3. Cloudflare Worker
1. Cloudflare → **Workers & Pages** → **Create** → **Create Worker** → нэр `kenko-pay` → **Deploy**.
2. **Edit code** → бүх кодыг устгаад `pay-worker/worker.mjs`-ийн агуулгыг тавина → **Deploy**.
3. Worker → **Settings → Variables and Secrets → Add**:

| Нэр | Төрөл | Утга |
|---|---|---|
| `WIRE_SECRET_KEY` | Secret | `sk_live_…` |
| `SUPABASE_URL` | Text | `https://kqwfalavtncvtqksyonp.supabase.co` |
| `SUPABASE_SERVICE_KEY` | Secret | `sb_secret_…` |
| `ALLOWED_ORIGINS` | Text | `https://e.kenko.mn,https://kenko-review.kenko-store.pages.dev` |

4. Worker-ийн хаяг: `https://kenko-pay.bumerdene.workers.dev` (Cloudflare дээр яг харагдаж буй хаягийг ашиглана).

## 4. Webhook бүртгэх (нэг удаа)
Wire webhook-ийг dashboard-аас биш API-аар бүртгэдэг. Windows дээр **PowerShell** нээгээд:

```powershell
$key = Read-Host "Wire sk_live түлхүүр"
$body = '{"url":"https://kenko-pay.bumerdene.workers.dev/pay/webhook","enabled_events":["payment_intent.succeeded"]}'
Invoke-RestMethod -Method Post -Uri "https://api.wire.mn/v1/webhook_endpoints" `
  -Headers @{ Authorization = "Bearer $key"; "Idempotency-Key" = "kenko-webhook-1" } `
  -ContentType "application/json" -Body $body | ConvertTo-Json
```

- Хариунд `whsec_…` гэсэн нууц утга **ганц л удаа** гарна. Түүнийг Worker → Variables and Secrets дээр `WIRE_WEBHOOK_SECRET` (Secret) нэрээр нэмнэ.
- FortiGate-ийн DNS filter `api.wire.mn`-ийг (pay.wire.mn шиг) "Newly Observed Domain" гэж хааж магадгүй. Тэгвэл DNS domain-filter-т `api.wire.mn`-ийг allow болгоно.

## 5. Сайтыг холбох
1. `site/supabase-config.js` дотор: `window.KENKO_PAY_URL = "https://kenko-pay.bumerdene.workers.dev";`
2. `site/` хавтсыг zip болгож Cloudflare Pages → kenko-store → эхлээд **Preview**, дараа нь **Production** upload.

## 6. Шалгах
1. Preview сайтаас 100,000₮-ийн захиалга хийж **QPay / Банкны апп**-ыг сонгоно → pay.wire.mn нээгдэнэ.
2. Банкны аппаар төлнө → сайт руу буцаж "Төлбөр амжилттай" гарна.
3. Admin → Orders: захиалгын төлбөр **Төлөгдсөн**, арга нь **QPay автомат (Wire)**.
4. Асуудал гарвал Cloudflare → kenko-pay → **Logs**. Wire dashboard → Webhooks хэсгээс алдсан мэдэгдлийг дахин илгээж болно.

Энэ нь бодит мөнгө. Wire API тест горимгүй (зөвхөн `sk_live_`).

## Аюулгүй байдал
- Төлбөрийн дүнг Worker захиалгын хүснэгтээс уншдаг. Browser-оос ирсэн дүнг хэзээ ч ашиглахгүй.
- Захиалгын дугаар + утасны дугаар таарахгүй бол төлбөрийн холбоос үүсгэхгүй.
- Webhook-ийн гарын үсгийг (HMAC-SHA256, 5 минутын хүрээ) шалгаж, дараа нь Wire-ээс төлөвийг дахин уншина. Дүн таарахгүй бол Төлөгдсөн болгохгүй.
- Зөвхөн `pending → paid` шилжүүлнэ. Админ цуцалсан захиалгыг буцааж өөрчлөхгүй.
