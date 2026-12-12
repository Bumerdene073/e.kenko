# KENKŌ — бодит орчинд хийсэн ажил

2026-10-13, Asia/Ulaanbaatar.

## Гүйцэтгэсэн

- `kenko-store` төсөлд Preview болон Production deployment хийсэн. Сайт: https://e.kenko.mn/ ; preview: https://kenko-review.kenko-store.pages.dev/ .
- `secure-checkout-migration.sql`-тай ижил үйлдэлтэй query-г Supabase SQL Editor дээр админ grant-тай хамт нэг transaction-ээр суулгасан. **Success. No rows returned**.
- Дахин ажиллуулж idempotency шалгасан: **Success. No rows returned**.
- Хэрэглэгчийн тодорхой зөвшөөрлөөр `bumerdene@kenko.mn`, UID `27b79107-b75c-4b6b-aeb7-34ba07f2bec3`-д server-managed `kenko_role=admin` эрх олгосон.
- Production-д 38 идэвхтэй бүтээгдэхүүн ачаалж, брэндийн computed `text-transform` нь `none` байгааг шалгасан. Browser error/warning log хоосон.
- Бодит админ нэвтрэлт амжилттай; бүтээгдэхүүн, идэвхгүй бүтээгдэхүүн, ангилал, цэс, Settings ачаалсан.
- Admin Orders хуудас **0 захиалга** гэж алдаагүй ачаалсан. Бодит хэрэглэгчийн захиалга устгаагүй.
- Бодит бүтээгдэхүүний “Засах” form дээр хадгалсан `RX` badge болон `Витамин B12` брэнд зөв ачаалсан; өөрчлөлт хадгалахгүйгээр Цуцлах дарсан.
- Дээд цэсний `гоо-сайхан` slug бүх бүтээгдэхүүнийг харуулдаг доголдлыг бодитоор давтаж баталсан. Одоо ангиллын query холбоос болон хуучин slug URL хоёулаа “Гоо сайхан” ангиллыг сонгоно. Preview, production дээр шалгасан; JavaScript error/warning байхгүй.
- Одоогийн “Гоо сайхан” ангилалд таарах бүтээгдэхүүн байхгүй тул “Тохирох бүтээгдэхүүн олдсонгүй” гэж харуулна. Бүтээгдэхүүний ангиллын мэдээллийг автоматаар өөрчлөөгүй.
- Production checkout дээр 100,000₮-өөс доош дүнгийн илгээх товч хаагдаж, дутаж буй дүн харагдсан. Preview дээр яг 100,000₮ болоход товч идэвхжсэн.

## Database дээр гүйцэтгэсэн бодит тест

Түр бүтээгдэхүүн болон тест захиалгыг transaction дотор үүсгэж, төгсгөлд **ROLLBACK** хийсэн:

- 99,999₮ захиалга reject болсон.
- 100,000₮ захиалга accept болж, orders ба order_items-д тоо, үнэ, нийт дүн зөв хадгалагдсан.
- Anonymous хэрэглэгч orders/order_items унших боломжгүй, шууд orders insert хаагдсан.
- Админ бус authenticated хэрэглэгч orders унших/өөрчлөх/устгах болон products нэмэх боломжгүй.
- Зөвшөөрсөн админ захиалгын төлөв өөрчилж, тест захиалгыг устгаж чадсан; холбоотой order_items cascade-аар устсан.
- Хүчингүй бүтээгдэхүүнтэй захиалга үүсгэхэд дутуу orders мөр үлдээгүй.

SQL Editor-ийн эцсийн үр дүн:

`PASS: minimum order, atomic order/items, anon/nonadmin denied, admin update/delete, cascade, failed-order rollback. Test transaction rolled back.`

Энэ нь SQL/RLS болон хадгалалтын бодит тест. Browser-оор эмийн бодит худалдан авалт илгээгээгүй, банкны шилжүүлэг эсвэл QPay төлбөр хийгээгүй. Identity sequence-д rollback-ийн улмаас дугаарын завсар гарч болох ч тест мөрүүд байнга хадгалагдаагүй.

## WhatsApp-ийн төлөв

- Cloudflare дээр тусдаа `kenko-order-notify` Worker үүсгэж, бэлтгэсэн мэдэгдлийн кодыг байршуулсан.
- Active version: `55745494`. Кодын редактор: **No Problems**.
- Endpoint: `https://kenko-order-notify.bumerdene.workers.dev/order-created`.
- Зориулалт: зөвхөн `orders INSERT`, хүлээн авагч `97691220101`, нийт дүн ≥100,000₮. Админ confirmed төлөвийг хүлээхгүй.
- Worker secret болон Meta-ийн илгээгч, approved template одоогоор тохируулагдаагүй. Supabase outbound webhook-ийг идэвхжүүлээгүй; мэдэгдэл илгээхгүй.
- Public Worker endpoint-ийг browser-оор нээх шалгалт `ERR_BLOCKED_BY_CLIENT` болсон. Dashboard дээр deployment батлагдсан боловч гаднаас HTTP болон WhatsApp хүргэлтийг бодитоор батлаагүй.
- Meta Business API илгээгчийн бүртгэл, шаардлагатай token, approved template болон recipient test-ийг дуусгах шаардлагатай. Энгийн WhatsApp account нь API илгээгчийг орлохгүй.

## Үлдсэн шалгалт

- Бодит зураг upload болон бүх админ CRUD үйлдлийг UI-аас end-to-end гүйцэтгэх. Кодын fixture тестүүд тэнцсэн; database эрх ба production уншилт батлагдсан.
- Meta холболт, WhatsApp утсанд мессеж бодитоор хүрэх.
- QPay invoice/payment verification API болон банкны бодит төлбөр. Одоогийн QPay нь QR зураг, данс нь төлбөрийн заавар хэвээр.

Сайт ба database-ийн үндсэн засвар production-д орсон. WhatsApp-ийг бүрэн ажиллаж байна гэж мэдэгдээгүй.
