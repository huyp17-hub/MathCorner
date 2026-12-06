-- =====================================================================
-- Bước 5: bài tập trắc nghiệm — soạn đề, làm bài có giờ, chấm tự động phía server
-- =====================================================================
-- Quy tắc chấm: mỗi câu được trọn điểm khi tập đáp án chọn TRÙNG KHỚP tập đáp án đúng
-- (câu nhiều đáp án đúng: chọn thiếu hoặc thừa đều 0 điểm). Không có điểm âm.
-- Nhiều lượt làm: điểm của bài = điểm cao nhất (tính ở frontend / bảng điểm).
-- =====================================================================

-- Điểm tối đa của bài. Trắc nghiệm: tự tính = tổng điểm các câu. Tự luận: giáo viên đặt.
alter table public.assignments
  add column max_score numeric(7, 2) not null default 10 check (max_score > 0);

-- ---------------------------------------------------------------------
-- Helper
-- ---------------------------------------------------------------------
create function public.assignment_has_submissions(p_assignment_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.submissions where assignment_id = p_assignment_id) $$;

-- Học sinh hiện tại đã bắt đầu làm bài này (có ít nhất một lượt)
create function public.has_started_assignment(p_assignment_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.submissions
    where assignment_id = p_assignment_id and student_id = auth.uid()
  )
$$;

create function public.question_assignment(p_question_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$ select assignment_id from public.questions where id = p_question_id $$;

-- ---------------------------------------------------------------------
-- Siết quyền đọc đề: học sinh chỉ đọc câu hỏi / đáp án SAU KHI đã bắt đầu làm bài
-- (tránh xem trước đề rồi mới bấm giờ). Đề bị khoá sửa khi đã có học sinh làm.
-- ---------------------------------------------------------------------
drop policy questions_select on public.questions;
drop policy questions_insert on public.questions;
drop policy questions_update on public.questions;
drop policy questions_delete on public.questions;

create policy questions_select on public.questions
  for select to authenticated
  using (
    public.can_teach_assignment(assignment_id)
    or (public.can_student_see_assignment(assignment_id) and public.has_started_assignment(assignment_id))
  );

create policy questions_insert on public.questions
  for insert to authenticated
  with check (public.can_teach_assignment(assignment_id) and not public.assignment_has_submissions(assignment_id));

create policy questions_update on public.questions
  for update to authenticated
  using (public.can_teach_assignment(assignment_id) and not public.assignment_has_submissions(assignment_id))
  with check (public.can_teach_assignment(assignment_id) and not public.assignment_has_submissions(assignment_id));

create policy questions_delete on public.questions
  for delete to authenticated
  using (public.can_teach_assignment(assignment_id) and not public.assignment_has_submissions(assignment_id));

drop policy choices_teacher_all on public.choices;

create policy choices_select on public.choices
  for select to authenticated
  using (public.can_teach_question(question_id));

create policy choices_insert on public.choices
  for insert to authenticated
  with check (
    public.can_teach_question(question_id)
    and not public.assignment_has_submissions(public.question_assignment(question_id))
  );

create policy choices_update on public.choices
  for update to authenticated
  using (
    public.can_teach_question(question_id)
    and not public.assignment_has_submissions(public.question_assignment(question_id))
  )
  with check (
    public.can_teach_question(question_id)
    and not public.assignment_has_submissions(public.question_assignment(question_id))
  );

create policy choices_delete on public.choices
  for delete to authenticated
  using (
    public.can_teach_question(question_id)
    and not public.assignment_has_submissions(public.question_assignment(question_id))
  );

create or replace view public.choices_public
with (security_invoker = false)
as
select c.id, c.question_id, c.order_index, c.content
from public.choices c
join public.questions q on q.id = c.question_id
where public.can_teach_assignment(q.assignment_id)
   or (public.can_student_see_assignment(q.assignment_id) and public.has_started_assignment(q.assignment_id));

-- ---------------------------------------------------------------------
-- Bảo vệ bài tập: không đổi loại bài khi đã có câu hỏi / bài nộp;
-- max_score của trắc nghiệm luôn = tổng điểm câu hỏi.
-- ---------------------------------------------------------------------
create function public.guard_assignment_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_total numeric;
begin
  if tg_op = 'UPDATE' and new.type is distinct from old.type
     and (exists (select 1 from public.questions where assignment_id = old.id)
          or exists (select 1 from public.submissions where assignment_id = old.id)) then
    raise exception 'type_locked' using errcode = 'P0001', hint = 'Không thể đổi loại bài khi đã có câu hỏi hoặc bài nộp';
  end if;
  if tg_op = 'UPDATE' and new.class_id is distinct from old.class_id
     and exists (select 1 from public.submissions where assignment_id = old.id) then
    raise exception 'class_locked' using errcode = 'P0001', hint = 'Không thể chuyển bài đã có bài nộp sang lớp khác';
  end if;
  if new.type = 'quiz' and tg_op = 'UPDATE' then
    select sum(points) into v_total from public.questions where assignment_id = new.id;
    if v_total > 0 then
      new.max_score := v_total;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_assignment_write() from public, anon, authenticated;

create trigger assignments_guard_write
  before insert or update on public.assignments
  for each row execute function public.guard_assignment_write();

-- ---------------------------------------------------------------------
-- Chấm điểm
-- ---------------------------------------------------------------------

-- Một câu đúng khi tập đáp án chọn = tập đáp án đúng
create function public.answer_is_correct(p_question_id uuid, p_selected uuid[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select array_agg(id order by id) from public.choices where question_id = p_question_id and is_correct)
    = (select array_agg(distinct x order by x) from unnest(p_selected) as x),
    false
  )
$$;

create function public.grade_quiz_submission(p_submission_id uuid)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(q.points) filter (where public.answer_is_correct(q.id, a.selected_choice_ids)), 0)
  from public.submissions s
  join public.questions q on q.assignment_id = s.assignment_id
  left join public.answers a on a.submission_id = s.id and a.question_id = q.id
  where s.id = p_submission_id
$$;

-- Hạn chót của một lượt làm: hết giờ làm bài, hoặc hết hạn nộp (nếu không cho nộp muộn).
-- null = không giới hạn.
create function public.quiz_deadline(p_submission_id uuid)
returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select least(
    case when a.time_limit_minutes is not null
         then s.started_at + make_interval(mins => a.time_limit_minutes) end,
    case when not a.allow_late then a.due_at end
  )
  from public.submissions s
  join public.assignments a on a.id = s.assignment_id
  where s.id = p_submission_id
$$;

-- Chốt bài: ghi thời điểm nộp, chấm điểm, đặt trạng thái
create function public.finalize_quiz_submission(p_submission_id uuid, p_submitted_at timestamptz)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.submissions s
  set submitted_at = p_submitted_at,
      score = public.grade_quiz_submission(s.id),
      status = case
        when p_submitted_at > a.due_at + interval '1 minute' then 'late'::public.submission_status
        else 'graded'::public.submission_status
      end
  from public.assignments a
  where s.id = p_submission_id
    and a.id = s.assignment_id
    and s.status = 'in_progress';
end;
$$;

-- Tự nộp các lượt đã hết giờ nhưng bị bỏ dở.
-- Giáo viên: mọi học sinh của bài; học sinh: chỉ lượt của mình. Trả về số lượt đã chốt.
create function public.finalize_expired_submissions(p_assignment_id uuid)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_teacher boolean := public.can_teach_assignment(p_assignment_id);
  r record;
  n int := 0;
begin
  for r in
    select s.id, public.quiz_deadline(s.id) as deadline
    from public.submissions s
    join public.assignments a on a.id = s.assignment_id
    where s.assignment_id = p_assignment_id
      and a.type = 'quiz'
      and s.status = 'in_progress'
      and (v_teacher or s.student_id = auth.uid())
  loop
    if r.deadline is not null and now() > r.deadline + interval '1 minute' then
      perform public.finalize_quiz_submission(r.id, r.deadline);
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC cho học sinh
-- Lỗi trả về bằng message là mã ngắn (frontend dịch sang tiếng Việt):
--   not_found | not_quiz | not_open | closed | no_attempts_left | already_submitted
-- ---------------------------------------------------------------------
create function public.start_quiz(p_assignment_id uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  a public.assignments;
  v_sub public.submissions;
  v_used int;
begin
  if public.current_user_role() is distinct from 'student' then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  select * into a from public.assignments
  where id = p_assignment_id and deleted_at is null and public.is_class_student(class_id);
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if a.type <> 'quiz' then
    raise exception 'not_quiz' using errcode = 'P0001';
  end if;
  if a.open_at > now() then
    raise exception 'not_open' using errcode = 'P0001';
  end if;

  -- Khoá theo học sinh + bài để tránh bấm "Bắt đầu" 2 lần cùng lúc
  perform pg_advisory_xact_lock(hashtext(v_uid::text || p_assignment_id::text));

  perform public.finalize_expired_submissions(p_assignment_id);

  select * into v_sub from public.submissions
  where assignment_id = a.id and student_id = v_uid and status = 'in_progress'
  order by attempt_no desc limit 1;
  if found then
    return jsonb_build_object('submission_id', v_sub.id, 'resumed', true);
  end if;

  if not a.allow_late and now() > a.due_at then
    raise exception 'closed' using errcode = 'P0001';
  end if;

  select count(*) into v_used from public.submissions where assignment_id = a.id and student_id = v_uid;
  if v_used >= a.max_attempts then
    raise exception 'no_attempts_left' using errcode = 'P0001';
  end if;

  insert into public.submissions (assignment_id, student_id, attempt_no, started_at, status)
  values (a.id, v_uid, v_used + 1, now(), 'in_progress')
  returning * into v_sub;

  return jsonb_build_object('submission_id', v_sub.id, 'resumed', false);
end;
$$;

create function public.submit_quiz(p_submission_id uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.submissions;
  v_type public.assignment_type;
  v_deadline timestamptz;
  v_at timestamptz := now();
begin
  select * into s from public.submissions where id = p_submission_id and student_id = auth.uid() for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select type into v_type from public.assignments where id = s.assignment_id;
  if v_type <> 'quiz' then
    raise exception 'not_quiz' using errcode = 'P0001';
  end if;
  if s.status <> 'in_progress' then
    raise exception 'already_submitted' using errcode = 'P0001';
  end if;

  -- Nộp sau khi hết giờ (VD mất mạng): ghi nhận thời điểm hết giờ, chỉ tính câu trả lời đã lưu trước đó
  v_deadline := public.quiz_deadline(s.id);
  if v_deadline is not null and v_at > v_deadline then
    v_at := v_deadline;
  end if;

  perform public.finalize_quiz_submission(s.id, v_at);

  select * into s from public.submissions where id = p_submission_id;
  return jsonb_build_object(
    'score', s.score,
    'status', s.status,
    'max_score', (select max_score from public.assignments where id = s.assignment_id)
  );
end;
$$;

-- Xem lại bài đã nộp. Đáp án đúng chỉ hiện khi show_answers cho phép (giáo viên luôn thấy).
create function public.get_quiz_review(p_submission_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.submissions;
  a public.assignments;
  v_teacher boolean;
  v_reveal boolean;
begin
  select * into s from public.submissions where id = p_submission_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  v_teacher := public.can_teach_assignment(s.assignment_id);
  if s.student_id is distinct from auth.uid() and not v_teacher then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if s.status = 'in_progress' then
    raise exception 'not_submitted' using errcode = 'P0001';
  end if;
  select * into a from public.assignments where id = s.assignment_id;

  v_reveal := v_teacher
    or a.show_answers = 'after_submit'
    or (a.show_answers = 'after_due' and now() > a.due_at);

  return jsonb_build_object(
    'submission_id', s.id,
    'attempt_no', s.attempt_no,
    'score', s.score,
    'max_score', a.max_score,
    'status', s.status,
    'submitted_at', s.submitted_at,
    'reveal', v_reveal,
    'show_answers', a.show_answers,
    'due_at', a.due_at,
    'questions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', q.id,
          'order_index', q.order_index,
          'content', q.content,
          'points', q.points,
          'multiple_correct', q.multiple_correct,
          'selected', coalesce(to_jsonb(ans.selected_choice_ids), '[]'::jsonb),
          'correct', case when v_reveal then public.answer_is_correct(q.id, ans.selected_choice_ids) end,
          'choices', (
            select jsonb_agg(
              jsonb_build_object(
                'id', c.id,
                'content', c.content,
                'is_correct', case when v_reveal then c.is_correct end
              ) order by c.order_index, c.id
            )
            from public.choices c where c.question_id = q.id
          )
        ) order by q.order_index, q.id
      )
      from public.questions q
      left join public.answers ans on ans.submission_id = s.id and ans.question_id = q.id
      where q.assignment_id = a.id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- RPC cho giáo viên: lưu toàn bộ đề trong 1 transaction
-- p_questions: [{ content, points, multiple_correct, choices: [{ content, is_correct }] }]
-- Lỗi: forbidden | not_quiz | quiz_locked | invalid_quiz (hint = mô tả)
-- ---------------------------------------------------------------------
create function public.save_quiz(p_assignment_id uuid, p_questions jsonb)
returns numeric
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a public.assignments;
  q record;
  c record;
  v_qid uuid;
  v_correct int;
  v_nchoices int;
  v_total numeric := 0;
  v_points numeric;
begin
  select * into a from public.assignments where id = p_assignment_id;
  if not found or not public.can_teach_assignment(p_assignment_id) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if a.type <> 'quiz' then
    raise exception 'not_quiz' using errcode = 'P0001';
  end if;
  if public.assignment_has_submissions(p_assignment_id) then
    raise exception 'quiz_locked' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) = 0 then
    raise exception 'invalid_quiz' using errcode = 'P0001', hint = 'Đề cần ít nhất 1 câu hỏi';
  end if;
  if jsonb_array_length(p_questions) > 200 then
    raise exception 'invalid_quiz' using errcode = 'P0001', hint = 'Tối đa 200 câu hỏi';
  end if;

  delete from public.questions where assignment_id = p_assignment_id; -- choices xoá theo (cascade)

  for q in select value as v, ordinality as idx from jsonb_array_elements(p_questions) with ordinality loop
    if coalesce(btrim(q.v ->> 'content'), '') = '' then
      raise exception 'invalid_quiz' using errcode = 'P0001', hint = format('Câu %s chưa có nội dung', q.idx);
    end if;
    v_points := coalesce((q.v ->> 'points')::numeric, 1);
    if v_points < 0 or v_points > 1000 then
      raise exception 'invalid_quiz' using errcode = 'P0001', hint = format('Điểm câu %s không hợp lệ', q.idx);
    end if;
    v_nchoices := coalesce(jsonb_array_length(q.v -> 'choices'), 0);
    if v_nchoices < 2 or v_nchoices > 10 then
      raise exception 'invalid_quiz' using errcode = 'P0001', hint = format('Câu %s cần từ 2 đến 10 đáp án', q.idx);
    end if;
    select count(*) into v_correct from jsonb_array_elements(q.v -> 'choices') x where (x ->> 'is_correct')::boolean;
    if v_correct = 0 then
      raise exception 'invalid_quiz' using errcode = 'P0001', hint = format('Câu %s chưa chọn đáp án đúng', q.idx);
    end if;
    if not coalesce((q.v ->> 'multiple_correct')::boolean, false) and v_correct > 1 then
      raise exception 'invalid_quiz' using errcode = 'P0001', hint = format('Câu %s chỉ được có 1 đáp án đúng', q.idx);
    end if;

    insert into public.questions (assignment_id, order_index, content, points, multiple_correct)
    values (p_assignment_id, q.idx, btrim(q.v ->> 'content'), v_points,
            coalesce((q.v ->> 'multiple_correct')::boolean, false))
    returning id into v_qid;

    for c in select value as v, ordinality as idx from jsonb_array_elements(q.v -> 'choices') with ordinality loop
      if coalesce(btrim(c.v ->> 'content'), '') = '' then
        raise exception 'invalid_quiz' using errcode = 'P0001',
          hint = format('Câu %s có đáp án để trống', q.idx);
      end if;
      insert into public.choices (question_id, order_index, content, is_correct)
      values (v_qid, c.idx, btrim(c.v ->> 'content'), coalesce((c.v ->> 'is_correct')::boolean, false));
    end loop;

    v_total := v_total + v_points;
  end loop;

  if v_total <= 0 then
    raise exception 'invalid_quiz' using errcode = 'P0001', hint = 'Tổng điểm của đề phải lớn hơn 0';
  end if;

  update public.assignments set max_score = v_total where id = p_assignment_id;
  return v_total;
end;
$$;

-- Quyền gọi
revoke execute on function public.answer_is_correct(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.grade_quiz_submission(uuid) from public, anon, authenticated;
revoke execute on function public.quiz_deadline(uuid) from public, anon, authenticated;
revoke execute on function public.finalize_quiz_submission(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.question_assignment(uuid) from public, anon;

revoke execute on function public.start_quiz(uuid) from public, anon;
revoke execute on function public.submit_quiz(uuid) from public, anon;
revoke execute on function public.get_quiz_review(uuid) from public, anon;
revoke execute on function public.save_quiz(uuid, jsonb) from public, anon;
revoke execute on function public.finalize_expired_submissions(uuid) from public, anon;
grant execute on function public.start_quiz(uuid) to authenticated;
grant execute on function public.submit_quiz(uuid) to authenticated;
grant execute on function public.get_quiz_review(uuid) to authenticated;
grant execute on function public.save_quiz(uuid, jsonb) to authenticated;
grant execute on function public.finalize_expired_submissions(uuid) to authenticated;
