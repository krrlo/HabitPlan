-- 랭킹에서 사용자 정보 보기 + 친구 추가 기능을 켜는 SQL.
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요. (한 번만, supabase.sql 다음에)

-- 1) 공개 프로필: 닉네임, 캐릭터 모습, 능력 유형 요약. 누구나 볼 수 있고 본인만 고칠 수 있어요.
create table if not exists public.profiles (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nickname   text not null check (char_length(nickname) between 1 and 20),
  look       jsonb not null default '{}'::jsonb,
  summary    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "profiles are readable by everyone" on public.profiles;
create policy "profiles are readable by everyone" on public.profiles for select using (true);

drop policy if exists "users insert their own profile" on public.profiles;
create policy "users insert their own profile" on public.profiles for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "users update their own profile" on public.profiles;
create policy "users update their own profile" on public.profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;

-- 2) 친구: 내가 추가한 사람 목록. 서로 추가하면 "서로 친구".
create table if not exists public.friends (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  friend_id  uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
alter table public.friends enable row level security;

-- 내가 추가한 친구, 나를 추가한 사람만 볼 수 있어요
drop policy if exists "users see their friend rows" on public.friends;
create policy "users see their friend rows" on public.friends for select to authenticated using (user_id = auth.uid() or friend_id = auth.uid());

drop policy if exists "users add their own friends" on public.friends;
create policy "users add their own friends" on public.friends for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "users remove their own friends" on public.friends;
create policy "users remove their own friends" on public.friends for delete to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.friends to authenticated;
