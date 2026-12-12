-- KENKŌ · Wire (wire.mn) автомат QPay төлбөр. 2026-12-12.
-- Supabase → Kenko Store → SQL Editor → шинэ query → бүгдийг хуулж Run. Дахин ажиллуулахад аюулгүй.
-- 1) orders хүснэгтэд Wire-ийн PaymentIntent дугаар хадгалах багана нэмнэ.
-- 2) kenko_create_order RPC-д 'wire' төлбөрийн аргыг зөвшөөрнө (бусад шалгалт өөрчлөгдөхгүй).
begin;

alter table public.orders add column if not exists wire_payment_intent text;
create unique index if not exists orders_wire_payment_intent_key
  on public.orders(wire_payment_intent) where wire_payment_intent is not null;

create or replace function public.kenko_create_order(
 p_customer_name text,p_phone text,p_address text,p_note text,p_payment_method text,p_items jsonb
) returns bigint language plpgsql security definer set search_path='' as $$
declare v_id bigint; v_product public.products%rowtype; v_item jsonb;
  v_qty integer; v_pid bigint; v_price numeric; v_total numeric:=0; v_lines jsonb:='[]'::jsonb;
begin
 if p_customer_name is null or length(btrim(p_customer_name)) not between 1 and 200
   or p_phone is null or length(btrim(p_phone)) not between 1 and 50
   or length(coalesce(p_address,''))>2000 or length(coalesce(p_note,''))>2000 then
   raise exception 'Нэр, утас, хаяг, тайлбараа шалгана уу.';
 end if;
 if p_payment_method is null or p_payment_method not in ('bank','qpay','wire') then
   raise exception 'Төлбөрийн арга буруу байна.';
 end if;
 if not exists(select 1 from public.store_settings where id=1 and
   case when p_payment_method='wire' then true
   when p_payment_method='qpay' then nullif(btrim(qpay_qr_url),'') is not null
   else nullif(btrim(bank_name),'') is not null and nullif(btrim(account_number),'') is not null
     and nullif(btrim(account_name),'') is not null end) then
   raise exception 'Төлбөрийн тохиргоо дутуу байна.';
 end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Сагс буруу байна.'; end if;
 if jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Сагс хоосон эсвэл хэт олон байна.'; end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
   if jsonb_typeof(v_item)<>'object' or coalesce(v_item->>'product_id','')!~'^[0-9]+$'
     or coalesce(v_item->>'quantity','')!~'^[0-9]+$' then raise exception 'Сагсны мөр буруу байна.'; end if;
   v_pid:=(v_item->>'product_id')::bigint; v_qty:=(v_item->>'quantity')::integer;
   if v_qty not between 1 and 999 then raise exception 'Тоо хэмжээ 1–999 байна.'; end if;
   if exists(select 1 from jsonb_array_elements(v_lines) l where (l->>'product_id')::bigint=v_pid) then
     raise exception 'Давхардсан бүтээгдэхүүн байна.';
   end if;
   select * into v_product from public.products where id=v_pid and is_active=true for share;
   if not found then raise exception 'Бүтээгдэхүүн худалдаалагдахгүй байна: %',v_pid; end if;
   v_price:=coalesce(v_product.sale_price,v_product.price);
   if v_price is null or v_price<0 or v_price::text in ('NaN','Infinity','-Infinity') then
     raise exception 'Бүтээгдэхүүний үнэ буруу байна.';
   end if;
   v_total:=v_total+v_price*v_qty;
   v_lines:=v_lines||jsonb_build_array(jsonb_build_object('product_id',v_pid,'product_name',v_product.name,
     'unit_price',v_price,'quantity',v_qty,'line_total',v_price*v_qty));
 end loop;
 if v_total<100000 then
   raise exception 'Захиалгын доод дүн 100,000₮. Сагсандаа бүтээгдэхүүн нэмж сонгоно уу.';
 end if;
 insert into public.orders(customer_name,phone,address,note,payment_method,payment_status,order_status,total_amount)
 values(btrim(p_customer_name),btrim(p_phone),p_address,p_note,p_payment_method,'pending','new',v_total) returning id into v_id;
 insert into public.order_items(order_id,product_id,product_name,unit_price,quantity,line_total)
 select v_id,(l->>'product_id')::bigint,l->>'product_name',(l->>'unit_price')::numeric,
   (l->>'quantity')::integer,(l->>'line_total')::numeric from jsonb_array_elements(v_lines) l;
 return v_id;
end $$;
revoke all on function public.kenko_create_order(text,text,text,text,text,jsonb) from public;
grant execute on function public.kenko_create_order(text,text,text,text,text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
