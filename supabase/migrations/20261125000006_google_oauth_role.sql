-- Cho phép người dùng mới (vừa đăng ký qua Google OAuth) tự đặt vai trò
-- trong vòng 5 phút đầu. Trigger handle_new_user mặc định role='student'
-- khi metadata không có trường role (trường hợp OAuth).
create function public.set_initial_role(p_role text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_role not in ('teacher', 'student', 'parent') then
    raise exception 'Invalid role' using errcode = 'P0001';
  end if;

  update public.profiles
  set role = p_role::public.user_role
  where id = auth.uid()
    and created_at > now() - interval '5 minutes';
end;
$$;

revoke execute on function public.set_initial_role(text) from public, anon;
grant execute on function public.set_initial_role(text) to authenticated;
