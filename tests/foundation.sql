-- Run only on an isolated migrated test database as migration owner.
begin;
set local search_path = nextdrop, pg_catalog;
insert into titles (media_type,title) values ('movie','Fixture');
insert into release_events (title_id,region,release_type,status,precision)
  select id,'IN','theatrical','unknown','unknown' from titles;
do $$
begin
  begin
    insert into release_events (title_id,region,release_type,status,precision)
      select id,'IN','theatrical','unknown','unknown' from titles;
    raise exception 'duplicate event accepted';
  exception when unique_violation then null;
  end;
  begin
    insert into release_events (title_id,region,release_type,status,precision,exact_at)
      select id,'US','theatrical','reported','day',now() from titles;
    raise exception 'invalid timing accepted';
  exception when check_violation then null;
  end;
end $$;
set local role nextdrop_reader;
do $$
begin
  if exists (select from nextdrop.published_releases) then raise exception 'draft exposed'; end if;
  begin
    perform 1 from nextdrop.evidence;
    raise exception 'evidence exposed';
  exception when insufficient_privilege then null;
  end;
end $$;
set local role nextdrop_reviewer;
update nextdrop.release_events set published = true;
set local role nextdrop_reader;
do $$
begin
  if (select count(*) from nextdrop.published_releases) <> 1 then raise exception 'publication failed'; end if;
end $$;
rollback;
