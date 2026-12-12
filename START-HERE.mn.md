# KENKŌ — шинэчилсэн багцыг ашиглах дараалал

Огноо: 2026-10-13. Үндсэн сайт ба SQL production-д суусан. Одоогийн төлөвийг `LIVE-STATUS.mn.md`-ээс уншина уу. Доорх алхмууд нь дахин суулгах/шалгах лавлагаа; одоо SQL болон deployment-ийг дахин хийх шаардлагагүй. WhatsApp Meta холболт дутуу хэвээр.

## Багцын бүтэц

- `site/`: Cloudflare Pages-д байршуулах сайт. `index.html` энэ хавтасны үндсэн түвшинд байна.
- `sql/schema-audit.sql`: database-ийн бүтэц, RLS, эрхүүдийг зөвхөн унших query.
- `sql/secure-checkout-migration.sql`: админ эрх, нэг үйлдлээр захиалга хадгалах RPC, 100,000₮ доод дүн.
- `sql/grant-admin.sql`: таны сонгосон хэрэглэгчид админ эрх олгох код.
- `whatsapp-worker/`: шинэ захиалга үүссэн даруйд WhatsApp API руу мэдэгдэл дамжуулах тусдаа Worker.
- `WHATSAPP-SETUP.mn.md`: WhatsApp холбох алхам.
- `VERIFICATION.mn.md`: юу шалгасан, юу баталгаажаагүй тайлан.
- `reference-original-sql/`: анхны ZIP-ийн SQL-ийг лавлагаанд зориулж `.txt` хэлбэрээр хадгалсан. Шинэ хувилбарыг тохируулахдаа эдгээрийг ажиллуулахгүй.

`KENKO-cloudflare-pages.zip` нь зөвхөн сайт байршуулдаг ZIP. SQL, Worker, заавар нь `KENKO-complete-package-live.zip` дотор байна. Бүтэн багцыг Cloudflare руу бүхэлд нь upload хийхгүй.

## 1. Supabase-ийн тохиргоо

Бодит төслийн баганууд, RLS, захиалгын cascade холбоосыг энэ ажлын үеэр зөвхөн унших query-гаар шалгасан. Migration өөрөө дахин бүтэц шалгаж, зөрүү гарвал transaction-ийг зогсооно; баганын нэрийг таамгаар солихгүй.

1. Supabase → `Kenko Org` → `Kenko Store` төслийг нээнэ. Project reference: `kqwfalavtncvtqksyonp`.
2. `SQL Editor` → шинэ query нээнэ.
3. `sql/schema-audit.sql`-ийг бүхэлд нь хуулж тавиад **Run** дарна. Энэ query мэдээлэл уншина.
4. Site upload хийхэд бэлэн болгосны дараа `sql/secure-checkout-migration.sql`-ийг шинэ query-д бүхэлд нь хуулж **Run** дарна. Амжилттай дууссан үр дүнг шалгана. Энэ нь public checkout-ийн хуучин шууд insert замыг хааж, шинэ RPC-г нээнэ; хуучин ба шинэ сайт хооронд урт завсар гаргахгүй.
5. `Authentication` → `Users` → өөрийн админ болгох хэрэглэгчийг нээнэ → **User UID**-г хуулна. Бусад хэрэглэгчийг автоматаар админ гэж үзэхгүй.
6. `sql/grant-admin.sql` доторх `REPLACE_WITH_ADMIN_UUID`-г тэр UID-гаар солино.
7. Үүнийг `SQL Editor`-ийн шинэ query-д бүхэлд нь тавьж **Run** дарна.
8. Шинэ сайтын `/admin.html` дээр нэвтэрнэ. Өмнө нэвтэрсэн бол гарч дахин нэвтэрнэ.

Migration давтан ажиллах зориулалттай `IF NOT EXISTS`, `DROP POLICY IF EXISTS`, `CREATE OR REPLACE FUNCTION` ашигласан. Давтан ажиллуулах database туршилт амжилттай болсон. SQL алдаа гарвал үргэлжлүүлэн бусад SQL ажиллуулахгүй; бүтэн error-ийг хадгалж оношлуулна. Уг migration шинэ database үүсгэх master setup биш.

## 2. Cloudflare Pages — эхлээд Preview

Cloudflare дээр `kenko-store` → production source `main`, домэйн `e.kenko.mn` байгааг уншиж баталгаажуулсан.

1. Cloudflare → **Workers & Pages** → **kenko-store**.
2. **Create deployment** → **Preview** сонгоно.
3. Preview branch нэрээ оруулна (жишээ нь `kenko-review`).
4. `KENKO-cloudflare-pages.zip`-ийг upload хийнэ. Upload дотор `index.html`, `admin.html`, `app.js`, `styles.css`, `assets/` үндсэн түвшинд байх ёстой.
5. **Save and Deploy** дарна.
6. Гарсан preview холбоосоор доорх шалгалтыг хийнэ. Preview нь config-ийн дагуу мөн адил Supabase төсөлтэй холбогдоно; илгээсэн тест захиалга бодит database-д бүртгэгдэнэ. Хийсвэр хэрэглэгчийн мэдээлэл ашиглаж, төлбөрийн бодит шилжүүлэг хийхгүй.
7. Шалгалтууд амжилттай болсон дараа **Create deployment** → **Production** → мөн Pages ZIP → **Save and Deploy**.
8. `e.kenko.mn`-ийг шинэчилж, доорх шалгалтыг дахин хийнэ. Домэйн болон төслийн нэрийг өөрчлөх шаардлагагүй.

Cloudflare-ийн [Direct Upload заавар](https://developers.cloudflare.com/pages/get-started/direct-upload/)-т ZIP upload болон Preview/Production сонголтыг тайлбарласан. Хэрэв ирээдүйд Git integration-д шилжүүлсэн бол dashboard ZIP upload-ийн оронд тухайн төслийн Git deployment урсгалыг ашиглана. Энэ ZIP-д build command эсвэл шинэ Worker runtime шаардлагагүй; WhatsApp Worker тусдаа.

## 3. Бодит орчинд шалгах зүйлс

1. Нүүр хуудас: хуучин cloud database текст байхгүй; ангилал ба дээд цэс ачаална.
2. Admin → Products: брэндийг `Hada Labo` шиг холимог үсгээр хадгалаад жагсаалт, дэлгэрэнгүй хуудсанд яг хэвээр харагдахыг шалгана.
3. Products → Жорын төрөл: `ЖОРГҮЙ`, `ЖОРООР ОЛГОНО`, `Сонгохгүй` тус бүрийг хадгалж, reload хийсний дараа зурагны доод төвд зөв харуулахыг шалгана.
4. Сагс, checkout: `+`, `−`, `Устгах`; нийт дүнг шалгана. 99,999₮ дүнг илгээхгүй; 100,000₮ болон түүнээс дээш зөвшөөрнө. Доод дүнд хүрэхэд дутаж буй мөнгийг харуулна.
5. Захиалга илгээсний дараа Supabase → **Table Editor** → **orders**, **order_items**: нэг захиалга, зөв барааны мөрүүд, үнэ, тоо, нийт дүнг тулгана. Төлөв нь `new`, `pending` байна.
6. Admin → Orders: төлөв өөрчлөх, шүүх, хайх. Зөвхөн зориуд үүсгэсэн тест захиалгыг устгаж, түүний барааны мөрүүд хамт устсаныг шалгана.
7. Админ эрхгүй хэрэглэгч Orders-г унших/өөрчлөх/устгах боломжгүй, Products/Categories/Menu/Settings болон зураг upload үйлдлүүд хаагдсан эсэхийг database API түвшинд шалгана. UI харагдахгүй байх нь дангаараа RLS-ийн нотолгоо биш.
8. Settings → Bank/QPay QR: данс ба QR зураг харагдахыг шалгана. QR харуулсан нь төлбөр орсны баталгаа биш; QPay invoice/payment verification API энэ кодод байхгүй.
9. WhatsApp тохиргоог дуусгасны дараа 100,000₮-ийн шинэ тест захиалга илгээж, +976 91220101 дээр мэдэгдэл ирснийг шалгана. Админ баталгаажуулахыг хүлээхгүй.

## 4. Алдаа гарвал

- Browser → Developer Tools → **Console**: бүтэн error, аль хуудас, ямар үйлдэл хийснийг авна.
- **Network**: алдаатай Supabase/RPC хүсэлтийн status болон response-ийг авна. Authorization header, token, нууц үг хуулж өгөхгүй.
- Supabase SQL error: бүтэн message болон SQL файлын нэрийг авна.
- WhatsApp Worker: Cloudflare → Worker → **Logs**. API хүлээн авсан эсэх, алдааны code-г шалгана. `accepted` нь WhatsApp утсанд хүрсэн гэсэн үг биш.

Сүлжээ тасарч, захиалга хадгалагдсан эсэх нь тодорхойгүй бол дахин илгээхээс өмнө Orders-оос шалгана. Давхар даралтыг UI хаадаг боловч тасарсан хүсэлтийг дараа дахин илгээхэд үүсэх давхардлыг серверийн idempotency системээр хараахан хамгаалаагүй.
