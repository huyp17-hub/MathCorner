-- =====================================================================
-- Web Bài tập & Điểm danh — schema, helper functions, RLS
-- =====================================================================
-- Nguyên tắc:
--   * Mọi bảng đều bật RLS. Quyền thật sự nằm ở đây, không ở frontend.
--   * Helper function dùng `security definer` + `search_path = ''` để
--     tránh đệ quy RLS và tấn công qua search_path.
--   * Học sinh KHÔNG đọc được choices.is_correct (dùng view choices_public).
--   * Phụ huynh chỉ SELECT; đọc bài nộp qua view parent_submission_summary.
--   * Không xoá cứng lớp / bài tập (deleted_at) và không xoá bài nộp.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Enum
-- ---------------------------------------------------------------------
create type public.user_role         as enum ('teacher', 'student', 'parent');
create type public.assignment_type   as enum ('quiz', 'essay');
create type public.show_answers_mode as enum ('after_submit', 'after_due', 'never');
create type public.submission_status as enum ('in_progress', 'submitted', 'late', 'graded');
create type public.attendance_status as enum ('present', 'excused', 'absent', 'late');

-- ---------------------------------------------------------------------
-- Sinh mã ngẫu nhiên (bỏ các ký tự dễ nhầm: 0 O 1 I)
-- 32 ký tự → mỗi byte % 32 không bị lệch phân phối.
-- ---------------------------------------------------------------------
create function public.random_code(len int)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(len);
  result text := '';
begin
  for i in 0 .. len - 1 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end;
$$;

create function public.new_join_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  code text;
begin
  loop
    code := public.random_code(6);
    exit when not exists (select 1 from public.classes where join_code = code);
  end loop;
  return code;
end;
$$;

create function public.new_parent_link_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  code text;
begin
  loop
    code := public.random_code(8);
    exit when not exists (select 1 from public.profiles where parent_link_code = code);
  end loop;
  return code;
end;
$$;

-- ---------------------------------------------------------------------
-- Bảng
-- ---------------------------------------------------------------------
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  full_name        text not null check (char_length(btrim(full_name)) between 1 and 100),
  role             public.user_role not null,
  email            text,
  student_code     text check (student_code is null or char_length(student_code) <= 30),
  phone            text check (phone is null or char_length(phone) <= 20),
  parent_link_code text unique,
  created_at       timestamptz not null default now(),
  constraint parent_link_code_only_students check (role = 'student' or parent_link_code is null)
);

create table public.parent_links (
  parent_id  uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (parent_id, student_id)
);
create index parent_links_student_idx on public.parent_links (student_id);

create table public.classes (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null default auth.uid() references public.profiles (id),
  name        text not null check (char_length(btrim(name)) between 1 and 100),
  subject     text check (subject is null or char_length(subject) <= 100),
  school_year text check (school_year is null or char_length(school_year) <= 20),
  join_code   text not null unique default public.new_join_code(),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index classes_teacher_idx on public.classes (teacher_id);

create table public.class_members (
  class_id   uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index class_members_student_idx on public.class_members (student_id);

create table public.assignments (
  id                 uuid primary key default gen_random_uuid(),
  class_id           uuid not null references public.classes (id) on delete restrict,
  title              text not null check (char_length(btrim(title)) between 1 and 200),
  description        text,
  type               public.assignment_type not null,
  open_at            timestamptz not null default now(),
  due_at             timestamptz not null,
  allow_late         boolean not null default false,
  time_limit_minutes int check (time_limit_minutes is null or time_limit_minutes between 1 and 600),
  max_attempts       int not null default 1 check (max_attempts between 1 and 100),
  shuffle            boolean not null default false,
  show_answers       public.show_answers_mode not null default 'after_submit',
  created_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  constraint due_after_open check (due_at > open_at)
);
create index assignments_class_due_idx on public.assignments (class_id, due_at);

create table public.questions (
  id               uuid primary key default gen_random_uuid(),
  assignment_id    uuid not null references public.assignments (id) on delete restrict,
  order_index      int not null default 0,
  content          text not null,
  points           numeric(6, 2) not null default 1 check (points >= 0),
  multiple_correct boolean not null default false
);
create index questions_assignment_idx on public.questions (assignment_id, order_index);

create table public.choices (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  order_index int not null default 0,
  content     text not null,
  is_correct  boolean not null default false
);
create index choices_question_idx on public.choices (question_id, order_index);

create table public.submissions (
  id              uuid primary key default gen_random_uuid(),
  assignment_id   uuid not null references public.assignments (id) on delete restrict,
  student_id      uuid not null references public.profiles (id) on delete restrict,
  attempt_no      int not null default 1 check (attempt_no >= 1),
  started_at      timestamptz not null default now(),
  submitted_at    timestamptz,
  status          public.submission_status not null default 'in_progress',
  score           numeric(7, 2),
  teacher_comment text,
  essay_text      text,
  unique (assignment_id, student_id, attempt_no)
);
create index submissions_student_idx on public.submissions (student_id);

create table public.answers (
  id                  uuid primary key default gen_random_uuid(),
  submission_id       uuid not null references public.submissions (id) on delete restrict,
  -- restrict: không cho xoá câu hỏi khi đã có học sinh trả lời (giữ nguyên bài làm)
  question_id         uuid not null references public.questions (id) on delete restrict,
  selected_choice_ids uuid[] not null default '{}',
  unique (submission_id, question_id)
);

create table public.submission_files (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete restrict,
  storage_path  text not null unique,
  file_name     text not null,
  size          bigint not null check (size between 1 and 10485760),
  created_at    timestamptz not null default now()
);
create index submission_files_submission_idx on public.submission_files (submission_id);

create table public.sessions (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid not null references public.classes (id) on delete restrict,
  date       date not null,
  period     text check (period is null or char_length(period) <= 50),
  note       text,
  created_at timestamptz not null default now()
);
create index sessions_class_date_idx on public.sessions (class_id, date);

create table public.attendance (
  session_id uuid not null references public.sessions (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  status     public.attendance_status not null default 'present',
  note       text,
  primary key (session_id, student_id)
);
create index attendance_student_idx on public.attendance (student_id);

-- ---------------------------------------------------------------------
-- Helper functions dùng trong RLS
-- ---------------------------------------------------------------------
create function public.current_user_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = auth.uid() $$;

create function public.profile_role(p_user_id uuid)
returns public.user_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = p_user_id $$;

create function public.is_class_teacher(p_class_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.classes
    where id = p_class_id and teacher_id = auth.uid()
  )
$$;

-- Học sinh hiện tại là thành viên của lớp (lớp chưa bị xoá)
create function public.is_class_student(p_class_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.class_members cm
    join public.classes c on c.id = cm.class_id
    where cm.class_id = p_class_id
      and cm.student_id = auth.uid()
      and c.deleted_at is null
  )
$$;

create function public.is_parent_of(p_student_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.parent_links
    where parent_id = auth.uid() and student_id = p_student_id
  )
$$;

-- Phụ huynh hiện tại có con học lớp này (lớp chưa bị xoá)
create function public.is_parent_in_class(p_class_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.parent_links pl
    join public.class_members cm on cm.student_id = pl.student_id
    join public.classes c on c.id = cm.class_id
    where pl.parent_id = auth.uid()
      and cm.class_id = p_class_id
      and c.deleted_at is null
  )
$$;

create function public.is_teacher_of_student(p_student_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.class_members cm
    join public.classes c on c.id = cm.class_id
    where cm.student_id = p_student_id
      and c.teacher_id = auth.uid()
  )
$$;

-- Người dùng hiện tại (học sinh/phụ huynh) được xem hồ sơ giáo viên này
create function public.is_my_teacher(p_teacher_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.classes c
    where c.teacher_id = p_teacher_id
      and (public.is_class_student(c.id) or public.is_parent_in_class(c.id))
  )
$$;

-- Giáo viên hiện tại được xem hồ sơ phụ huynh này (phụ huynh của học sinh lớp mình)
create function public.is_parent_of_my_student(p_parent_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.parent_links pl
    where pl.parent_id = p_parent_id
      and public.is_teacher_of_student(pl.student_id)
  )
$$;

create function public.can_teach_assignment(p_assignment_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.assignments a
    join public.classes c on c.id = a.class_id
    where a.id = p_assignment_id and c.teacher_id = auth.uid()
  )
$$;

-- Học sinh hiện tại được xem bài tập: là thành viên lớp, bài chưa xoá, đã đến giờ mở
create function public.can_student_see_assignment(p_assignment_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.assignments a
    where a.id = p_assignment_id
      and a.deleted_at is null
      and a.open_at <= now()
      and public.is_class_student(a.class_id)
  )
$$;

create function public.can_teach_question(p_question_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.questions q
    where q.id = p_question_id and public.can_teach_assignment(q.assignment_id)
  )
$$;

create function public.owns_submission(p_submission_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.submissions
    where id = p_submission_id and student_id = auth.uid()
  )
$$;

create function public.can_teach_submission(p_submission_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.submissions s
    where s.id = p_submission_id and public.can_teach_assignment(s.assignment_id)
  )
$$;

-- Học sinh còn được sửa bài làm: bài của mình, đang làm, còn trong giờ làm và trước hạn
-- (hoặc bài cho nộp muộn). Cho dư 1 phút để bù độ trễ mạng.
create function public.can_edit_submission(p_submission_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.submissions s
    join public.assignments a on a.id = s.assignment_id
    where s.id = p_submission_id
      and s.student_id = auth.uid()
      and s.status = 'in_progress'
      and a.deleted_at is null
      and public.is_class_student(a.class_id)
      and (a.time_limit_minutes is null
           or now() <= s.started_at + make_interval(mins => a.time_limit_minutes) + interval '1 minute')
      and (a.allow_late or now() <= a.due_at + interval '1 minute')
  )
$$;

create function public.can_teach_session(p_session_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.sessions s
    where s.id = p_session_id and public.is_class_teacher(s.class_id)
  )
$$;

create function public.session_has_student(p_session_id uuid, p_student_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.sessions s
    join public.class_members cm on cm.class_id = s.class_id
    where s.id = p_session_id and cm.student_id = p_student_id
  )
$$;

-- ---------------------------------------------------------------------
-- Tạo profile tự động khi đăng ký
-- role lấy từ metadata do client gửi → chỉ chấp nhận 3 giá trị hợp lệ.
-- ---------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta   jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role public.user_role;
  v_name text;
begin
  v_role := case meta ->> 'role'
              when 'teacher' then 'teacher'::public.user_role
              when 'parent'  then 'parent'::public.user_role
              else 'student'::public.user_role
            end;

  v_name := nullif(btrim(meta ->> 'full_name'), '');
  if v_name is null then
    v_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Người dùng');
  end if;

  insert into public.profiles (id, full_name, role, email, phone, student_code, parent_link_code)
  values (
    new.id,
    left(v_name, 100),
    v_role,
    new.email,
    case when v_role = 'parent'  then left(nullif(btrim(meta ->> 'phone'), ''), 20) end,
    case when v_role = 'student' then left(nullif(btrim(meta ->> 'student_code'), ''), 30) end,
    case when v_role = 'student' then public.new_parent_link_code() end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Chỉ giáo viên của học sinh mới được đổi mã học sinh.
-- (auth.uid() null = chạy bằng quyền quản trị/SQL editor → bỏ qua kiểm tra)
create function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and new.student_code is distinct from old.student_code
     and not public.is_teacher_of_student(old.id) then
    raise exception 'Chỉ giáo viên mới được đổi mã học sinh' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------------
-- Bật RLS cho mọi bảng
-- ---------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.parent_links     enable row level security;
alter table public.classes          enable row level security;
alter table public.class_members    enable row level security;
alter table public.assignments      enable row level security;
alter table public.questions        enable row level security;
alter table public.choices          enable row level security;
alter table public.submissions      enable row level security;
alter table public.answers          enable row level security;
alter table public.submission_files enable row level security;
alter table public.sessions         enable row level security;
alter table public.attendance       enable row level security;

-- ---------------------------------------------------------------------
-- Quyền mức bảng/cột (lớp bảo vệ thứ hai, bên cạnh RLS)
-- ---------------------------------------------------------------------
-- Khách chưa đăng nhập không đọc/ghi gì cả.
revoke all on all tables in schema public from anon;

-- profiles: không ai đọc trực tiếp cột parent_link_code (dùng RPC riêng);
-- chỉ được sửa họ tên, số điện thoại, mã học sinh.
revoke all on public.profiles from authenticated;
grant select (id, full_name, role, email, student_code, phone, created_at)
  on public.profiles to authenticated;
grant update (full_name, phone, student_code) on public.profiles to authenticated;

-- submissions: học sinh ghi qua RPC (security definer); giáo viên chỉ sửa điểm/nhận xét/trạng thái.
revoke all on public.submissions from authenticated;
grant select on public.submissions to authenticated;
grant update (score, teacher_comment, status) on public.submissions to authenticated;

-- choices: học sinh đọc qua view choices_public; bảng gốc chỉ giáo viên (qua RLS).
-- parent_links: chỉ thêm qua RPC link_parent.
revoke insert, update on public.parent_links from authenticated;

-- ---------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------

-- profiles
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or public.is_teacher_of_student(id)
    or public.is_parent_of(id)
    or public.is_my_teacher(id)
    or public.is_parent_of_my_student(id)
  );

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or public.is_teacher_of_student(id))
  with check (id = (select auth.uid()) or public.is_teacher_of_student(id));

-- parent_links
create policy parent_links_select on public.parent_links
  for select to authenticated
  using (
    parent_id = (select auth.uid())
    or student_id = (select auth.uid())
    or public.is_teacher_of_student(student_id)
  );

create policy parent_links_delete on public.parent_links
  for delete to authenticated
  using (public.is_teacher_of_student(student_id));

-- classes
create policy classes_select on public.classes
  for select to authenticated
  using (
    teacher_id = (select auth.uid())
    or public.is_class_student(id)
    or public.is_parent_in_class(id)
  );

create policy classes_insert on public.classes
  for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and public.current_user_role() = 'teacher'
  );

create policy classes_update on public.classes
  for update to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

-- class_members
create policy class_members_select on public.class_members
  for select to authenticated
  using (
    public.is_class_teacher(class_id)
    or student_id = (select auth.uid())
    or public.is_parent_of(student_id)
  );

create policy class_members_insert on public.class_members
  for insert to authenticated
  with check (
    public.is_class_teacher(class_id)
    and public.profile_role(student_id) = 'student'
  );

create policy class_members_delete on public.class_members
  for delete to authenticated
  using (public.is_class_teacher(class_id));

-- assignments
create policy assignments_select on public.assignments
  for select to authenticated
  using (
    public.is_class_teacher(class_id)
    or (
      deleted_at is null
      and open_at <= now()
      and (public.is_class_student(class_id) or public.is_parent_in_class(class_id))
    )
  );

create policy assignments_insert on public.assignments
  for insert to authenticated
  with check (public.is_class_teacher(class_id));

create policy assignments_update on public.assignments
  for update to authenticated
  using (public.is_class_teacher(class_id))
  with check (public.is_class_teacher(class_id));

-- questions (phụ huynh không đọc)
create policy questions_select on public.questions
  for select to authenticated
  using (
    public.can_teach_assignment(assignment_id)
    or public.can_student_see_assignment(assignment_id)
  );

create policy questions_insert on public.questions
  for insert to authenticated
  with check (public.can_teach_assignment(assignment_id));

create policy questions_update on public.questions
  for update to authenticated
  using (public.can_teach_assignment(assignment_id))
  with check (public.can_teach_assignment(assignment_id));

create policy questions_delete on public.questions
  for delete to authenticated
  using (public.can_teach_assignment(assignment_id));

-- choices: chỉ giáo viên đọc/ghi bảng gốc
create policy choices_teacher_all on public.choices
  for all to authenticated
  using (public.can_teach_question(question_id))
  with check (public.can_teach_question(question_id));

-- submissions: học sinh đọc bài của mình; giáo viên đọc + chấm.
-- Phụ huynh KHÔNG đọc trực tiếp (dùng view parent_submission_summary).
create policy submissions_select on public.submissions
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or public.can_teach_assignment(assignment_id)
  );

create policy submissions_teacher_update on public.submissions
  for update to authenticated
  using (public.can_teach_assignment(assignment_id))
  with check (public.can_teach_assignment(assignment_id));

-- answers
create policy answers_select on public.answers
  for select to authenticated
  using (
    public.owns_submission(submission_id)
    or public.can_teach_submission(submission_id)
  );

create policy answers_insert on public.answers
  for insert to authenticated
  with check (public.can_edit_submission(submission_id));

create policy answers_update on public.answers
  for update to authenticated
  using (public.can_edit_submission(submission_id))
  with check (public.can_edit_submission(submission_id));

-- submission_files
create policy submission_files_select on public.submission_files
  for select to authenticated
  using (
    public.owns_submission(submission_id)
    or public.can_teach_submission(submission_id)
  );

create policy submission_files_insert on public.submission_files
  for insert to authenticated
  with check (
    public.can_edit_submission(submission_id)
    and storage_path like (
      (select s.assignment_id::text from public.submissions s where s.id = submission_id)
      || '/' || (select auth.uid())::text || '/%'
    )
  );

-- Chỉ được gỡ file khi bài còn đang làm (chưa nộp)
create policy submission_files_delete on public.submission_files
  for delete to authenticated
  using (public.can_edit_submission(submission_id));

-- sessions
create policy sessions_select on public.sessions
  for select to authenticated
  using (
    public.is_class_teacher(class_id)
    or public.is_class_student(class_id)
    or public.is_parent_in_class(class_id)
  );

create policy sessions_insert on public.sessions
  for insert to authenticated
  with check (public.is_class_teacher(class_id));

create policy sessions_update on public.sessions
  for update to authenticated
  using (public.is_class_teacher(class_id))
  with check (public.is_class_teacher(class_id));

create policy sessions_delete on public.sessions
  for delete to authenticated
  using (public.is_class_teacher(class_id));

-- attendance
create policy attendance_select on public.attendance
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or public.is_parent_of(student_id)
    or public.can_teach_session(session_id)
  );

create policy attendance_insert on public.attendance
  for insert to authenticated
  with check (
    public.can_teach_session(session_id)
    and public.session_has_student(session_id, student_id)
  );

create policy attendance_update on public.attendance
  for update to authenticated
  using (public.can_teach_session(session_id))
  with check (
    public.can_teach_session(session_id)
    and public.session_has_student(session_id, student_id)
  );

create policy attendance_delete on public.attendance
  for delete to authenticated
  using (public.can_teach_session(session_id));

-- ---------------------------------------------------------------------
-- Views (chạy bằng quyền owner, tự lọc theo người dùng hiện tại)
-- ---------------------------------------------------------------------

-- Đáp án KHÔNG có cột is_correct — dành cho học sinh làm bài.
create view public.choices_public
with (security_invoker = false)
as
select c.id, c.question_id, c.order_index, c.content
from public.choices c
join public.questions q on q.id = c.question_id
where public.can_teach_assignment(q.assignment_id)
   or public.can_student_see_assignment(q.assignment_id);

-- Tóm tắt bài nộp cho phụ huynh — không có essay_text, answers, files.
create view public.parent_submission_summary
with (security_invoker = false)
as
select s.id, s.assignment_id, s.student_id, s.attempt_no,
       s.submitted_at, s.status, s.score, s.teacher_comment
from public.submissions s
join public.assignments a on a.id = s.assignment_id
where public.is_parent_of(s.student_id)
  and a.deleted_at is null;

revoke all on public.choices_public, public.parent_submission_summary from anon, authenticated;
grant select on public.choices_public, public.parent_submission_summary to authenticated;

-- ---------------------------------------------------------------------
-- RPC: mã phụ huynh (cột parent_link_code không đọc trực tiếp được)
-- ---------------------------------------------------------------------

-- Học sinh xem mã phụ huynh của chính mình
create function public.my_parent_link_code()
returns text
language sql stable security definer set search_path = ''
as $$
  select parent_link_code from public.profiles
  where id = auth.uid() and role = 'student'
$$;

-- Giáo viên xem mã phụ huynh của học sinh trong một lớp của mình
create function public.class_parent_link_codes(p_class_id uuid)
returns table (student_id uuid, full_name text, student_code text, parent_link_code text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name, p.student_code, p.parent_link_code
  from public.class_members cm
  join public.profiles p on p.id = cm.student_id
  where cm.class_id = p_class_id
    and public.is_class_teacher(p_class_id)
  order by p.full_name
$$;

-- Giáo viên tạo lại mã phụ huynh cho học sinh (mã cũ hết hiệu lực)
create function public.regenerate_parent_link_code(p_student_id uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  code text;
begin
  if not public.is_teacher_of_student(p_student_id) then
    raise exception 'Không có quyền' using errcode = '42501';
  end if;
  code := public.new_parent_link_code();
  update public.profiles set parent_link_code = code
  where id = p_student_id and role = 'student';
  return code;
end;
$$;

revoke execute on function public.my_parent_link_code() from public, anon;
revoke execute on function public.class_parent_link_codes(uuid) from public, anon;
revoke execute on function public.regenerate_parent_link_code(uuid) from public, anon;
grant execute on function public.my_parent_link_code() to authenticated;
grant execute on function public.class_parent_link_codes(uuid) to authenticated;
grant execute on function public.regenerate_parent_link_code(uuid) to authenticated;

-- Các hàm nội bộ không cho gọi trực tiếp qua API.
-- (new_join_code giữ quyền cho authenticated vì là DEFAULT của classes.join_code)
revoke execute on function public.random_code(int) from public, anon, authenticated;
revoke execute on function public.new_join_code() from public, anon;
revoke execute on function public.new_parent_link_code() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.guard_profile_update() from public, anon, authenticated;
