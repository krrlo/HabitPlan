-- Supabase 대시보드 > SQL Editor 에서 이 파일 전체를 붙여넣고 Run 하세요. (한 번만)

-- 점수 기록표
create table if not exists public.scores (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  game       text not null,
  score      int  not null check (score between 0 and 10000000),
  nickname   text not null check (char_length(nickname) between 1 and 20),
  created_at timestamptz not null default now()
);
create index if not exists scores_game_score_idx on public.scores (game, score desc);

-- 보안(RLS): 누구나 읽을 수 있고, 로그인한 사람은 자기 이름으로만 기록할 수 있어요.
alter table public.scores enable row level security;

drop policy if exists "scores are readable by everyone" on public.scores;
create policy "scores are readable by everyone"
  on public.scores for select using (true);

drop policy if exists "users insert their own scores" on public.scores;
create policy "users insert their own scores"
  on public.scores for insert to authenticated
  with check (user_id = auth.uid());

-- 랭킹: 게임별로 사용자 한 명당 최고 점수만
create or replace view public.leaderboard as
  select distinct on (game, user_id) game, user_id, nickname, score, created_at
  from public.scores
  order by game, user_id, score desc, created_at asc;

grant select on public.leaderboard to anon, authenticated;
grant select on public.scores to anon, authenticated;
grant insert on public.scores to authenticated;
