-- Read-only. Run in Supabase SQL Editor and share results; no keys/passwords.
select table_name, column_name, data_type, udt_name, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name in
('products','categories','menu_items','store_settings','orders','order_items')
order by table_name, ordinal_position;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies where (schemaname='public' and tablename in
('products','categories','menu_items','store_settings','orders','order_items'))
or (schemaname='storage' and tablename='objects')
order by schemaname, tablename, policyname;

select c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in
('products','categories','menu_items','store_settings','orders','order_items');

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint where conrelid in
('public.products'::regclass,'public.categories'::regclass,'public.menu_items'::regclass,
'public.orders'::regclass,'public.order_items'::regclass);

select table_name, grantee, privilege_type from information_schema.role_table_grants
where table_schema='public' and grantee in ('anon','authenticated')
and table_name in ('products','categories','menu_items','store_settings','orders','order_items');
