-- Existing schema only: checked against the supplied ZIP and live SELECT audit on 2026-10-13.
-- Migration execution and live RPC/RLS tests are still pending.
-- Run schema-audit.sql first. Review results before applying this migration.
-- No existing rows, columns, or policies are deleted. All DDL is transactional.
begin;

-- Stop rather than invent/rename missing columns. Products badge is the one
-- documented optional column added after the contract check.
do $$
declare r record;
begin
  for r in select * from (values
    ('products','id','int8'),('products','slug','text'),('products','name','text'),
    ('products','brand','text'),('products','category','text'),('products','price','numeric'),
    ('products','sale_price','numeric'),('products','badge','text'),('products','image_url','text'),
    ('products','description','text'),('products','usage','text'),('products','stock','int4'),
    ('products','is_active','bool'),('products','created_at','timestamptz'),
    ('categories','id','int8'),('categories','name','text'),('categories','slug','text'),
    ('categories','sort_order','int4'),('categories','is_active','bool'),
    ('menu_items','id','int8'),('menu_items','label','text'),('menu_items','link','text'),
    ('menu_items','sort_order','int4'),('menu_items','is_active','bool'),
    ('store_settings','id','int4'),
    ('orders','id','int8'),('orders','customer_name','text'),('orders','phone','text'),
    ('orders','address','text'),('orders','note','text'),('orders','payment_method','text'),
    ('orders','payment_status','text'),('orders','order_status','text'),
    ('orders','total_amount','numeric'),('orders','created_at','timestamptz'),
    ('order_items','id','int8'),('order_items','order_id','int8'),('order_items','product_id','int8'),
    ('order_items','product_name','text'),('order_items','unit_price','numeric'),
    ('order_items','quantity','int4'),('order_items','line_total','numeric')
  ) as expected(t,c,typ) loop
    if not exists (select 1 from information_schema.columns
      where table_schema='public' and table_name=r.t and column_name=r.c and udt_name=r.typ) then
      raise exception 'Schema mismatch: public.%.% must be %. Run schema-audit.sql and review first.',r.t,r.c,r.typ;
    end if;
  end loop;
  if exists(select 1 from information_schema.columns where table_schema='public'
    and table_name='menu_items' and column_name='name' and is_nullable='NO'
    and column_default is null and is_identity='NO') then
    raise exception 'menu_items.name is required, but this admin writes label. Review the actual schema before migrating.';
  end if;
  if exists(select 1 from information_schema.columns where table_schema='public'
    and table_name in ('orders','order_items') and is_nullable='NO'
    and column_default is null and is_identity='NO'
    and column_name not in ('customer_name','phone','payment_method','payment_status','order_status',
      'total_amount','order_id','product_id','product_name','unit_price','quantity','line_total')) then
    raise exception 'Unexpected required order column: review schema-audit.sql before migrating.';
  end if;
  for r in select unnest(array['logo_url','hero_title','hero_subtitle','hero_image_url',
    'hero_button_text','hero_button_link','promo_banner_title','promo_banner_subtitle',
    'promo_banner_image_url','promo_banner_button_text','promo_banner_button_link',
    'announcement_text','footer_text','bank_name','account_name','account_number','iban',
    'payment_note','qpay_qr_url']) as c loop
    if not exists (select 1 from information_schema.columns where table_schema='public'
      and table_name='store_settings' and column_name=r.c and udt_name='text') then
      raise exception 'Schema mismatch: store_settings.% missing or wrong type.',r.c;
    end if;
  end loop;
  -- Order deletion must really cascade; do not guess or replace the FK.
  if not exists(select 1 from pg_constraint c where c.conrelid='public.order_items'::regclass
    and c.confrelid='public.orders'::regclass and c.contype='f' and c.confdeltype='c'
    and c.conkey=array[(select attnum from pg_attribute where attrelid='public.order_items'::regclass and attname='order_id')]::smallint[]
    and c.confkey=array[(select attnum from pg_attribute where attrelid='public.orders'::regclass and attname='id')]::smallint[]) then
    raise exception 'order_items.order_id -> orders.id ON DELETE CASCADE is required; inspect actual FK.';
  end if;
end $$;

alter table public.products add column if not exists prescription_type text;
do $$ begin
  if not exists(select 1 from information_schema.columns where table_schema='public'
    and table_name='products' and column_name='prescription_type' and udt_name='text') then
    raise exception 'prescription_type must be text';
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.products'::regclass
    and conname='kenko_prescription_type_check') then
    alter table public.products add constraint kenko_prescription_type_check
      check(prescription_type is null or prescription_type in ('OTC','RX'));
  end if;
end $$;

-- Admin role lives in server-managed app_metadata, never user_metadata.
-- It must be granted by the project owner using grant-admin.sql.
create or replace function public.kenko_is_admin() returns boolean
language sql stable set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from auth.users u where u.id=auth.uid()
    and u.raw_app_meta_data->>'kenko_role'='admin'
  );
$$;
-- SECURITY DEFINER needed only to read auth.users. Fixed search path above.
alter function public.kenko_is_admin() security definer;
revoke all on function public.kenko_is_admin() from public;
grant execute on function public.kenko_is_admin() to anon, authenticated;

-- Restrictive guards intersect ALL pre-existing permissive policies.
-- Public catalog remains readable; hidden records and writes require admin.
do $$
declare t text; read_rule text;
begin
  foreach t in array array['products','categories','menu_items','store_settings','orders','order_items'] loop
    execute format('alter table public.%I enable row level security',t);
    read_rule := case when t in ('products','categories','menu_items') then '(is_active=true or public.kenko_is_admin())'
      when t='store_settings' then '(id=1)' else 'public.kenko_is_admin()' end;
    execute format('drop policy if exists kenko_read_guard on public.%I',t);
    execute format('create policy kenko_read_guard on public.%I as restrictive for select to anon,authenticated using (%s)',t,read_rule);
    execute format('drop policy if exists kenko_read_allow on public.%I',t);
    execute format('create policy kenko_read_allow on public.%I for select to anon,authenticated using (%s)',t,read_rule);
    execute format('drop policy if exists kenko_admin_allow on public.%I',t);
    execute format('create policy kenko_admin_allow on public.%I for all to authenticated using(public.kenko_is_admin()) with check(public.kenko_is_admin())',t);
    execute format('drop policy if exists kenko_insert_guard on public.%I',t);
    execute format('create policy kenko_insert_guard on public.%I as restrictive for insert to anon,authenticated with check(public.kenko_is_admin())',t);
    execute format('drop policy if exists kenko_update_guard on public.%I',t);
    execute format('create policy kenko_update_guard on public.%I as restrictive for update to anon,authenticated using(public.kenko_is_admin()) with check(public.kenko_is_admin())',t);
    execute format('drop policy if exists kenko_delete_guard on public.%I',t);
    execute format('create policy kenko_delete_guard on public.%I as restrictive for delete to anon,authenticated using(public.kenko_is_admin())',t);
    -- TRUNCATE bypasses RLS; remove default broad grants before granting CRUD.
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to anon,authenticated',t);
    execute format('grant insert,update,delete on public.%I to authenticated',t);
  end loop;
end $$;
do $$
declare t text; seq text;
begin
  foreach t in array array['products','categories','menu_items','orders','order_items'] loop
    seq:=pg_get_serial_sequence('public.'||t,'id');
    if seq is not null then
      execute format('revoke all on sequence %s from public,anon,authenticated',seq);
      execute format('grant usage,select on sequence %s to authenticated',seq);
    end if;
  end loop;
end $$;
-- Scoped storage guard preserves other buckets' policy behavior.
drop policy if exists kenko_image_insert_guard on storage.objects;
create policy kenko_image_insert_guard on storage.objects as restrictive for insert
to anon,authenticated with check(bucket_id<>'product-images' or public.kenko_is_admin());
drop policy if exists kenko_image_update_guard on storage.objects;
create policy kenko_image_update_guard on storage.objects as restrictive for update
to anon,authenticated using(bucket_id<>'product-images' or public.kenko_is_admin())
with check(bucket_id<>'product-images' or public.kenko_is_admin());
drop policy if exists kenko_image_delete_guard on storage.objects;
create policy kenko_image_delete_guard on storage.objects as restrictive for delete
to anon,authenticated using(bucket_id<>'product-images' or public.kenko_is_admin());
drop policy if exists kenko_image_admin_allow on storage.objects;
create policy kenko_image_admin_allow on storage.objects for all to authenticated
using(bucket_id='product-images' and public.kenko_is_admin())
with check(bucket_id='product-images' and public.kenko_is_admin());

-- One RPC statement = one transaction. No public SELECT on orders is required.
-- Browser supplies only product IDs/quantities, never authoritative prices/status.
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
 if p_payment_method is null or p_payment_method not in ('bank','qpay') then
   raise exception 'Төлбөрийн арга буруу байна.';
 end if;
 if not exists(select 1 from public.store_settings where id=1 and
   case when p_payment_method='qpay' then nullif(btrim(qpay_qr_url),'') is not null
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
