-- =====================================================================
-- Kiểm tra RLS — chạy SAU khi đã có migration + seed.sql.
-- Toàn bộ chạy trong 1 transaction và ROLLBACK ở cuối → không để lại dữ liệu.
-- Cách chạy: dán vào Supabase SQL Editor rồi Run, hoặc
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
-- Thành công: chỉ thấy các NOTICE "PASS". Có lỗi: dừng ở dòng "FAIL: ...".
-- =====================================================================
begin;

-- ---------- helpers ----------
create function pg_temp.login(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  reset role;
end $$;

create function pg_temp.expect(p_label text, p_ok boolean) returns void language plpgsql as $$
begin
  if p_ok is distinct from true then
    raise exception 'FAIL: %', p_label;
  end if;
  raise notice 'PASS: %', p_label;
end $$;

create function pg_temp.expect_count(p_label text, p_sql text, p_expected bigint) returns void
language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || p_sql || ') t' into n;
  if n is distinct from p_expected then
    raise exception 'FAIL: % (được %, mong đợi %)', p_label, n, p_expected;
  end if;
  raise notice 'PASS: %', p_label;
end $$;

-- Chạy lệnh ghi (insert/update/delete) và kiểm tra số dòng bị ảnh hưởng
create function pg_temp.expect_rows(p_label text, p_sql text, p_expected bigint) returns void
language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  if n is distinct from p_expected then
    raise exception 'FAIL: % (% dòng, mong đợi %)', p_label, n, p_expected;
  end if;
  raise notice 'PASS: %', p_label;
end $$;

create function pg_temp.expect_error(p_label text, p_sql text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'PASS: % (bị chặn: %)', p_label, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % (KHÔNG bị chặn)', p_label;
end $$;

-- ---------- dữ liệu phụ cho test (chỉ tồn tại trong transaction) ----------
-- giáo viên thứ 2 (không liên quan lớp mẫu)
insert into auth.users (id, email, raw_user_meta_data)
values ('11111111-2222-2222-2222-222222222222', 'gv2@example.com',
        '{"full_name":"Giáo viên khác","role":"teacher"}');
-- người dùng tự khai role không hợp lệ → phải thành student
insert into auth.users (id, email, raw_user_meta_data)
values ('11111111-3333-3333-3333-333333333333', 'hacker@example.com',
        '{"full_name":"Hacker","role":"admin"}');
-- bài tập chưa mở + bài tập đã xoá mềm
insert into public.assignments (id, class_id, title, type, open_at, due_at) values
  ('55555555-0000-0000-0000-0000000000f1', '44444444-0000-0000-0000-000000000001',
   'Bài chưa mở', 'essay', now() + interval '1 day', now() + interval '3 days');
insert into public.assignments (id, class_id, title, type, open_at, due_at, deleted_at) values
  ('55555555-0000-0000-0000-0000000000f2', '44444444-0000-0000-0000-000000000001',
   'Bài đã xoá', 'essay', now() - interval '1 day', now() + interval '3 days', now());
-- bài tự luận đang mở + hs4 đang làm (để test upload)
insert into public.assignments (id, class_id, title, type, open_at, due_at) values
  ('55555555-0000-0000-0000-0000000000f3', '44444444-0000-0000-0000-000000000001',
   'Bài đang mở', 'essay', now() - interval '1 hour', now() + interval '1 day');
insert into public.submissions (id, assignment_id, student_id, status) values
  ('99999999-0000-0000-0000-0000000000f3', '55555555-0000-0000-0000-0000000000f3',
   '22222222-0000-0000-0000-000000000004', 'in_progress');

select pg_temp.expect('Trigger: role không hợp lệ bị ép thành student',
  (select role = 'student' and parent_link_code is not null
   from public.profiles where id = '11111111-3333-3333-3333-333333333333'));
select pg_temp.expect('Trigger: mọi học sinh mẫu có mã phụ huynh 8 ký tự',
  (select bool_and(char_length(parent_link_code) = 8) from public.profiles where role = 'student'));
select pg_temp.expect('Trigger: giáo viên/phụ huynh không có mã phụ huynh',
  (select bool_and(parent_link_code is null) from public.profiles where role <> 'student'));

-- =====================================================================
-- KHÁCH (anon)
-- =====================================================================
set local role anon;
select pg_temp.expect_error('Anon không đọc được classes', 'select * from public.classes');
select pg_temp.expect_error('Anon không đọc được profiles', 'select id from public.profiles');
select pg_temp.as_admin();

-- =====================================================================
-- GIÁO VIÊN gv@example.com
-- =====================================================================
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_count('GV thấy 1 lớp', 'select * from public.classes', 1);
select pg_temp.expect_count('GV thấy 5 học sinh trong lớp', 'select * from public.class_members', 5);
select pg_temp.expect_count('GV thấy cả bài chưa mở và đã xoá (5 bài)', 'select * from public.assignments', 5);
select pg_temp.expect_count('GV đọc được đáp án (is_correct)',
  'select is_correct from public.choices where is_correct', 4);
select pg_temp.expect_count('GV thấy mọi bài nộp lớp mình', 'select * from public.submissions', 5);
select pg_temp.expect_count('GV thấy 3 buổi học', 'select * from public.sessions', 3);
select pg_temp.expect_count('GV thấy 15 dòng điểm danh', 'select * from public.attendance', 15);
select pg_temp.expect_count('GV thấy hồ sơ: mình + 5 HS + 2 PH',
  'select id from public.profiles', 8);
select pg_temp.expect_count('GV thấy 3 liên kết phụ huynh', 'select * from public.parent_links', 3);
select pg_temp.expect_error('GV không đọc trực tiếp cột parent_link_code',
  'select parent_link_code from public.profiles');
select pg_temp.expect_count('GV lấy mã phụ huynh qua RPC',
  'select * from public.class_parent_link_codes(''44444444-0000-0000-0000-000000000001'')', 5);
select pg_temp.expect_rows('GV tạo lớp mới',
  'insert into public.classes (name) values (''Lớp test'')', 1);
select pg_temp.expect('Mã lớp tự sinh 6 ký tự',
  (select char_length(join_code) = 6 from public.classes where name = 'Lớp test'));
select pg_temp.expect_rows('GV chấm điểm được',
  'update public.submissions set score = 9, status = ''graded'' where id = ''99999999-0000-0000-0000-000000000003''', 1);
select pg_temp.expect_rows('GV đổi mã học sinh được',
  'update public.profiles set student_code = ''HS001X'' where id = ''22222222-0000-0000-0000-000000000001''', 1);
select pg_temp.expect_error('GV không xoá cứng được bài nộp',
  'delete from public.submissions where id = ''99999999-0000-0000-0000-000000000001''');
select pg_temp.expect_rows('GV không xoá cứng được lớp (0 dòng)',
  'delete from public.classes where id = ''44444444-0000-0000-0000-000000000001''', 0);
select pg_temp.expect_error('GV không tự thêm liên kết phụ huynh',
  'insert into public.parent_links values (''33333333-0000-0000-0000-000000000002'', ''22222222-0000-0000-0000-000000000005'')');
select pg_temp.expect_error('GV không điểm danh cho người ngoài lớp',
  'insert into public.attendance (session_id, student_id) values (''88888888-0000-0000-0000-000000000001'', ''11111111-3333-3333-3333-333333333333'')');
select pg_temp.as_admin();

-- =====================================================================
-- GIÁO VIÊN KHÁC
-- =====================================================================
select pg_temp.login('11111111-2222-2222-2222-222222222222');
select pg_temp.expect_count('GV khác không thấy lớp người khác', 'select * from public.classes', 0);
select pg_temp.expect_count('GV khác không thấy bài nộp', 'select * from public.submissions', 0);
select pg_temp.expect_count('GV khác không thấy đáp án', 'select * from public.choices', 0);
select pg_temp.expect_count('GV khác không thấy điểm danh', 'select * from public.attendance', 0);
select pg_temp.expect_count('GV khác chỉ thấy hồ sơ mình', 'select id from public.profiles', 1);
select pg_temp.expect_error('GV khác không tạo buổi học cho lớp người khác',
  'insert into public.sessions (class_id, date) values (''44444444-0000-0000-0000-000000000001'', current_date)');
select pg_temp.expect_error('GV khác không tự thêm HS vào lớp người khác',
  'insert into public.class_members values (''44444444-0000-0000-0000-000000000001'', ''11111111-3333-3333-3333-333333333333'')');
select pg_temp.expect_count('GV khác không lấy được mã phụ huynh',
  'select * from public.class_parent_link_codes(''44444444-0000-0000-0000-000000000001'')', 0);
select pg_temp.expect_error('GV khác không tạo lại mã phụ huynh HS lớp người khác',
  'select public.regenerate_parent_link_code(''22222222-0000-0000-0000-000000000001'')');
select pg_temp.as_admin();

-- =====================================================================
-- HỌC SINH hs1
-- =====================================================================
select pg_temp.login('22222222-0000-0000-0000-000000000001');
select pg_temp.expect_count('HS thấy lớp mình', 'select * from public.classes', 1);
select pg_temp.expect_count('HS chỉ thấy bài đã mở, chưa xoá (3 bài)', 'select * from public.assignments', 3);
select pg_temp.expect_count('HS đọc được câu hỏi', 'select * from public.questions', 3);
select pg_temp.expect_count('HS KHÔNG đọc được bảng choices', 'select * from public.choices', 0);
select pg_temp.expect_count('HS đọc đáp án qua choices_public', 'select * from public.choices_public', 11);
select pg_temp.expect_error('choices_public không có cột is_correct',
  'select is_correct from public.choices_public');
select pg_temp.expect_count('HS chỉ thấy bài nộp của mình', 'select * from public.submissions', 2);
select pg_temp.expect_count('HS chỉ thấy câu trả lời của mình', 'select * from public.answers', 3);
select pg_temp.expect_count('HS chỉ thấy điểm danh của mình', 'select * from public.attendance', 3);
select pg_temp.expect_count('HS thấy hồ sơ: mình + giáo viên', 'select id from public.profiles', 2);
select pg_temp.expect_count('HS không thấy view phụ huynh', 'select * from public.parent_submission_summary', 0);
select pg_temp.expect('HS xem được mã phụ huynh của mình',
  char_length(public.my_parent_link_code()) = 8);
select pg_temp.expect_rows('HS không tự sửa điểm (0 dòng)',
  'update public.submissions set score = 10 where id = ''99999999-0000-0000-0000-000000000001''', 0);
select pg_temp.expect_error('HS không tự đổi mã học sinh',
  'update public.profiles set student_code = ''HACK'' where id = auth.uid()');
select pg_temp.expect_rows('HS tự sửa được họ tên',
  'update public.profiles set full_name = ''Nguyễn Văn An (sửa)'' where id = auth.uid()', 1);
select pg_temp.expect_error('HS không tự thêm mình vào lớp',
  'insert into public.class_members values (''44444444-0000-0000-0000-000000000001'', auth.uid())');
select pg_temp.expect_error('HS không tạo bài nộp trực tiếp',
  'insert into public.submissions (assignment_id, student_id) values (''55555555-0000-0000-0000-000000000001'', auth.uid())');
select pg_temp.expect_rows('HS không sửa câu trả lời của bài đã nộp (0 dòng)',
  'update public.answers set selected_choice_ids = ''{}'' where submission_id = ''99999999-0000-0000-0000-000000000001''', 0);
select pg_temp.expect_rows('HS không sửa được điểm danh (0 dòng)',
  'update public.attendance set status = ''present'' where student_id = auth.uid()', 0);
select pg_temp.expect_error('HS không tạo lớp', 'insert into public.classes (name) values (''Lớp giả'')');
select pg_temp.as_admin();

-- =====================================================================
-- HỌC SINH hs4 — upload file vào Storage
-- =====================================================================
select pg_temp.login('22222222-0000-0000-0000-000000000004');
select pg_temp.expect_rows('HS4 tải file vào thư mục của mình khi bài đang làm',
  'insert into storage.objects (bucket_id, name) values (''submissions'', ''55555555-0000-0000-0000-0000000000f3/22222222-0000-0000-0000-000000000004/bai-lam.pdf'')', 1);
select pg_temp.expect_error('HS4 không tải file vào thư mục người khác',
  'insert into storage.objects (bucket_id, name) values (''submissions'', ''55555555-0000-0000-0000-0000000000f3/22222222-0000-0000-0000-000000000005/x.pdf'')');
select pg_temp.expect_error('HS4 không tải file cho bài không có bài làm đang mở',
  'insert into storage.objects (bucket_id, name) values (''submissions'', ''55555555-0000-0000-0000-000000000002/22222222-0000-0000-0000-000000000004/x.pdf'')');
select pg_temp.expect_rows('HS4 ghi được thông tin file cho bài đang làm',
  'insert into public.submission_files (submission_id, storage_path, file_name, size) values (''99999999-0000-0000-0000-0000000000f3'', ''55555555-0000-0000-0000-0000000000f3/22222222-0000-0000-0000-000000000004/bai-lam.pdf'', ''bai-lam.pdf'', 1000)', 1);
select pg_temp.expect_error('HS4 không ghi metadata file với đường dẫn sai thư mục',
  'insert into public.submission_files (submission_id, storage_path, file_name, size) values (''99999999-0000-0000-0000-0000000000f3'', ''khac/22222222-0000-0000-0000-000000000005/a.pdf'', ''a.pdf'', 10)');
select pg_temp.as_admin();

select pg_temp.login('22222222-0000-0000-0000-000000000005');
select pg_temp.expect_count('HS5 không xem được file của HS4',
  'select * from storage.objects where bucket_id = ''submissions''', 0);
select pg_temp.as_admin();

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_count('GV xem được file nộp của lớp mình',
  'select * from storage.objects where bucket_id = ''submissions''', 1);
select pg_temp.as_admin();

-- =====================================================================
-- PHỤ HUYNH ph1 (con: hs1, hs2)
-- =====================================================================
select pg_temp.login('33333333-0000-0000-0000-000000000001');
select pg_temp.expect_count('PH thấy hồ sơ: mình + 2 con + giáo viên', 'select id from public.profiles', 4);
select pg_temp.expect_error('PH không đọc được mã phụ huynh của con',
  'select parent_link_code from public.profiles');
select pg_temp.expect('PH không có mã phụ huynh riêng', public.my_parent_link_code() is null);
select pg_temp.expect_count('PH thấy lớp của con', 'select * from public.classes', 1);
select pg_temp.expect_count('PH thấy bài đã mở của lớp con (3 bài)', 'select * from public.assignments', 3);
select pg_temp.expect_count('PH KHÔNG đọc được câu hỏi', 'select * from public.questions', 0);
select pg_temp.expect_count('PH KHÔNG đọc được đáp án', 'select * from public.choices', 0);
select pg_temp.expect_count('PH KHÔNG đọc được choices_public', 'select * from public.choices_public', 0);
select pg_temp.expect_count('PH KHÔNG đọc trực tiếp bảng submissions', 'select * from public.submissions', 0);
select pg_temp.expect_count('PH KHÔNG đọc được bài làm (answers)', 'select * from public.answers', 0);
select pg_temp.expect_count('PH KHÔNG đọc được file nộp', 'select * from public.submission_files', 0);
select pg_temp.expect_count('PH KHÔNG đọc được file trong Storage',
  'select * from storage.objects where bucket_id = ''submissions''', 0);
select pg_temp.expect_count('PH thấy tóm tắt bài nộp của 2 con', 'select * from public.parent_submission_summary', 3);
select pg_temp.expect_error('View phụ huynh không có essay_text',
  'select essay_text from public.parent_submission_summary');
select pg_temp.expect_count('PH không thấy bài nộp của HS khác qua view',
  'select * from public.parent_submission_summary where student_id = ''22222222-0000-0000-0000-000000000003''', 0);
select pg_temp.expect_count('PH thấy điểm danh của 2 con', 'select * from public.attendance', 6);
select pg_temp.expect_count('PH không thấy điểm danh HS khác',
  'select * from public.attendance where student_id not in (''22222222-0000-0000-0000-000000000001'', ''22222222-0000-0000-0000-000000000002'')', 0);
select pg_temp.expect_count('PH thấy 3 buổi học', 'select * from public.sessions', 3);
select pg_temp.expect_count('PH chỉ thấy thành viên lớp là con mình', 'select * from public.class_members', 2);
select pg_temp.expect_rows('PH không sửa được điểm danh (0 dòng)',
  'update public.attendance set status = ''present''', 0);
select pg_temp.expect_rows('PH không sửa được hồ sơ của con (0 dòng)',
  'update public.profiles set full_name = ''x'' where id = ''22222222-0000-0000-0000-000000000001''', 0);
select pg_temp.expect_error('PH không tạo buổi học',
  'insert into public.sessions (class_id, date) values (''44444444-0000-0000-0000-000000000001'', current_date)');
select pg_temp.expect_error('PH không tự liên kết với HS khác',
  'insert into public.parent_links values (auth.uid(), ''22222222-0000-0000-0000-000000000005'')');
select pg_temp.expect_count('PH không lấy được mã phụ huynh của lớp',
  'select * from public.class_parent_link_codes(''44444444-0000-0000-0000-000000000001'')', 0);
select pg_temp.as_admin();

-- =====================================================================
-- PHỤ HUYNH ph2 (con: hs3)
-- =====================================================================
select pg_temp.login('33333333-0000-0000-0000-000000000002');
select pg_temp.expect_count('PH2 chỉ thấy tóm tắt bài của hs3', 'select * from public.parent_submission_summary', 1);
select pg_temp.expect_count('PH2 chỉ thấy điểm danh của hs3', 'select * from public.attendance', 3);
select pg_temp.expect_count('PH2 thấy hồ sơ: mình + hs3 + giáo viên', 'select id from public.profiles', 3);
select pg_temp.as_admin();

-- =====================================================================
-- Không phải phụ huynh của ai: không thấy gì
-- =====================================================================
select pg_temp.login('11111111-3333-3333-3333-333333333333');
select pg_temp.expect_count('Người ngoài không thấy lớp nào', 'select * from public.classes', 0);
select pg_temp.expect_count('Người ngoài không thấy bài tập nào', 'select * from public.assignments', 0);
select pg_temp.as_admin();

-- =====================================================================
-- BƯỚC 4: điểm danh — upsert cả lớp (như màn hình "Lưu điểm danh")
-- =====================================================================
select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_rows('GV tạo buổi học mới',
  'insert into public.sessions (id, class_id, date, period) values (''88888888-0000-0000-0000-0000000000f1'', ''44444444-0000-0000-0000-000000000001'', (now() at time zone ''Asia/Ho_Chi_Minh'')::date, ''Tiết 5'')', 1);
select pg_temp.expect_rows('GV lưu điểm danh cả lớp lần đầu (5 dòng)',
  'insert into public.attendance (session_id, student_id, status)
   select ''88888888-0000-0000-0000-0000000000f1'', student_id, ''present''
   from public.class_members where class_id = ''44444444-0000-0000-0000-000000000001''
   on conflict (session_id, student_id) do update set status = excluded.status, note = excluded.note', 5);
select pg_temp.expect_rows('GV lưu lại (upsert) đổi 1 em thành vắng có phép',
  'insert into public.attendance (session_id, student_id, status, note)
   values (''88888888-0000-0000-0000-0000000000f1'', ''22222222-0000-0000-0000-000000000003'', ''excused'', ''Ốm'')
   on conflict (session_id, student_id) do update set status = excluded.status, note = excluded.note', 1);
select pg_temp.expect('… trạng thái đã cập nhật',
  (select status = 'excused' and note = 'Ốm' from public.attendance
   where session_id = '88888888-0000-0000-0000-0000000000f1' and student_id = '22222222-0000-0000-0000-000000000003'));
select pg_temp.expect_count('GV lọc buổi học theo khoảng ngày (7 ngày gần nhất)',
  'select * from public.sessions where class_id = ''44444444-0000-0000-0000-000000000001''
   and date >= (now() at time zone ''Asia/Ho_Chi_Minh'')::date - 6', 3);
select pg_temp.as_admin();

select pg_temp.login('22222222-0000-0000-0000-000000000003');
select pg_temp.expect_error('HS không tự upsert điểm danh của mình',
  'insert into public.attendance (session_id, student_id, status) values (''88888888-0000-0000-0000-0000000000f1'', auth.uid(), ''present'')
   on conflict (session_id, student_id) do update set status = excluded.status');
select pg_temp.expect('… vẫn là vắng có phép',
  (select status = 'excused' from public.attendance
   where session_id = '88888888-0000-0000-0000-0000000000f1' and student_id = auth.uid()));
select pg_temp.expect_count('HS thấy buổi mới trong lịch sử của mình (4 buổi)', 'select * from public.attendance', 4);
select pg_temp.as_admin();

select pg_temp.login('33333333-0000-0000-0000-000000000002');
select pg_temp.expect_count('PH2 thấy buổi vắng có phép mới của hs3',
  'select * from public.attendance where status = ''excused''', 1);
select pg_temp.as_admin();

select pg_temp.login('11111111-2222-2222-2222-222222222222');
select pg_temp.expect_count('GV khác không xoá được buổi học lớp người khác (0 dòng)',
  'select 1 from public.sessions where id = ''88888888-0000-0000-0000-0000000000f1''', 0);
select pg_temp.expect_rows('… lệnh xoá không có tác dụng',
  'delete from public.sessions where id = ''88888888-0000-0000-0000-0000000000f1''', 0);
select pg_temp.as_admin();

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_rows('GV xoá buổi học của lớp mình',
  'delete from public.sessions where id = ''88888888-0000-0000-0000-0000000000f1''', 1);
select pg_temp.expect_count('… điểm danh của buổi đó cũng bị xoá theo',
  'select * from public.attendance where session_id = ''88888888-0000-0000-0000-0000000000f1''', 0);
select pg_temp.as_admin();

-- =====================================================================
-- BƯỚC 5: trắc nghiệm — soạn đề, làm bài, chấm phía server
-- =====================================================================
-- Đề mới: câu 1 (1 đáp án, 2đ), câu 2 (nhiều đáp án, 3đ)
create function pg_temp.q5_json() returns jsonb language sql as $$
  select '[
    {"content":"1 + 1 = ?","points":2,"multiple_correct":false,
     "choices":[{"content":"1","is_correct":false},{"content":"2","is_correct":true},{"content":"3","is_correct":false}]},
    {"content":"Số chẵn?","points":3,"multiple_correct":true,
     "choices":[{"content":"2","is_correct":true},{"content":"3","is_correct":false},{"content":"4","is_correct":true}]}
  ]'::jsonb
$$;
-- id các đáp án của bài q5 theo (thứ tự câu, thứ tự đáp án) — dùng bằng quyền admin
create function pg_temp.q5_choice(p_q int, p_c int) returns uuid language sql as $$
  select c.id from public.choices c join public.questions q on q.id = c.question_id
  where q.assignment_id = '55555555-0000-0000-0000-0000000000a5' and q.order_index = p_q and c.order_index = p_c
$$;
create function pg_temp.q5_question(p_q int) returns uuid language sql as $$
  select id from public.questions where assignment_id = '55555555-0000-0000-0000-0000000000a5' and order_index = p_q
$$;

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_error('Không sửa được đề đã có học sinh làm (quiz_locked)',
  'select public.save_quiz(''55555555-0000-0000-0000-000000000001'', pg_temp.q5_json())');
select pg_temp.expect_rows('Không sửa trực tiếp câu hỏi của đề đã có bài làm (0 dòng)',
  'update public.questions set points = 100 where assignment_id = ''55555555-0000-0000-0000-000000000001''', 0);
select pg_temp.expect_rows('Không sửa trực tiếp đáp án của đề đã có bài làm (0 dòng)',
  'update public.choices set is_correct = true where question_id = ''66666666-0000-0000-0000-000000000001''', 0);
select pg_temp.expect_rows('Không xoá câu hỏi của đề đã có bài làm (0 dòng)',
  'delete from public.questions where assignment_id = ''55555555-0000-0000-0000-000000000001''', 0);
select pg_temp.expect_rows('GV tạo bài trắc nghiệm mới',
  'insert into public.assignments (id, class_id, title, type, open_at, due_at, time_limit_minutes, max_attempts, show_answers)
   values (''55555555-0000-0000-0000-0000000000a5'', ''44444444-0000-0000-0000-000000000001'', ''Quiz test'', ''quiz'',
           now() - interval ''1 hour'', now() + interval ''1 day'', 10, 2, ''after_submit'')', 1);
select pg_temp.expect_error('save_quiz từ chối câu 1 đáp án mà có 2 đáp án đúng',
  'select public.save_quiz(''55555555-0000-0000-0000-0000000000a5'',
     ''[{"content":"x","points":1,"multiple_correct":false,"choices":[{"content":"a","is_correct":true},{"content":"b","is_correct":true}]}]'')');
select pg_temp.expect_error('save_quiz từ chối câu không có đáp án đúng',
  'select public.save_quiz(''55555555-0000-0000-0000-0000000000a5'',
     ''[{"content":"x","points":1,"choices":[{"content":"a","is_correct":false},{"content":"b","is_correct":false}]}]'')');
select pg_temp.expect('save_quiz lưu đề, trả về tổng điểm 5',
  public.save_quiz('55555555-0000-0000-0000-0000000000a5', pg_temp.q5_json()) = 5);
select pg_temp.expect('max_score của bài = 5',
  (select max_score = 5 from public.assignments where id = '55555555-0000-0000-0000-0000000000a5'));
select pg_temp.expect('Lưu lại đề (chưa ai làm) vẫn được',
  public.save_quiz('55555555-0000-0000-0000-0000000000a5', pg_temp.q5_json()) = 5);
select pg_temp.expect_error('save_quiz từ chối bài tự luận',
  'select public.save_quiz(''55555555-0000-0000-0000-000000000002'', pg_temp.q5_json())');
select pg_temp.expect_error('Không đổi loại bài khi đã có câu hỏi',
  'update public.assignments set type = ''essay'' where id = ''55555555-0000-0000-0000-0000000000a5''');
select pg_temp.as_admin();

select pg_temp.login('11111111-2222-2222-2222-222222222222');
select pg_temp.expect_error('GV khác không sửa đề lớp người khác',
  'select public.save_quiz(''55555555-0000-0000-0000-0000000000a5'', pg_temp.q5_json())');
select pg_temp.as_admin();

-- hs2 làm bài
select pg_temp.login('22222222-0000-0000-0000-000000000002');
select pg_temp.expect_count('Chưa bắt đầu: HS KHÔNG đọc được câu hỏi',
  'select * from public.questions where assignment_id = ''55555555-0000-0000-0000-0000000000a5''', 0);
select pg_temp.expect_count('Chưa bắt đầu: HS KHÔNG đọc được đáp án',
  'select cp.* from public.choices_public cp join public.questions q on q.id = cp.question_id where q.assignment_id = ''55555555-0000-0000-0000-0000000000a5''', 0);
select pg_temp.expect('HS bắt đầu làm bài (lượt 1)',
  (public.start_quiz('55555555-0000-0000-0000-0000000000a5') ->> 'resumed')::boolean = false);
select pg_temp.expect('Bấm bắt đầu lần nữa → tiếp tục lượt đang làm',
  (public.start_quiz('55555555-0000-0000-0000-0000000000a5') ->> 'resumed')::boolean = true);
select pg_temp.expect_count('Đã bắt đầu: HS đọc được 2 câu hỏi',
  'select * from public.questions where assignment_id = ''55555555-0000-0000-0000-0000000000a5''', 2);
select pg_temp.expect_count('Đã bắt đầu: HS đọc được 6 đáp án (không có is_correct)',
  'select cp.* from public.choices_public cp join public.questions q on q.id = cp.question_id where q.assignment_id = ''55555555-0000-0000-0000-0000000000a5''', 6);
select pg_temp.expect_count('HS vẫn KHÔNG đọc được bảng choices', 'select * from public.choices', 0);
select pg_temp.as_admin();

-- lưu câu trả lời (lấy id đáp án bằng quyền admin, ghi bằng quyền HS)
create temp table t_ids as select
  (select id from public.submissions where assignment_id = '55555555-0000-0000-0000-0000000000a5'
     and student_id = '22222222-0000-0000-0000-000000000002' and attempt_no = 1) as sub1,
  pg_temp.q5_question(1) as q1, pg_temp.q5_question(2) as q2,
  pg_temp.q5_choice(1, 2) as q1_right, pg_temp.q5_choice(2, 1) as q2_a, pg_temp.q5_choice(2, 3) as q2_b;
grant select on t_ids to authenticated;

select pg_temp.login('22222222-0000-0000-0000-000000000002');
select pg_temp.expect_rows('HS lưu câu 1 (đúng)',
  'insert into public.answers (submission_id, question_id, selected_choice_ids)
   select sub1, q1, array[q1_right] from t_ids', 1);
select pg_temp.expect_rows('HS lưu câu 2 (chỉ chọn 1 trong 2 đáp án đúng → sai)',
  'insert into public.answers (submission_id, question_id, selected_choice_ids)
   select sub1, q2, array[q2_a] from t_ids', 1);
select pg_temp.expect_rows('HS sửa câu trả lời khi đang làm',
  'update public.answers set selected_choice_ids = selected_choice_ids
   where submission_id = (select sub1 from t_ids)', 2);
select pg_temp.expect('Nộp bài: chấm 2/5 điểm, trạng thái graded',
  (select r ->> 'score' = '2.00' and r ->> 'status' = 'graded' and r ->> 'max_score' = '5.00'
   from (select public.submit_quiz((select sub1 from t_ids)) r) x));
select pg_temp.expect_error('Không nộp lại bài đã nộp',
  'select public.submit_quiz((select sub1 from t_ids))');
select pg_temp.expect_rows('Không sửa câu trả lời sau khi nộp (0 dòng)',
  'update public.answers set selected_choice_ids = (select array[q2_a, q2_b] from t_ids)
   where submission_id = (select sub1 from t_ids)', 0);
select pg_temp.expect('Xem lại bài: hiện đáp án đúng (after_submit)',
  (select (r ->> 'reveal')::boolean
     and (r -> 'questions' -> 0 ->> 'correct')::boolean = true
     and (r -> 'questions' -> 1 ->> 'correct')::boolean = false
     and r -> 'questions' -> 0 -> 'choices' -> 1 ->> 'is_correct' = 'true'
   from (select public.get_quiz_review((select sub1 from t_ids)) r) x));
select pg_temp.expect('Lượt 2: bắt đầu mới',
  (public.start_quiz('55555555-0000-0000-0000-0000000000a5') ->> 'resumed')::boolean = false);
select pg_temp.as_admin();

select pg_temp.login('22222222-0000-0000-0000-000000000002');
select pg_temp.expect_rows('Lượt 2: trả lời đúng cả 2 câu',
  'insert into public.answers (submission_id, question_id, selected_choice_ids)
   select s.id, t.q, t.sel
   from public.submissions s,
        (select q1 as q, array[q1_right] as sel from t_ids
         union all select q2, array[q2_b, q2_a, q2_a] from t_ids) t
   where s.assignment_id = ''55555555-0000-0000-0000-0000000000a5'' and s.attempt_no = 2', 2);
select pg_temp.expect('Lượt 2: được 5/5 (đáp án trùng lặp / khác thứ tự vẫn đúng)',
  (select (public.submit_quiz(s.id) ->> 'score')::numeric = 5
   from public.submissions s where s.assignment_id = '55555555-0000-0000-0000-0000000000a5' and s.attempt_no = 2));
select pg_temp.expect_error('Hết lượt làm (max 2)',
  'select public.start_quiz(''55555555-0000-0000-0000-0000000000a5'')');
select pg_temp.as_admin();

select pg_temp.login('22222222-0000-0000-0000-000000000003');
select pg_temp.expect_error('HS khác không nộp hộ bài người khác',
  'select public.submit_quiz((select sub1 from t_ids))');
select pg_temp.expect_error('HS khác không xem lại bài người khác',
  'select public.get_quiz_review((select sub1 from t_ids))');
select pg_temp.expect_count('HS khác không thấy bài nộp của hs2',
  'select * from public.submissions where assignment_id = ''55555555-0000-0000-0000-0000000000a5''', 0);
select pg_temp.as_admin();

select pg_temp.login('33333333-0000-0000-0000-000000000001');
select pg_temp.expect_count('PH thấy 2 lượt làm của con qua view (có điểm)',
  'select * from public.parent_submission_summary where assignment_id = ''55555555-0000-0000-0000-0000000000a5'' and score is not null', 2);
select pg_temp.expect_count('PH không đọc được câu hỏi', 'select * from public.questions', 0);
select pg_temp.expect_error('PH không bắt đầu làm bài được',
  'select public.start_quiz(''55555555-0000-0000-0000-0000000000a5'')');
select pg_temp.expect_error('PH không xem chi tiết bài làm của con',
  'select public.get_quiz_review((select sub1 from t_ids))');
select pg_temp.as_admin();

-- Bỏ dở hết giờ: hs4 bắt đầu 20 phút trước (giới hạn 10 phút), đã lưu 1 câu đúng
insert into public.submissions (id, assignment_id, student_id, attempt_no, started_at, status)
values ('99999999-0000-0000-0000-0000000000a4', '55555555-0000-0000-0000-0000000000a5',
        '22222222-0000-0000-0000-000000000004', 1, now() - interval '20 minutes', 'in_progress');
insert into public.answers (submission_id, question_id, selected_choice_ids)
select '99999999-0000-0000-0000-0000000000a4', q1, array[q1_right] from t_ids;

select pg_temp.login('22222222-0000-0000-0000-000000000004');
select pg_temp.expect_error('Hết giờ: HS không lưu thêm câu trả lời được',
  'insert into public.answers (submission_id, question_id, selected_choice_ids)
   select ''99999999-0000-0000-0000-0000000000a4'', q2, array[q2_a, q2_b] from t_ids');
select pg_temp.expect_rows('Hết giờ: HS không sửa câu đã lưu (0 dòng)',
  'update public.answers set selected_choice_ids = ''{}'' where submission_id = ''99999999-0000-0000-0000-0000000000a4''', 0);
select pg_temp.as_admin();
select pg_temp.expect('(kiểm tra) câu 2 của hs4 chưa được lưu',
  not exists (select 1 from public.answers a, t_ids where a.submission_id = '99999999-0000-0000-0000-0000000000a4' and a.question_id = t_ids.q2));

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.expect('GV mở trang kết quả → tự chốt 1 bài bỏ dở',
  public.finalize_expired_submissions('55555555-0000-0000-0000-0000000000a5') = 1);
select pg_temp.expect('Bài bỏ dở được chấm 2 điểm, thời điểm nộp = lúc hết giờ',
  (select score = 2 and status = 'graded'
          and submitted_at = started_at + interval '10 minutes'
   from public.submissions where id = '99999999-0000-0000-0000-0000000000a4'));
select pg_temp.expect('GV xem lại bài của HS (luôn thấy đáp án)',
  (public.get_quiz_review('99999999-0000-0000-0000-0000000000a4') ->> 'reveal')::boolean);
select pg_temp.expect_rows('GV đổi chế độ xem đáp án thành "không bao giờ"',
  'update public.assignments set show_answers = ''never'' where id = ''55555555-0000-0000-0000-0000000000a5''', 1);
select pg_temp.as_admin();

select pg_temp.login('22222222-0000-0000-0000-000000000002');
select pg_temp.expect('show_answers = never: HS xem lại không thấy đáp án đúng',
  (select not (r ->> 'reveal')::boolean
     and r -> 'questions' -> 0 -> 'choices' -> 0 -> 'is_correct' = 'null'::jsonb
     and r -> 'questions' -> 0 -> 'correct' = 'null'::jsonb
   from (select public.get_quiz_review((select sub1 from t_ids)) r) x));
select pg_temp.as_admin();

-- Hết hạn, không cho nộp muộn → không bắt đầu được
update public.assignments set open_at = now() - interval '2 hours', due_at = now() - interval '1 hour', show_answers = 'after_due'
where id = '55555555-0000-0000-0000-0000000000a5';
select pg_temp.login('22222222-0000-0000-0000-000000000005');
select pg_temp.expect_error('Quá hạn (không cho nộp muộn): không bắt đầu được',
  'select public.start_quiz(''55555555-0000-0000-0000-0000000000a5'')');
select pg_temp.expect_error('Bài tự luận: start_quiz từ chối',
  'select public.start_quiz(''55555555-0000-0000-0000-000000000002'')');
select pg_temp.as_admin();

select pg_temp.login('22222222-0000-0000-0000-000000000002');
select pg_temp.expect('show_answers = after_due và đã quá hạn: HS thấy đáp án',
  (public.get_quiz_review((select sub1 from t_ids)) ->> 'reveal')::boolean);
select pg_temp.as_admin();

-- =====================================================================
-- BƯỚC 3: vào lớp bằng mã, tạo lại mã lớp, sửa / xoá mềm lớp
-- =====================================================================
select pg_temp.login('11111111-3333-3333-3333-333333333333');   -- học sinh ngoài lớp
select pg_temp.expect('Mã lớp sai → not_found',
  public.join_class('SAIMA1') ->> 'status' = 'not_found');
select pg_temp.expect('Vào lớp bằng mã đúng (không phân biệt hoa thường, bỏ khoảng trắng)',
  public.join_class(' toan10 ') ->> 'status' = 'ok');
select pg_temp.expect_count('Vào lớp xong thấy lớp', 'select * from public.classes', 1);
select pg_temp.expect('Vào lại lớp → already_member',
  public.join_class('TOAN10') ->> 'status' = 'already_member');
select pg_temp.expect_error('HS không đọc được bảng code_attempts', 'select * from public.code_attempts');
select pg_temp.expect('Nhập sai nhiều lần → rate_limited',
  (select bool_or(public.join_class('ZZZZZ' || g) ->> 'status' = 'rate_limited')
   from generate_series(1, 12) g));
select pg_temp.expect('Đang bị khoá thì mã đúng cũng bị từ chối',
  public.join_class('TOAN10') ->> 'status' = 'rate_limited');
select pg_temp.as_admin();

select pg_temp.login('33333333-0000-0000-0000-000000000001');
select pg_temp.expect('Phụ huynh không vào lớp được → not_student',
  public.join_class('TOAN10') ->> 'status' = 'not_student');
select pg_temp.as_admin();

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_rows('GV sửa tên lớp được',
  'update public.classes set name = ''Lớp 10A1 (sửa)'' where id = ''44444444-0000-0000-0000-000000000001''', 1);
select pg_temp.expect_error('GV không tự đặt mã lớp khi sửa',
  'update public.classes set join_code = ''AAAAAA'' where id = ''44444444-0000-0000-0000-000000000001''');
select pg_temp.expect_rows('GV tạo lớp với mã tự chọn thì mã bị thay bằng mã ngẫu nhiên',
  'insert into public.classes (name, join_code) values (''Lớp mã tự chọn'', ''AAAAAA'')', 1);
select pg_temp.expect('… mã không phải AAAAAA',
  (select join_code <> 'AAAAAA' from public.classes where name = 'Lớp mã tự chọn'));
select pg_temp.expect_error('GV không chuyển lớp sang giáo viên khác',
  'update public.classes set teacher_id = ''11111111-2222-2222-2222-222222222222'' where id = ''44444444-0000-0000-0000-000000000001''');
select pg_temp.expect('GV tạo lại mã lớp',
  (select char_length(c) = 6 and c <> 'TOAN10'
   from public.regenerate_join_code('44444444-0000-0000-0000-000000000001') c));
select pg_temp.expect_rows('GV xoá HS khỏi lớp',
  'delete from public.class_members where class_id = ''44444444-0000-0000-0000-000000000001'' and student_id = ''11111111-3333-3333-3333-333333333333''', 1);
-- 5 bài nộp từ seed/bước 2 + 3 lượt làm của test bước 5
select pg_temp.expect_count('… bài nộp của HS vẫn còn (không xoá dây chuyền)',
  'select * from public.submissions', 8);
select pg_temp.expect_rows('GV xoá mềm lớp',
  'update public.classes set deleted_at = now() where id = ''44444444-0000-0000-0000-000000000001''', 1);
select pg_temp.as_admin();

select pg_temp.login('22222222-0000-0000-0000-000000000001');
select pg_temp.expect_count('Lớp đã xoá mềm: HS không còn thấy', 'select * from public.classes', 0);
select pg_temp.expect_count('… và không thấy bài tập của lớp đó', 'select * from public.assignments', 0);
select pg_temp.expect('Mã lớp cũ hết hiệu lực',
  public.join_class('TOAN10') ->> 'status' = 'not_found');
select pg_temp.as_admin();

select pg_temp.login('11111111-2222-2222-2222-222222222222');
select pg_temp.expect_error('GV khác không tạo lại mã lớp người khác',
  'select public.regenerate_join_code(''44444444-0000-0000-0000-000000000001'')');
select pg_temp.as_admin();

do $$ begin raise notice '=== TẤT CẢ TEST RLS ĐỀU PASS ==='; end $$;

rollback;
