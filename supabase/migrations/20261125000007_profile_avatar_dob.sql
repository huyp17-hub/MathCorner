-- Thêm avatar và ngày sinh vào profiles
alter table public.profiles add column avatar_url text;
alter table public.profiles add column date_of_birth date;

-- Cho phép đọc và sửa các cột mới
grant select (avatar_url, date_of_birth) on public.profiles to authenticated;
grant update (avatar_url, date_of_birth) on public.profiles to authenticated;

-- Bucket public cho ảnh đại diện (2 MB, chỉ ảnh)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars', 'avatars', true, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']
) on conflict (id) do nothing;

-- Người dùng chỉ tải lên / cập nhật / xoá avatar của chính mình
create policy avatars_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy avatars_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy avatars_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Bucket public → ai cũng đọc được ảnh (hiển thị avatar)
create policy avatars_select on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars');
