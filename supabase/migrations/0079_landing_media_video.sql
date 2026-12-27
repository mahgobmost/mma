-- Video in the editor, and the size ceiling written down where the bucket enforces it.
--
-- The uploader already refuses a file over its own limit with a line the merchant can read. The
-- bucket's ceiling is the second wall: a phone video that passes our check must not be refused by
-- storage with an error nobody can act on. 50 MB covers a few seconds of 1080p straight off a phone.
begin;

update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
      'video/mp4', 'video/webm', 'video/quicktime'
    ]
where id = 'landing-media';

commit;
