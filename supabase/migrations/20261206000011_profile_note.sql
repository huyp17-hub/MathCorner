-- Add Instagram-style note to profiles (short text shown on avatar)
alter table public.profiles add column if not exists note text default null;
alter table public.profiles add constraint profiles_note_max_len check (char_length(note) <= 60);
