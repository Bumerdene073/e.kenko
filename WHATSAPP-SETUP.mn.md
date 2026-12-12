# Шинэ захиалгыг WhatsApp руу шууд мэдэгдэх

Хүлээн авагч: **+976 91220101**. Trigger: `orders` хүснэгтэд **INSERT** амжилттай commit болох. `confirmed` төлөв рүү шилжихийг хүлээхгүй.

Одоогоор та энгийн WhatsApp ашиглаж байгаа тул автомат API илгээгч холбогдоогүй. Энгийн WhatsApp дугаар мэдэгдэл хүлээн авч болно; сайт өөрөө тэр аппыг ашиглан автоматаар илгээхгүй. Илгээгч нь Meta-д холбосон тусдаа Business Platform дугаар байна.

## 1. Meta дээр илгээгч ба загвар

1. [Meta for Developers](https://developers.facebook.com/) → өөрийн Business app → **WhatsApp** → **API Setup**. Business Platform холболт байхгүй бол эхлээд Meta-ийн onboarding алхмуудыг дуусгана. Одоогийн дугаараа шууд шилжүүлэхгүй; илгээгчийн дугаар ба 91220101 хүлээн авагчийг ялгана.
2. API Setup-ийн **Phone number ID**, тухайн app-д ашиглагдаж буй **Graph API version**-г авна.
3. Туршилтын горимд **To / Recipient** хэсэгт `+976 91220101`-г нэмээд тухайн утсанд ирэх баталгаажуулалтыг өөрөө дуусгана.
4. **WhatsApp Manager** → **Message templates** → **Create template**.
5. Нэр: `kenko_new_order`. Ангилал: зорилгод нь тохирох **Utility** ангиллыг Meta-д хянуулна. Хэл: **English (US)** (`en_US`) гэсэн жишээг доорх код ашиглана. Өөр хэлээр зөвшөөрүүлсэн бол Worker-ийн хэлний кодыг яг тэр кодоор тохируулна.
6. Body жишээ:

   `KENKO: New order #{{1}} has been received. Total: {{2}}. View the order in the admin panel: https://e.kenko.mn/orders.html`

   Variable sample: `{{1}}` = `43`; `{{2}}` = `100,000₮`.
7. Загвар **Approved** болсон эсэхийг шалгана. Нэр, хэл, хоёр body variable нь Worker-ийн тохиргоотой таарна. Header болон button variable нэмсэн бол кодыг мөн өөрчлөх шаардлагатай.
8. Production-д хугацаатай test token ашиглахгүй. Meta-ийн тохирох system user/token эрхийн урсгалаар илгээх эрхтэй token үүсгэж, зөвхөн Cloudflare secret-д оруулна. Token-оо чатад, ZIP-д, `supabase-config.js`-д хийхгүй.

Бизнес эхэлж илгээх мэдэгдэлд approved template хэрэгтэй. KENKŌ эмийн бүтээгдэхүүнтэй тул Meta-ийн эм, эмнэлгийн бүтээгдэхүүний хэрэглээний хязгаарлалтад нийцэх эсэхийг Meta дээр баталгаажуулах шаардлагатай; template батлагдах эсвэл хүргэгдэнэ гэж урьдчилан батлахгүй. Worker нь хэрэглэгчийн нэр, утас, хаяг, эмийн нэрийг WhatsApp руу дамжуулахгүй. [Meta-ийн одоогийн бодлого](https://whatsappbusiness.com/policy/).

## 2. Cloudflare дээр тусдаа Worker

Одоогийн төлөв: `kenko-order-notify` Worker болон кодыг байршуулсан. Дахин Worker үүсгэх шаардлагагүй; доорх 4-р алхмаас тохиргоог үргэлжлүүлнэ. Бодит webhook хаяг: `https://kenko-order-notify.bumerdene.workers.dev/order-created`. Meta мэдээлэл бэлэн болсон дараа secret тохируулна.

1. Cloudflare → **Workers & Pages** → **Create application** → Worker үүсгэх → **Hello World**.
2. Нэрийг `kenko-order-notify` болгоно. `kenko-store` Pages төслийг солихгүй.
3. Worker → **Edit code** → `whatsapp-worker/worker.mjs` файлын кодыг бүхэлд нь тавина → **Deploy**.
4. Worker → **Settings** → **Variables and Secrets** → **Add**. Дараах утгуудыг оруулна:

| Нэр | Төрөл | Утга |
|---|---|---|
| `WEBHOOK_SECRET` | Secret | Өөрийн үүсгэсэн урт, санамсаргүй нууц утга; Supabase webhook-д мөн адил хэрэглэнэ |
| `WA_ACCESS_TOKEN` | Secret | Meta-ийн илгээх эрхтэй token |
| `WA_PHONE_NUMBER_ID` | Text | Илгээгчийн Phone number ID; утасны дугаар биш |
| `WA_API_VERSION` | Text | API Setup дээр заасан `v…` хувилбар |
| `WA_TEMPLATE_NAME` | Text | `kenko_new_order`, эсвэл яг батлагдсан нэр |
| `WA_TEMPLATE_LANGUAGE` | Text | Батлагдсан загварын хэлний код; энэ жишээнд `en_US` |

5. Settings-ийн өөрчлөлтийг **Deploy / Save** хийж идэвхжүүлнэ.
6. Worker-ийн **Visit** холбоос дахь HTTPS хаягийг авна. Webhook URL нь тэр хаяг + `/order-created`. Хаягийг таамгаар зохиохгүй; dashboard дахь бодит хаягийг ашиглана.

Код нууц утгууд дутуу бол мэдэгдэл илгээхгүй, `503` буцаана. Браузерын checkout энэ Worker-ийг шууд дуудахгүй.

## 3. Supabase Database Webhook

Сайт болон `secure-checkout-migration.sql`-ийн шинэ хувилбар ажиллаж буйг эхлээд шалгана. Ингэснээр orders ба order_items нэг transaction-ээр хадгалагдана.

1. Supabase → **Kenko Store** → **Database** → **Webhooks**. Шинэ интерфэйс дээр Integrations дотор харагдвал **Database Webhooks**-ийг сонгоно.
2. Шаардлагатай бол webhook боломжийг идэвхжүүлнэ → **Create a new hook / Create webhook**.
3. Нэр: `kenko_new_order_whatsapp`.
4. Schema: `public`; Table: `orders`.
5. Event: зөвхөн **INSERT**. **UPDATE**, **DELETE**-ийг сонгохгүй.
6. Type: **HTTP Request**; Method: **POST**; URL: Worker-ийн бодит `/order-created` HTTPS хаяг.
7. Headers:
   - `Content-Type`: `application/json`
   - `Authorization`: `Bearer ` гэсний дараа Worker-ийн `WEBHOOK_SECRET`-тэй яг ижил утга.
8. HTTP timeout сонголт байвал `15000` milliseconds тохируулна. Worker Meta хүсэлтээ 10 секундэд timeout хийнэ.
9. **Create webhook** дарна. Хэрэв ийм нэртэй hook байгаа бол давхар үүсгэхгүй; түүний event, URL, headers-ийг шалгана.

[Supabase Database Webhooks](https://supabase.com/docs/guides/database/webhooks) нь хүснэгтийн өөрчлөлтийг асинхрон HTTP хүсэлтээр дамжуулдаг. Иймээс захиалга амжилттай хадгалагдах нь WhatsApp утсанд мэдэгдэл хүрсэнтэй тусдаа үйл явдал. Сүлжээ, provider-ийн хариунаас хамаардаг тул яг агшин зуур хүрнэ гэсэн хугацааны баталгаа байхгүй.

## 4. Бодит шалгалт

1. Хийсвэр хэрэглэгчийн мэдээлэлтэй 100,000₮ эсвэл түүнээс дээш тест захиалга илгээнэ. Бодит мөнгө шилжүүлэхгүй.
2. Supabase → **Table Editor** → `orders`, `order_items`: захиалга ба бүх барааны мөрүүд хадгалагдсан эсэхийг шалгана.
3. Cloudflare → **kenko-order-notify** → **Logs**: `WhatsApp order alert accepted` болон message ID байгааг шалгана.
4. +976 91220101 утасны WhatsApp дээр захиалгын дугаар, дүн бүхий мэдэгдэл ирснийг шалгана. API-ийн `202 accepted` хариу дангаараа утсанд хүрсэн нотолгоо биш.
5. Админ төлөв өөрчлөх үед хоёр дахь “шинэ захиалга” мэдэгдэл ирэхгүй байхыг шалгана.

Энэ багцад WhatsApp provider-ийн бодит туршилт хийгдээгүй. Webhook/Meta алдаа гарсан ч хадгалсан захиалга хэвээр үлдэнэ; admin Orders-оос харах боломжтой. Тогтвортой автомат retry, notification outbox болон давхардлыг бүрэн хаах систем энэ эхний холболтод ороогүй. Webhook-ийг дахин илгээвэл мэдэгдэл давхар ирж болно. Алдаа гарвал Worker Logs болон Supabase webhook HTTP үр дүнгээр оношилно; илгээгдсэн гэж UI дээр худал мэдээлэхгүй.
