-- Project owner only: replace UUID below with Authentication -> Users -> User UID.
-- Not runnable until the placeholder is replaced. Never run in browser code.
begin;
do $$
declare v_uid uuid := 'REPLACE_WITH_ADMIN_UUID';
begin
 update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)
   || jsonb_build_object('kenko_role','admin') where id=v_uid;
 if not found then raise exception 'Admin UUID not found'; end if;
end $$;
commit;
