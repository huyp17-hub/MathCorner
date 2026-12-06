-- =====================================================================
-- Dữ liệu mẫu — CHỈ dùng cho môi trường phát triển / thử nghiệm.
-- Tất cả tài khoản có mật khẩu: matkhau123
--   Giáo viên : gv@example.com
--   Học sinh  : hs1@example.com … hs5@example.com
--   Phụ huynh : ph1@example.com (con: hs1, hs2), ph2@example.com (con: hs3)
-- KHÔNG chạy file này trên project production.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tài khoản (auth.users + auth.identities). Trigger on_auth_user_created
-- sẽ tự tạo bản ghi profiles (kèm parent_link_code cho học sinh).
-- ---------------------------------------------------------------------
do $$
declare
  u record;
begin
  for u in
    select * from (values
      ('11111111-1111-1111-1111-111111111111'::uuid, 'gv@example.com',  'Trần Thị Mai',      'teacher', null::text),
      ('22222222-0000-0000-0000-000000000001'::uuid, 'hs1@example.com', 'Nguyễn Văn An',     'student', 'HS001'),
      ('22222222-0000-0000-0000-000000000002'::uuid, 'hs2@example.com', 'Nguyễn Thị Bình',   'student', 'HS002'),
      ('22222222-0000-0000-0000-000000000003'::uuid, 'hs3@example.com', 'Lê Minh Châu',      'student', 'HS003'),
      ('22222222-0000-0000-0000-000000000004'::uuid, 'hs4@example.com', 'Phạm Quốc Dũng',    'student', 'HS004'),
      ('22222222-0000-0000-0000-000000000005'::uuid, 'hs5@example.com', 'Hoàng Gia Hân',     'student', 'HS005'),
      ('33333333-0000-0000-0000-000000000001'::uuid, 'ph1@example.com', 'Nguyễn Văn Hùng',   'parent',  null),
      ('33333333-0000-0000-0000-000000000002'::uuid, 'ph2@example.com', 'Lê Thị Lan',        'parent',  null)
    ) as t(id, email, full_name, role, student_code)
  loop
    if exists (select 1 from auth.users where id = u.id) then
      continue;
    end if;

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
      extensions.crypt('matkhau123', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'full_name', u.full_name,
        'role', u.role,
        'student_code', u.student_code,
        'phone', case when u.role = 'parent' then '0912345678' end
      ),
      now(), now(), '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), u.id, u.id::text,
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
      'email', now(), now(), now()
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Lớp + thành viên + phụ huynh
-- ---------------------------------------------------------------------
insert into public.classes (id, teacher_id, name, subject, school_year, join_code)
values ('44444444-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'Lớp 10A1', 'Toán', '2026-2027', 'TOAN10')
on conflict (id) do nothing;

insert into public.class_members (class_id, student_id)
select '44444444-0000-0000-0000-000000000001', id
from (values
  ('22222222-0000-0000-0000-000000000001'::uuid),
  ('22222222-0000-0000-0000-000000000002'::uuid),
  ('22222222-0000-0000-0000-000000000003'::uuid),
  ('22222222-0000-0000-0000-000000000004'::uuid),
  ('22222222-0000-0000-0000-000000000005'::uuid)
) as t(id)
on conflict do nothing;

insert into public.parent_links (parent_id, student_id) values
  ('33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001'),
  ('33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000002'),
  ('33333333-0000-0000-0000-000000000002', '22222222-0000-0000-0000-000000000003')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Bài tập: 1 trắc nghiệm (đang mở) + 1 tự luận (đã quá hạn, cho nộp muộn)
-- ---------------------------------------------------------------------
insert into public.assignments
  (id, class_id, title, description, type, open_at, due_at, allow_late,
   time_limit_minutes, max_attempts, shuffle, show_answers)
values
  ('55555555-0000-0000-0000-000000000001', '44444444-0000-0000-0000-000000000001',
   'Kiểm tra 15 phút: Mệnh đề và tập hợp', 'Chọn đáp án đúng. Có câu nhiều đáp án đúng.',
   'quiz', now() - interval '3 days', now() + interval '2 days', false, 15, 2, true, 'after_due'),
  ('55555555-0000-0000-0000-000000000002', '44444444-0000-0000-0000-000000000001',
   'Bài tập về nhà: Hàm số bậc hai', 'Giải bài 1–5 trang 42 SGK. Có thể chụp ảnh bài làm và tải lên.',
   'essay', now() - interval '7 days', now() - interval '1 day', true, null, 1, false, 'never')
on conflict (id) do nothing;

insert into public.questions (id, assignment_id, order_index, content, points, multiple_correct) values
  ('66666666-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000001', 1,
   'Câu nào sau đây là một mệnh đề?', 3, false),
  ('66666666-0000-0000-0000-000000000002', '55555555-0000-0000-0000-000000000001', 2,
   'Tập hợp A = {x ∈ ℕ | x < 3} có bao nhiêu phần tử?', 3, false),
  ('66666666-0000-0000-0000-000000000003', '55555555-0000-0000-0000-000000000001', 3,
   'Những số nào sau đây là số nguyên tố?', 4, true)
on conflict (id) do nothing;

insert into public.choices (id, question_id, order_index, content, is_correct) values
  ('77777777-0000-0000-0001-000000000001', '66666666-0000-0000-0000-000000000001', 1, 'Hôm nay trời đẹp quá!', false),
  ('77777777-0000-0000-0001-000000000002', '66666666-0000-0000-0000-000000000001', 2, '2 + 3 = 6', true),
  ('77777777-0000-0000-0001-000000000003', '66666666-0000-0000-0000-000000000001', 3, 'Bạn có khoẻ không?', false),
  ('77777777-0000-0000-0001-000000000004', '66666666-0000-0000-0000-000000000001', 4, 'x + 1 > 0', false),
  ('77777777-0000-0000-0002-000000000001', '66666666-0000-0000-0000-000000000002', 1, '2', false),
  ('77777777-0000-0000-0002-000000000002', '66666666-0000-0000-0000-000000000002', 2, '3', true),
  ('77777777-0000-0000-0002-000000000003', '66666666-0000-0000-0000-000000000002', 3, '4', false),
  ('77777777-0000-0000-0003-000000000001', '66666666-0000-0000-0000-000000000003', 1, '2', true),
  ('77777777-0000-0000-0003-000000000002', '66666666-0000-0000-0000-000000000003', 2, '9', false),
  ('77777777-0000-0000-0003-000000000003', '66666666-0000-0000-0000-000000000003', 3, '11', true),
  ('77777777-0000-0000-0003-000000000004', '66666666-0000-0000-0000-000000000003', 4, '15', false)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Bài nộp
-- ---------------------------------------------------------------------
insert into public.submissions
  (id, assignment_id, student_id, attempt_no, started_at, submitted_at, status, score, teacher_comment, essay_text)
values
  -- hs1 làm trắc nghiệm: đúng câu 1, 2; sai câu 3 → 6/10
  ('99999999-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000001',
   '22222222-0000-0000-0000-000000000001', 1, now() - interval '1 day 20 minutes', now() - interval '1 day 8 minutes',
   'graded', 6, null, null),
  -- hs1 tự luận: đã chấm
  ('99999999-0000-0000-0000-000000000002', '55555555-0000-0000-0000-000000000002',
   '22222222-0000-0000-0000-000000000001', 1, now() - interval '3 days', now() - interval '3 days',
   'graded', 8.5, 'Trình bày rõ ràng. Bài 4 cần vẽ đồ thị chính xác hơn.', 'Bài 1: Đỉnh I(1; -4)...'),
  -- hs2 tự luận: nộp muộn, chưa chấm
  ('99999999-0000-0000-0000-000000000003', '55555555-0000-0000-0000-000000000002',
   '22222222-0000-0000-0000-000000000002', 1, now() - interval '10 hours', now() - interval '10 hours',
   'late', null, null, 'Bài 1: y = x² - 2x - 3 có trục đối xứng x = 1...'),
  -- hs3 tự luận: đã nộp đúng hạn, chưa chấm
  ('99999999-0000-0000-0000-000000000004', '55555555-0000-0000-0000-000000000002',
   '22222222-0000-0000-0000-000000000003', 1, now() - interval '2 days', now() - interval '2 days',
   'submitted', null, null, 'Em làm bài 1 đến bài 5 như sau...')
on conflict (id) do nothing;

insert into public.answers (submission_id, question_id, selected_choice_ids) values
  ('99999999-0000-0000-0000-000000000001', '66666666-0000-0000-0000-000000000001',
   array['77777777-0000-0000-0001-000000000002']::uuid[]),
  ('99999999-0000-0000-0000-000000000001', '66666666-0000-0000-0000-000000000002',
   array['77777777-0000-0000-0002-000000000002']::uuid[]),
  ('99999999-0000-0000-0000-000000000001', '66666666-0000-0000-0000-000000000003',
   array['77777777-0000-0000-0003-000000000001']::uuid[])
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 3 buổi học + điểm danh
-- ---------------------------------------------------------------------
insert into public.sessions (id, class_id, date, period, note) values
  ('88888888-0000-0000-0000-000000000001', '44444444-0000-0000-0000-000000000001',
   (now() at time zone 'Asia/Ho_Chi_Minh')::date - 7, 'Tiết 1-2', 'Mệnh đề'),
  ('88888888-0000-0000-0000-000000000002', '44444444-0000-0000-0000-000000000001',
   (now() at time zone 'Asia/Ho_Chi_Minh')::date - 5, 'Tiết 3', 'Tập hợp'),
  ('88888888-0000-0000-0000-000000000003', '44444444-0000-0000-0000-000000000001',
   (now() at time zone 'Asia/Ho_Chi_Minh')::date - 2, 'Tiết 1-2', 'Hàm số bậc hai')
on conflict (id) do nothing;

insert into public.attendance (session_id, student_id, status, note)
select s.id, m.student_id,
  case
    when s.id = '88888888-0000-0000-0000-000000000001' and m.student_id = '22222222-0000-0000-0000-000000000004' then 'absent'
    when s.id = '88888888-0000-0000-0000-000000000002' and m.student_id = '22222222-0000-0000-0000-000000000004' then 'excused'
    when s.id = '88888888-0000-0000-0000-000000000002' and m.student_id = '22222222-0000-0000-0000-000000000005' then 'late'
    when s.id = '88888888-0000-0000-0000-000000000003' and m.student_id = '22222222-0000-0000-0000-000000000004' then 'absent'
    when s.id = '88888888-0000-0000-0000-000000000003' and m.student_id = '22222222-0000-0000-0000-000000000002' then 'absent'
    else 'present'
  end::public.attendance_status,
  case
    when s.id = '88888888-0000-0000-0000-000000000002' and m.student_id = '22222222-0000-0000-0000-000000000004' then 'Ốm, có giấy phép'
  end
from public.sessions s
join public.class_members m on m.class_id = s.class_id
where s.class_id = '44444444-0000-0000-0000-000000000001'
on conflict do nothing;
