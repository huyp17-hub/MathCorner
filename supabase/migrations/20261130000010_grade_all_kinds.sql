-- =====================================================================
-- Migration 0010: cập nhật get_quiz / get_quiz_review / grade_question
-- để hỗ trợ đầy đủ 4 loại câu (MC, TF, SA, drag_drop).
-- Dùng private schema helpers (norm_answer, is_class_teacher).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Chấm một câu hỏi → trả về điểm đạt được (numeric)
-- ---------------------------------------------------------------------
create or replace function public.grade_question(
  p_question_id uuid,
  p_selected    uuid[],
  p_tf          jsonb,
  p_text        text
)
returns numeric
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_kind   public.question_kind;
  v_points numeric;
  v_total  int;
  v_correct int;
  r        record;
  v_mc_ok  boolean;
begin
  select kind, points into v_kind, v_points
  from public.questions where id = p_question_id;
  if not found then return 0; end if;

  -- MC: all-or-nothing
  if v_kind = 'multiple_choice' then
    select coalesce(
      (select array_agg(c.id order by c.id) from public.choices c where c.question_id = p_question_id and c.is_correct)
      = (select array_agg(x order by x) from (select distinct unnest(p_selected) as x) t),
      false
    ) into v_mc_ok;
    return case when v_mc_ok then v_points else 0 end;
  end if;

  -- TF: THPT scale (4 ý) or linear
  if v_kind = 'true_false' then
    if p_tf is null or p_tf = '{}'::jsonb then return 0; end if;
    select count(*) into v_total from public.choices where question_id = p_question_id;
    if v_total = 0 then return 0; end if;
    v_correct := 0;
    for r in select id, is_correct from public.choices where question_id = p_question_id loop
      if jsonb_typeof(p_tf -> r.id::text) = 'boolean'
         and (p_tf ->> r.id::text)::boolean is not distinct from r.is_correct then
        v_correct := v_correct + 1;
      end if;
    end loop;
    if v_total = 4 then
      return case v_correct
        when 4 then v_points
        when 3 then round(v_points * 0.5,  2)
        when 2 then round(v_points * 0.25, 2)
        when 1 then round(v_points * 0.1,  2)
        else 0
      end;
    else
      return round(v_points * v_correct::numeric / v_total, 2);
    end if;
  end if;

  -- SA: compare with accepted answers
  if v_kind = 'short_answer' then
    if p_text is null or btrim(p_text) = '' then return 0; end if;
    if exists (
      select 1 from public.question_answer_keys k
      where k.question_id = p_question_id
        and private.norm_answer(k.answer) = private.norm_answer(p_text)
    ) then
      return v_points;
    end if;
    return 0;
  end if;

  -- Drag drop: all-or-nothing
  if v_kind = 'drag_drop' then
    select coalesce(
      (select array_agg(c.id order by c.id) from public.choices c where c.question_id = p_question_id and c.is_correct)
      = (select array_agg(x order by x) from (select distinct unnest(p_selected) as x) t),
      false
    ) into v_mc_ok;
    return case when v_mc_ok then v_points else 0 end;
  end if;

  return 0;
end;
$$;

revoke execute on function public.grade_question(uuid, uuid[], jsonb, text)
  from public, anon;
grant execute on function public.grade_question(uuid, uuid[], jsonb, text)
  to authenticated;

-- ---------------------------------------------------------------------
-- 2. grade_quiz_submission: chấm từng câu + ghi answers.points_awarded
-- ---------------------------------------------------------------------
create or replace function public.grade_quiz_submission(p_submission_id uuid)
returns numeric
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_total numeric := 0;
  v_pts   numeric;
  r       record;
begin
  for r in
    select q.id as question_id,
           ans.id as answer_id,
           ans.selected_choice_ids,
           ans.tf_answers,
           ans.text_answer
    from public.submissions s
    join public.questions q  on q.assignment_id = s.assignment_id
    left join public.answers ans
      on ans.submission_id = s.id and ans.question_id = q.id
    where s.id = p_submission_id
  loop
    v_pts := public.grade_question(
      r.question_id, r.selected_choice_ids, r.tf_answers, r.text_answer
    );
    v_total := v_total + v_pts;
    if r.answer_id is not null then
      update public.answers set points_awarded = v_pts
      where id = r.answer_id;
    end if;
  end loop;
  return v_total;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. get_quiz: trả đủ kind, tf_answers, text_answer cho mọi loại câu
-- ---------------------------------------------------------------------
create or replace function public.get_quiz(p_submission_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.submissions;
  a public.assignments;
  v_uid uuid := auth.uid();
  v_deadline timestamptz;
begin
  select * into s from public.submissions where id = p_submission_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if s.student_id is distinct from v_uid
     and not private.is_class_teacher((select class_id from public.assignments where id = s.assignment_id)) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  select * into a from public.assignments where id = s.assignment_id;
  if a.type <> 'quiz' then
    raise exception 'not_quiz' using errcode = 'P0001';
  end if;

  v_deadline := least(
    case when a.time_limit_minutes is not null
         then s.started_at + make_interval(mins => a.time_limit_minutes, secs => coalesce(s.paused_seconds, 0))
    end,
    case when not a.allow_late then a.due_at end
  );

  return jsonb_build_object(
    'submission_id', s.id,
    'assignment_id', a.id,
    'title',         a.title,
    'shuffle',       a.shuffle,
    'time_limit_minutes', a.time_limit_minutes,
    'started_at',    s.started_at,
    'status',        s.status,
    'deadline',      v_deadline,
    'questions',     coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id',       q.id,
          'kind',     q.kind,
          'content',  q.content,
          'points',   q.points,
          'multiple_correct', q.multiple_correct,
          'selected_choice_ids',
              coalesce(to_jsonb(ans.selected_choice_ids), '[]'::jsonb),
          'tf_answers',  ans.tf_answers,
          'text_answer', ans.text_answer,
          'choices', coalesce((
            select jsonb_agg(
              jsonb_build_object('id', c.id, 'content', c.content)
              order by c.order_index, c.id
            )
            from public.choices c where c.question_id = q.id
          ), '[]'::jsonb)
        ) order by q.order_index, q.id
      )
      from public.questions q
      left join public.answers ans
        on ans.submission_id = s.id and ans.question_id = q.id
      where q.assignment_id = a.id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 4. get_quiz_review: thêm kind, tf_answers, text_answer,
--    points_awarded, explanation, accepted_answers
-- ---------------------------------------------------------------------
create or replace function public.get_quiz_review(p_submission_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.submissions;
  a public.assignments;
  v_teacher boolean;
  v_reveal  boolean;
  v_max_score numeric;
begin
  select * into s from public.submissions where id = p_submission_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  select * into a from public.assignments where id = s.assignment_id;

  v_teacher := private.is_class_teacher(a.class_id);
  if s.student_id is distinct from auth.uid() and not v_teacher then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if s.status = 'in_progress' then
    raise exception 'not_submitted' using errcode = 'P0001';
  end if;

  v_reveal := v_teacher
    or a.show_answers = 'after_submit'
    or (a.show_answers = 'after_due' and now() > a.due_at);

  v_max_score := coalesce(s.max_score,
    (select sum(q.points) from public.questions q where q.assignment_id = a.id));

  return jsonb_build_object(
    'submission_id', s.id,
    'attempt_no',    s.attempt_no,
    'score',         s.score,
    'max_score',     v_max_score,
    'status',        s.status,
    'submitted_at',  s.submitted_at,
    'reveal',        v_reveal,
    'show_answers',  a.show_answers,
    'due_at',        a.due_at,
    'questions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id',       q.id,
          'kind',     q.kind,
          'order_index', q.order_index,
          'content',  q.content,
          'points',   q.points,
          'points_awarded', ans.points_awarded,
          'multiple_correct', q.multiple_correct,
          'selected_choice_ids',
              coalesce(to_jsonb(ans.selected_choice_ids), '[]'::jsonb),
          'tf_answers',  ans.tf_answers,
          'text_answer', ans.text_answer,
          'correct', case
            when not v_reveal then null
            when ans.points_awarded is not null then ans.points_awarded > 0
            when ans.id is null then false
            else (select array_agg(c2.id order by c2.id) from public.choices c2 where c2.question_id = q.id and c2.is_correct)
                 = (select array_agg(x order by x) from (select distinct unnest(ans.selected_choice_ids) as x) t)
          end,
          'explanation', case when v_reveal then (
            select sol.explanation
            from public.question_solutions sol
            where sol.question_id = q.id limit 1
          ) end,
          'accepted_answers', case when v_reveal then coalesce((
            select jsonb_agg(k.answer)
            from public.question_answer_keys k
            where k.question_id = q.id
          ), '[]'::jsonb) else '[]'::jsonb end,
          'choices', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id',      c.id,
                'content', c.content,
                'is_correct', case when v_reveal then c.is_correct end
              ) order by c.order_index, c.id
            )
            from public.choices c where c.question_id = q.id
          ), '[]'::jsonb)
        ) order by q.order_index, q.id
      )
      from public.questions q
      left join public.answers ans
        on ans.submission_id = s.id and ans.question_id = q.id
      where q.assignment_id = a.id
    ), '[]'::jsonb)
  );
end;
$$;
