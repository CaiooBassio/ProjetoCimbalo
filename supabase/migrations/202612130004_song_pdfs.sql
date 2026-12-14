begin;

alter table public.songs
  add column lyrics_pdf_path text,
  add column chords_pdf_path text,
  add constraint songs_lyrics_pdf_path_check check (
    lyrics_pdf_path is null or (
      split_part(lyrics_pdf_path, '/', 1) = group_id::text
      and split_part(lyrics_pdf_path, '/', 2) = id::text
      and lyrics_pdf_path ~ '^[^/]+/[^/]+/lyrics-[0-9a-f-]{36}[.]pdf$'
    )
  ),
  add constraint songs_chords_pdf_path_check check (
    chords_pdf_path is null or (
      split_part(chords_pdf_path, '/', 1) = group_id::text
      and split_part(chords_pdf_path, '/', 2) = id::text
      and chords_pdf_path ~ '^[^/]+/[^/]+/chords-[0-9a-f-]{36}[.]pdf$'
    )
  );

create index songs_lyrics_pdf_path_idx on public.songs (lyrics_pdf_path) where lyrics_pdf_path is not null;
create index songs_chords_pdf_path_idx on public.songs (chords_pdf_path) where chords_pdf_path is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('song-pdfs', 'song-pdfs', false, 50000000, array['application/pdf']);

create function cimbalo_private.has_song_pdf_access(object_name text, leader_only boolean default false)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case
    when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}/(lyrics|chords)-[0-9a-f-]{36}[.]pdf$'
    then cimbalo_private.has_membership(split_part(object_name, '/', 1)::uuid, leader_only)
    else false
  end;
$$;

revoke all on function cimbalo_private.has_song_pdf_access(text, boolean) from public, anon;
grant execute on function cimbalo_private.has_song_pdf_access(text, boolean) to authenticated;

create policy song_pdfs_read on storage.objects for select to authenticated
  using (
    bucket_id = 'song-pdfs' and cimbalo_private.has_song_pdf_access(name)
    and (
      cimbalo_private.has_song_pdf_access(name, true)
      or exists (
        select 1 from public.songs
        where lyrics_pdf_path = objects.name or chords_pdf_path = objects.name
      )
    )
  );

create policy song_pdfs_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'song-pdfs' and cimbalo_private.has_song_pdf_access(name, true));

create policy song_pdfs_delete_unused on storage.objects for delete to authenticated
  using (
    bucket_id = 'song-pdfs' and cimbalo_private.has_song_pdf_access(name, true)
    and not exists (
      select 1 from public.songs
      where lyrics_pdf_path = objects.name or chords_pdf_path = objects.name
    )
  );

commit;
