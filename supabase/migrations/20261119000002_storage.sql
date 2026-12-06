-- =====================================================================
-- Storage: bucket `submissions` (private)
-- Đường dẫn file: {assignment_id}/{student_id}/{tên file}
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'submissions',
  'submissions',
  false,
  10485760, -- 10 MB
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

-- Ép kiểu text → uuid an toàn (đường dẫn do client gửi lên)
create function public.try_uuid(p_text text)
returns uuid
language sql immutable set search_path = ''
as $$
  select case
    when p_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then p_text::uuid
  end
$$;

-- Học sinh hiện tại đang có bài làm còn sửa được cho bài tập này
create function public.can_upload_for_assignment(p_assignment text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.submissions s
    where s.assignment_id = public.try_uuid(p_assignment)
      and s.student_id = auth.uid()
      and public.can_edit_submission(s.id)
  )
$$;

create function public.can_teach_assignment_path(p_assignment text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.can_teach_assignment(public.try_uuid(p_assignment))
$$;

-- Học sinh tải file lên thư mục của chính mình khi bài còn đang làm
create policy submissions_bucket_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and public.can_upload_for_assignment((storage.foldername(name))[1])
  );

-- Học sinh đọc file của mình; giáo viên đọc file bài tập lớp mình.
-- Phụ huynh không có policy → không đọc được.
create policy submissions_bucket_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'submissions'
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or public.can_teach_assignment_path((storage.foldername(name))[1])
    )
  );

-- Học sinh gỡ file của mình khi bài chưa nộp
create policy submissions_bucket_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and public.can_upload_for_assignment((storage.foldername(name))[1])
  );
