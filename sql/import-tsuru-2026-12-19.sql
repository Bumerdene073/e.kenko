-- KENKŌ: tsuru.mn (Ayaluun) бүтээгдэхүүнүүдийг e.kenko.mn-д оруулах. 2026-12-19.
-- tsuru_import түр хүснэгтэд браузераас ачаалсан 80 мөрийг products руу хуулна, давхардлыг алгасна.
begin;
-- 1) Түр хүснэгтэд нэрээ нууцаар бичих эрхийг шууд хаана
drop policy if exists tsuru_import_anon_insert on public.tsuru_import;
revoke insert on public.tsuru_import from anon;

-- 2) Шинэ ангиллууд
insert into public.categories(name,slug,sort_order,is_active)
select v.name,v.slug,0,true from (values
 ('Эрдэст ус, желли','эрдэст-ус-желли'),('Алчуур','алчуур'),('Үс арчилгаа','үс-арчилгаа')
) v(name,slug) where not exists(select 1 from public.categories c where c.name=v.name);
update public.categories set is_active=true where name in ('Гоо сайхан','Ээж ба хүүхэд','Амны хөндийн арчилгаа');

-- 3) Бүтээгдэхүүн
insert into public.products(slug,name,brand,category,price,sale_price,prescription_type,image_url,description,usage,ingredients,stock,is_active)
select
  'ts-'||t.id,
  btrim(d->>'name'),
  case when d->>'group' ilike 'TSURU%' or d->>'name' ilike 'TSURU%' then 'TSURU'
       when d->>'name' ilike 'KOKUBO%' then 'KOKUBO'
       when d->>'name' ilike 'Dent Clear%' then 'Dent Clear'
       when d->>'name' ilike 'Oral Care%' then 'Oral Care'
       else split_part(d->>'name',' ',1) end,
  case d->>'group'
       when 'TSURU WATER, JELLY' then 'Эрдэст ус, желли'
       when 'TSURU SUPPLEMENTS, VITAMINS' then case when t.id='rice-ceramide' then 'Гоо сайхан, эрүүл мэндийн нэмэлт' else 'Витамин, эрдэс / Хүнсний нэмэлт' end
       when 'Арьс арчилгааны бүтээгдэхүүнүүд' then 'Гоо сайхан'
       when 'Хүүхдийн бүтээгдэхүүнүүд' then 'Ээж ба хүүхэд'
       when 'Алчуур' then 'Алчуур'
       when 'Амны хөндийн бүтээгдэхүүнүүд' then 'Амны хөндийн арчилгаа'
       when 'Үс арчилгаа' then 'Үс арчилгаа'
       else null end,
  (d->>'price')::numeric,
  nullif(d->>'sale','')::numeric,
  null,
  nullif(d->>'img',''),
  nullif(concat_ws(E'\n',
    nullif(btrim(d->>'lead'),''),
    case when nullif(btrim(d->>'size'),'') is not null then 'Хэмжээ: '||btrim(d->>'size') end,
    case when nullif(btrim(d->>'shelf'),'') is not null then 'Хадгалах хугацаа: '||btrim(d->>'shelf') end,
    case when nullif(btrim(d->>'storage'),'') is not null then 'Хадгалалт: '||btrim(d->>'storage') end),''),
  nullif(concat_ws(E'\n',
    nullif(btrim(d->>'usage'),''),
    case when nullif(btrim(d->>'warnings'),'') is not null then 'Анхааруулга: '||btrim(d->>'warnings') end),''),
  nullif(btrim(d->>'ingredients'),''),
  10, true
from public.tsuru_import t, lateral (select t.data as d) x
where (d->>'price') ~ '^[0-9]+(\.[0-9]+)?$'
  and not exists(select 1 from public.products p where p.slug='ts-'||t.id or lower(btrim(p.name))=lower(btrim(d->>'name')));

select (select count(*) from public.tsuru_import) as staged,
       (select count(*) from public.products where slug like 'ts-%') as tsuru_in_kenko,
       (select count(*) from public.products where is_active) as active_total;

-- 4) Түр хүснэгтийг устгана
drop table public.tsuru_import;
notify pgrst,'reload schema';
commit;
