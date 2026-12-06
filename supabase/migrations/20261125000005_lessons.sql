-- =====================================================================
-- Bài giảng (Lessons) — tổ chức theo chương
-- Giáo viên tạo bài giảng trong lớp, nhóm theo chương, đính kèm file.
-- Học sinh + phụ huynh chỉ đọc bài đã đăng (published).
-- =====================================================================

create table public.lessons (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  chapter     text not null default '',
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  content     text,
  order_index int not null default 0,
  published   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index lessons_class_idx on public.lessons (class_id, chapter, order_index);

create table public.lesson_files (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null references public.lessons (id) on delete cascade,
  storage_path text not null unique,
  file_name    text not null,
  size         bigint not null check (size between 1 and 52428800),
  created_at   timestamptz not null default now()
);
create index lesson_files_lesson_idx on public.lesson_files (lesson_id);

-- RLS
alter table public.lessons      enable row level security;
alter table public.lesson_files enable row level security;

-- Giáo viên CRUD
create policy lessons_teacher_all on public.lessons
  for all to authenticated
  using (public.is_class_teacher(class_id))
  with check (public.is_class_teacher(class_id));

-- Học sinh đọc bài đã đăng
create policy lessons_student_select on public.lessons
  for select to authenticated
  using (published and public.is_class_student(class_id));

-- Phụ huynh đọc bài đã đăng
create policy lessons_parent_select on public.lessons
  for select to authenticated
  using (published and public.is_parent_in_class(class_id));

-- Helper: đọc được bài giảng
create function public.can_read_lesson(p_lesson_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.lessons l
    where l.id = p_lesson_id
      and (
        public.is_class_teacher(l.class_id)
        or (l.published and public.is_class_student(l.class_id))
        or (l.published and public.is_parent_in_class(l.class_id))
      )
  )
$$;

create function public.can_teach_lesson(p_lesson_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.lessons l
    where l.id = p_lesson_id and public.is_class_teacher(l.class_id)
  )
$$;

-- Lesson files: đọc theo quyền bài giảng
create policy lesson_files_select on public.lesson_files
  for select to authenticated
  using (public.can_read_lesson(lesson_id));

create policy lesson_files_teacher_all on public.lesson_files
  for all to authenticated
  using (public.can_teach_lesson(lesson_id))
  with check (public.can_teach_lesson(lesson_id));

-- =====================================================================
-- Storage bucket cho file bài giảng
-- Đường dẫn: lessons/{class_id}/{lesson_id}/{filename}
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lessons',
  'lessons',
  false,
  52428800, -- 50 MB
  array[
    'application/pdf',
    'image/jpeg', 'image/png', 'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'video/mp4', 'audio/mpeg'
  ]
)
on conflict (id) do nothing;

-- Storage policies
create function public.can_teach_lesson_path(p_class_id text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_class_teacher(public.try_uuid(p_class_id))
$$;

create function public.can_read_lesson_path(p_class_id text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_class_teacher(public.try_uuid(p_class_id))
    or public.is_class_student(public.try_uuid(p_class_id))
    or public.is_parent_in_class(public.try_uuid(p_class_id))
$$;

create policy lessons_bucket_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'lessons'
    and public.can_teach_lesson_path((storage.foldername(name))[1])
  );

create policy lessons_bucket_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'lessons'
    and public.can_read_lesson_path((storage.foldername(name))[1])
  );

create policy lessons_bucket_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'lessons'
    and public.can_teach_lesson_path((storage.foldername(name))[1])
  );

-- Revoke internal helpers
revoke execute on function public.can_read_lesson(uuid) from public, anon;
revoke execute on function public.can_teach_lesson(uuid) from public, anon;
revoke execute on function public.can_teach_lesson_path(text) from public, anon;
revoke execute on function public.can_read_lesson_path(text) from public, anon;
