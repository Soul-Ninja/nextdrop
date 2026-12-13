-- Run against a disposable database restored from the public and SEO fixtures.
begin;
set local role nextdrop_reader;
do $$
begin
  if (select count(*) from nextdrop.public_release_details) <> 6 or
     (select count(*) from nextdrop.public_movie_seo) <> 4 then
    raise exception 'restored reader projections do not match fixtures';
  end if;
  if has_table_privilege(current_user,'nextdrop.evidence','SELECT') then
    raise exception 'reader can see raw evidence';
  end if;
end $$;
set local role nextdrop_worker;
do $$
begin
  if not has_column_privilege(current_user,'nextdrop.claims','title_id','UPDATE') or
     has_column_privilege(current_user,'nextdrop.claims','review_state','UPDATE') or
     has_table_privilege(current_user,'nextdrop.release_events','INSERT') then
    raise exception 'invalid restored worker privileges';
  end if;
end $$;
set local role nextdrop_reviewer;
do $$
begin
  if not has_table_privilege(current_user,'nextdrop.release_events','INSERT') or
     not has_column_privilege(current_user,'nextdrop.claims','review_state','UPDATE') then
    raise exception 'restored reviewer cannot publish';
  end if;
end $$;
rollback;
