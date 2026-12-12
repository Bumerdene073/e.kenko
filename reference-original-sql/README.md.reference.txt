# KENKŌ Supabase Store

Project URL:
https://kqwfalavtncvtqksyonp.supabase.co

Энэ хувилбар:
- Supabase Auth admin login
- Products cloud database
- Product add / edit / delete
- Image upload
- Logo upload
- Hero text/image settings
- Bank / IBAN / payment note / QPay QR settings
- Public storefront cloud database-аас бүтээгдэхүүн уншина

## 1. Admin user
Supabase -> Authentication -> Users -> Add user
Email/password үүсгэнэ.

## 2. Аюулгүй байдлын зөвлөмж
Supabase Authentication settings дээр public sign-up / new user registration-ийг унтраахыг зөвлөж байна.
Тэгвэл зөвхөн таны гараар үүсгэсэн admin хэрэглэгч нэвтэрнэ.

## 3. Local test
VS Code -> Live Server -> index.html
Admin:
http://127.0.0.1:5500/admin.html

## 4. Анхаарах
`supabase-config.js` дотор publishable/public key байна. Энэ нь browser-д ашиглах зориулалттай.
Secret/service-role key-г frontend-д хэзээ ч бүү хий.

## 5. Дараагийн шат
- checkout page
- payment instruction page
- order table
- order admin
- QPay API integration
- e.kenko.mn deployment


## Ангилал удирдах
Supabase SQL Editor дээр `categories-setup.sql`-ийн кодыг нэг удаа Run хийнэ.

Дараа нь Admin -> Categories хэсгээс:
- шинэ ангилал нэмэх
- нэр / slug / дараалал засах
- сайт дээр харуулах / нуух
- ангилал устгах

боломжтой.

Product form-ийн Ангилал dropdown болон нүүр хуудасны ангиллууд database-аас автоматаар уншигдана.


## Branding / Banner
Supabase SQL Editor дээр `branding-settings-setup.sql` файлын кодыг нэг удаа Run хийнэ.

Admin -> Settings дотроос:
- Logo
- Announcement text
- Hero title / subtitle
- Hero button text / link
- Hero image
- Promo banner title / subtitle / image
- Promo button text / link
- Footer text
- Bank / IBAN / QPay QR

зэргийг код оролдохгүйгээр засна.


## Checkout / Orders
Supabase SQL Editor дээр `orders-setup.sql`-ийг нэг удаа Run хийнэ. Дараа нь checkout.html, Admin -> Orders ажиллана. Энэ нь QPay API автомат баталгаажуулалт биш; QR/дансаар төлөөд admin-аас төлбөрийг Paid болгоно.


## Ангилал + Дээд меню
Supabase SQL Editor дээр `categories-menu-setup.sql`-ийг нэг удаа Run хийнэ.
Admin -> Categories дээр бүтээгдэхүүний ангилал; Admin -> Menu дээр нүүр хуудасны дээд цэсний нэр, холбоос, дараалал, харагдах эсэхийг удирдана.


## Separate Orders page + Delete
1. Supabase SQL Editor дээр `orders-delete-setup.sql` файлыг нэг удаа Run хийнэ.
2. Admin-ийн Orders цэс одоо `orders.html` тусдаа хуудас нээнэ.
3. Захиалга бүр дээр:
   - төлбөрийн төлөв
   - захиалгын төлөв
   - бүтээгдэхүүний дэлгэрэнгүй
   - `Захиалга устгах`
   боломжтой.
4. `orders` устахад `order_items` нь foreign key `on delete cascade`-аар хамт устна.


## Cart controls
Сагс болон checkout дээр `−`, `+`, `Устгах` товч нэмэгдсэн. Нийт үнэ автоматаар шинэчлэгдэнэ. Нэмэлт Supabase SQL шаардлагагүй.


## FINAL READY BUILD
Энэ ZIP нь одоогийн бүх өөрчлөлтийг нэгтгэсэн:
- Supabase admin login
- Products add/edit/delete + image upload
- Categories add/edit/delete
- Top Menu add/edit/delete
- Logo / Hero / Promo / Payment settings
- Cart + / - / Remove
- Checkout
- Separate Orders page
- Order status / payment status
- Order delete
- Footer дээр зөвхөн ADMIN + KENKŌ

### SQL
Хэрэв database setup/repair хэрэгтэй бол `KENKO-MASTER-SETUP.sql`-ийг Supabase SQL Editor дээр Run хийж болно.
Энэ query нь existing products/orders/settings data-г DELETE хийхгүй.

### Deploy
Cloudflare Pages -> kenko-store -> Create deployment -> энэ folder-ийн доторх файлуудыг root түвшинд upload.


## Homepage cleanup
- "Ангиллаар сонгох" section removed from public homepage.
- Public ADMIN button/link removed.
- Footer keeps only KENKŌ branding.


## Brand typography
Product brand text is forced to uppercase and reduced by 1px.


## Prescription badge
Admin -> Products дээр `Жорын төрөл` сонголт нэмэгдсэн:
- Сонгохгүй
- ЖОРГҮЙ
- ЖОРООР ОЛГОНО

Сонгосон үед бүтээгдэхүүний зурагны доод төвд badge хэлбэрээр харагдана.

Supabase SQL Editor дээр `prescription-badge-setup.sql`-ийг нэг удаа Run хийнэ.


## Text cleanup
- Homepage дээрх `Cloud database-аас автоматаар` текст арилсан.
- Brand нэрийг автоматаар UPPERCASE болгохоо больсон.
- Brand нь Admin дээр оруулсан бичлэгийн том/жижиг үсгийг яг хэвээр харуулна.
