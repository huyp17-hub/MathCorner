-- Allow classmates (students in the same class) to see each other's profiles.
-- This fixes the "Ẩn danh" bug in class chat where students can't read each other's names.

create or replace function private.can_view_profile(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_id = auth.uid()
    or private.is_teacher_of_student(p_id)
    or private.is_parent_of(p_id)
    or exists (
      select 1 from public.parent_links pl
      where pl.parent_id = p_id and private.is_teacher_of_student(pl.student_id)
    )
    or exists (
      select 1 from public.classes c
      where c.teacher_id = p_id
        and (private.is_class_member(c.id) or private.is_parent_in_class(c.id))
    )
    -- NEW: classmates can see each other
    or exists (
      select 1 from public.class_members cm1
      join public.class_members cm2 on cm1.class_id = cm2.class_id
      where cm1.student_id = auth.uid() and cm2.student_id = p_id
    )
$$;
