create or replace function public.common_classes(p_other uuid)
returns table(id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name
  from public.classes c
  where (
    exists (select 1 from public.class_members cm where cm.class_id = c.id and cm.student_id = auth.uid())
    and exists (select 1 from public.class_members cm where cm.class_id = c.id and cm.student_id = p_other)
  ) or (
    c.teacher_id = auth.uid()
    and exists (select 1 from public.class_members cm where cm.class_id = c.id and cm.student_id = p_other)
  ) or (
    c.teacher_id = p_other
    and exists (select 1 from public.class_members cm where cm.class_id = c.id and cm.student_id = auth.uid())
  )
  order by c.name
$$;
