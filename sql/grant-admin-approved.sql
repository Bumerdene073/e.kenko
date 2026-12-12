-- Approved by the user on 2026-10-13. Already applied to Kenko Store.
-- Re-run only on the intended project; stop if UID/email do not match.
begin;
do $$ begin
  update auth.users
  set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)||jsonb_build_object('kenko_role','admin')
  where id='27b79107-b75c-4b6b-aeb7-34ba07f2bec3'::uuid and lower(email)='bumerdene@kenko.mn';
  if not found then raise exception 'Approved admin UID/email does not match this project'; end if;
end $$;
commit;
