# KENKŌ шалгалтын тайлан — 2026-10-13

Эх файл: `KENKO-ecommerce-brand-case-fixed(1).zip`. Анхны ZIP өөрчлөгдөөгүй.

## Батлагдсан бодит мэдээлэл

- ZIP: HTML/CSS/JavaScript static сайт, 5 HTML хуудас, Supabase public config, SQL болон SVG зурагтай. Package manager, build script, Worker backend эх файлд байгаагүй.
- Supabase dashboard-ийн **Kenko Store**, reference `kqwfalavtncvtqksyonp` дээр SELECT query-гаар schema болон pg_policies-ийг уншсан.
- `categories`: `id bigint`, `name text`, `slug text`, `sort_order integer`, `is_active boolean` — кодтой таарсан.
- `menu_items`: `label text NOT NULL`, `link text NOT NULL`, `sort_order integer`, `is_active boolean`; хуучин `name` nullable — кодтой таарсан. Таамгаар name/label сольж засаагүй.
- `products.prescription_type` нь text багана; NULL/OTC/RX-ээс өөр утгатай мөрийн тоо **0**.
- Зургаан хүснэгтэд RLS идэвхтэй. Гэхдээ authenticated write/view policies-ийн `true` нөхцөл бүх нэвтэрсэн хэрэглэгчид админ түвшний үйлдэл олгосон хэвээр байсан.
- `order_items.order_id → orders.id ON DELETE CASCADE` бодитоор байгаа.
- Cloudflare dashboard: төсөл `kenko-store`, Production source `main`, домэйн `e.kenko.mn`, `kenko-store.pages.dev`.
- Production дэлгүүрийг browser-оор уншсан: бүтээгдэхүүн, меню, ангилал, хоёр төрлийн badge ачаалсан; заасан cloud database текст харагдаагүй. Уншсан үед browser error/warning log хоосон байсан. Захиалга илгээгээгүй, мөнгө шилжүүлээгүй.

## Батлагдсан доголдол ба засвар

| Асуудал | Шинэ код |
|---|---|
| Detail брэнд `.eyebrow`-ийн uppercase-д өртсөн | `#pBrand` дээр үсгийн хэлбэрийг хадгална |
| Badge танигдаагүй утгыг OTC гэж харуулж болох | OTC/RX утгыг л харуулна; SQL check constraint |
| Сагсны эвдэрсэн JSON бүх script-ийг зогсоож болох | Оролтыг шалгах shared cart reader |
| Checkout anonymous insert-ийн дараа `.select()` хийсэн, харин anon SELECT policy байхгүй | Нийтийн orders SELECT шаардахгүй RPC |
| Orders ба order_items тусдаа хүсэлтээр хадгалагдсан | Сервер талын нэг transaction; үнийг database-аас бодно |
| Захиалгын доод дүн шалгаагүй | UI болон RPC-д `total >= 100000` |
| Давхар даралт, худалдаалагдахгүй бараа | Submit lock; бараа хасах/алдаа харуулах |
| Нэвтэрсэн бүх хэрэглэгчийг админ гэж үзсэн | Server-managed admin metadata + RPC role gate + restrictive RLS guards |
| Admin идэвхгүй бүтээгдэхүүн/ангиллыг унших боломжгүй байсан | Админ SELECT зөвшөөрөл |
| Идэвхгүй ангилалтай бүтээгдэхүүн засахад dropdown хоосрох | Одоогийн ангиллыг хадгална |
| Mobile дээр дээд цэс бүрэн нуугдсан | Mobile цэс харагдана, хөндлөн scroll ашиглана |
| Database текстийг HTML-д шууд оруулсан | HTML escaping ба холбоосын protocol шалгалт |
| RLS 0 мөр өөрчилсөн ч амжилттай мэт болох | Admin update/delete response-ийг шалгана |
| 0 sale price үнэнд үл тооцогдсон | Nullish үнэ сонгох |
| Захиалгын WhatsApp мэдэгдэл байгаагүй | INSERT-only, secret хамгаалалттай тусдаа Worker бэлтгэсэн |

## Гүйцэтгэсэн шалгалт

Бүх JavaScript болон inline script syntax: **PASS**.

Headless Edge-д database хариуг зориуд өгсөн туршилтын өгөгдлөөр сольж дараах хэрэглэгчийн урсгалыг гүйцэтгэсэн:

- Нүүр хуудасны текст арилсан; Hada Labo/Mixed Case Brand-ийн үсгийн хэлбэр хадгалагдсан.
- ЖОРГҮЙ/RX badge; detail RX badge.
- Search; сагсны нэмэх/хасах/устгах.
- 390px mobile layout, харагдах menu, нүүр хуудас хөндлөн халихгүй; screenshot-ийг нүдээр шалгасан.
- Доод дүнгээс бага захиалга блоклогдсон; яг 100,000₮ идэвхжсэн; тоог бууруулахад дахин хаагдсан.
- Checkout нэг RPC хүсэлт, client authoritative total дамжуулахгүй; давхар submit нэг хүсэлт болсон.
- Амжилтын үед сагс цэвэрлэгдсэн; алдааны үед сагс хадгалагдсан.
- Худалдаалагдахгүй бараа, эвдэрсэн localStorage өгөгдөл.
- Admin role UI gate; prescription/brand хадгалах payload; идэвхгүй ангиллыг хэвээр хадгалах.
- Ангилал болон меню нэмэх/засах/устгах.
- Orders төлөв шинэчлэх/устгах.
- Банкны мэдээлэл ба QPay QR зураг харагдах.
- Browser JavaScript errors: **0**.

Worker-ийн HTTP boundary шалгалт: authorization буруу бол 401; UPDATE ignored; доод дүнгээс бага INSERT blocked; зөв INSERT тогтмол `97691220101` дугаарт template payload үүсгэсэн; хувийн мэдээлэл payload-д ороогүй; provider/network алдааг 502 болгосон. **PASS**, гадны хүсэлтийг mock-оор сольсон, бодит WhatsApp мессеж илгээгээгүй.

## Дараагийн бодит deployment ба тестийн үр дүн

Дээрх анхны шалгалтын дараа хэрэглэгчийн зөвшөөрлөөр SQL суулгаж, давтан ажиллуулах болон RLS/transaction-ийн бодит тестийг гүйцэтгэсэн. Preview/Production deployment болон админ нэвтрэлтийг баталгаажуулсан. Дэлгэрэнгүй нотолгоо, хязгаарлалтыг `LIVE-STATUS.mn.md`-ээс уншина уу.

WhatsApp Worker байршуулсан боловч Meta API илгээгч, approved template болон secret тохиргоо дутуу тул мэдэгдэл ажиллахгүй. Бодит төлбөрийн туршилт хийгдээгүй.
