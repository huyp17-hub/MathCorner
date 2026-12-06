-- =====================================================================
-- Bước 3: quản lý lớp — vào lớp bằng mã, tạo lại mã lớp
-- =====================================================================

-- Ghi lại các lần nhập mã sai để chống dò mã (dùng chung cho mã lớp và mã phụ huynh).
create table public.code_attempts (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('join_class', 'link_parent')),
  attempted_at timestamptz not null default now()
);
create index code_attempts_user_kind_idx on public.code_attempts (user_id, kind, attempted_at desc);

alter table public.code_attempts enable row level security;
-- Không có policy: chỉ các hàm security definer được đọc/ghi.
revoke all on public.code_attempts from anon, authenticated;

-- Quá 10 lần nhập sai trong 15 phút thì tạm khoá
create function public.code_attempts_exceeded(p_kind text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) >= 10
  from public.code_attempts
  where user_id = auth.uid()
    and kind = p_kind
    and attempted_at > now() - interval '15 minutes'
$$;
revoke execute on function public.code_attempts_exceeded(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Học sinh vào lớp bằng mã lớp.
-- Trả về jsonb { status, class_id?, class_name? } với status:
--   'ok' | 'already_member' | 'not_found' | 'rate_limited' | 'not_student'
-- Không raise khi sai mã, để lần nhập sai vẫn được ghi lại (không bị rollback).
-- ---------------------------------------------------------------------
create function public.join_class(p_code text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_class record;
  v_code  text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
begin
  if v_uid is null or public.current_user_role() is distinct from 'student' then
    return jsonb_build_object('status', 'not_student');
  end if;

  if public.code_attempts_exceeded('join_class') then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  select id, name into v_class
  from public.classes
  where join_code = v_code and deleted_at is null;

  if not found then
    insert into public.code_attempts (user_id, kind) values (v_uid, 'join_class');
    return jsonb_build_object('status', 'not_found');
  end if;

  if exists (select 1 from public.class_members where class_id = v_class.id and student_id = v_uid) then
    return jsonb_build_object('status', 'already_member', 'class_id', v_class.id, 'class_name', v_class.name);
  end if;

  insert into public.class_members (class_id, student_id) values (v_class.id, v_uid);
  return jsonb_build_object('status', 'ok', 'class_id', v_class.id, 'class_name', v_class.name);
end;
$$;

-- ---------------------------------------------------------------------
-- Mã lớp: luôn do server sinh. Người dùng không tự đặt / tự sửa được.
-- ---------------------------------------------------------------------
create function public.guard_class_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- auth.uid() null = quản trị / SQL editor / seed → không giới hạn
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.join_code := public.new_join_code();
    return new;
  end if;

  if new.teacher_id is distinct from old.teacher_id then
    raise exception 'Không được đổi giáo viên của lớp' using errcode = '42501';
  end if;
  if new.join_code is distinct from old.join_code
     and current_setting('app.regenerating_join_code', true) is distinct from 'on' then
    raise exception 'Dùng chức năng tạo lại mã lớp' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_class_write() from public, anon, authenticated;

create trigger classes_guard_write
  before insert or update on public.classes
  for each row execute function public.guard_class_write();

-- Giáo viên tạo lại mã lớp (mã cũ hết hiệu lực ngay)
create function public.regenerate_join_code(p_class_id uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text;
begin
  if not public.is_class_teacher(p_class_id) then
    raise exception 'Không có quyền' using errcode = '42501';
  end if;
  v_code := public.new_join_code();
  perform set_config('app.regenerating_join_code', 'on', true);
  update public.classes set join_code = v_code where id = p_class_id;
  perform set_config('app.regenerating_join_code', 'off', true);
  return v_code;
end;
$$;

revoke execute on function public.join_class(text) from public, anon;
revoke execute on function public.regenerate_join_code(uuid) from public, anon;
grant execute on function public.join_class(text) to authenticated;
grant execute on function public.regenerate_join_code(uuid) to authenticated;
