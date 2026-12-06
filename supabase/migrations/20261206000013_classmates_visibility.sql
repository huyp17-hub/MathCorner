drop policy if exists "members: xem" on public.class_members;

create policy "members: xem" on public.class_members for select using (
  private.is_class_teacher(class_id)
  or student_id = auth.uid()
  or private.is_parent_of(student_id)
  or exists (
    select 1 from public.class_members me
    where me.class_id = class_members.class_id
      and me.student_id = auth.uid()
  )
);
