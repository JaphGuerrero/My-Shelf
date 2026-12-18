-- Run once in a dedicated Supabase project.
begin;

create table public.bookshelf (
  id bigint generated always as identity primary key,
  open_library_id text not null unique check (open_library_id ~ '^/works/OL[1-9][0-9]{0,14}W$'),
  title text not null check (char_length(trim(title)) between 1 and 500),
  author text check (char_length(author) between 1 and 300),
  cover_url text check (cover_url ~ '^https://covers[.]openlibrary[.]org/b/id/[1-9][0-9]{0,14}-M[.]jpg[?]default=false$'),
  publication_year integer check (publication_year between -9999 and 9999 and publication_year <> 0),
  status text not null check (status in ('want_to_read', 'currently_reading', 'finished')),
  created_at timestamptz not null default now()
);

alter table public.bookshelf enable row level security;
revoke all on table public.bookshelf from public, anon, authenticated, service_role;
grant select, insert on table public.bookshelf to service_role;

commit;
