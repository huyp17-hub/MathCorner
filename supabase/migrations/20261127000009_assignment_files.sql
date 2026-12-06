-- Table for teacher-uploaded files attached to assignments
create table public.assignment_files (
  id           uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  storage_path text not null,
  file_name    text not null,
  size         bigint not null default 0,
  created_at   timestamptz not null default now()
);

alter table public.assignment_files enable row level security;

-- RLS: class participants (teacher + students) can view
create policy "assignment_files: xem" on public.assignment_files
  for select to authenticated
  using (
    exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and private.is_class_participant(a.class_id)
    )
  );

-- RLS: only the class teacher can insert
create policy "assignment_files: thêm" on public.assignment_files
  for insert to authenticated
  with check (
    exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and private.is_class_teacher(a.class_id)
    )
  );

-- RLS: only the class teacher can delete
create policy "assignment_files: xoá" on public.assignment_files
  for delete to authenticated
  using (
    exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and private.is_class_teacher(a.class_id)
    )
  );

-- Storage bucket (private — use signed URLs to view)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'assignment-files',
  'assignment-files',
  false,
  10485760,  -- 10 MB
  array['application/pdf','image/jpeg','image/png','image/webp','image/gif',
        'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/plain']
);

-- Helper: get class_id from assignment_id in storage path
create or replace function private.assignment_class(p_assignment_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select class_id from public.assignments where id = p_assignment_id
$$;

-- Storage policy: teacher uploads (path pattern: {class_id}/{assignment_id}/{filename})
create policy "assignment-files: giáo viên tải lên" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'assignment-files'
    and private.is_class_teacher(private.path_uuid(name, 1))
    and private.assignment_class(private.path_uuid(name, 2)) = private.path_uuid(name, 1)
  );

-- Storage policy: teacher deletes
create policy "assignment-files: giáo viên xoá" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'assignment-files'
    and private.is_class_teacher(private.path_uuid(name, 1))
  );

-- Storage policy: class participants can view/download
create policy "assignment-files: xem" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'assignment-files'
    and private.is_class_participant(private.path_uuid(name, 1))
  );
