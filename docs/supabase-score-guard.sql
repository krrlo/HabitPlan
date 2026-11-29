-- 점수 보호 장치 (Supabase 대시보드 > SQL Editor 에서 이 파일 전체를 붙여넣고 Run, 한 번만)
--
-- 이 사이트는 GitHub Pages(정적 사이트)라서 점수를 계산하는 서버가 없어요.
-- 그래서 "브라우저가 보낸 점수"를 완전히 믿을 수는 없고, 여기서는 말이 안 되는 점수와 도배를 서버에서 막아요.
--   1) 게임마다 나올 수 있는 최고 점수를 넘으면 거절
--   2) 같은 사람이 같은 게임에 2초 안에 또 올리면 거절 (스크립트로 마구 올리기 방지)
-- 완벽한 방지는 아니에요. 진짜로 막으려면 게임 기록(입력 순서)을 서버 함수(Edge Function)가 다시 계산해야 해요.

create table if not exists public.score_limits (
  game      text primary key,
  max_score int  not null check (max_score > 0)
);
alter table public.score_limits enable row level security;
drop policy if exists "score limits are readable by everyone" on public.score_limits;
create policy "score limits are readable by everyone" on public.score_limits for select using (true);
grant select on public.score_limits to anon, authenticated;

-- 게임별 최고 점수 (게임 규칙에서 계산한 이론상 최대치보다 조금 여유 있게)
insert into public.score_limits (game, max_score) values
  ('twist', 81000),    -- 삐딱하게 생각하쥬: 30문제 × 문제당 최대 2,700점
  ('escape', 30000),   -- 오늘의 방탈출: 30000 - 시간 감점
  ('stop10', 80000),   -- 딱 10초 멈추쥬: 15라운드 × 최대 4,400 + 목숨 보너스 3,000
  ('order', 130000),   -- 시키는 대로 하쥬: 명령 100개 × 최대 900 + 스테이지 보너스
  ('tower', 200000),   -- 흔들흔들 우주 탑쌓기: 끝없이 쌓는 게임이라 넉넉하게
  ('runaway', 45000),  -- 도망가는 확인 버튼: 신청서 8장 × 최대 4,640
  ('ports', 80000),    -- 포트 외우쥬: 60초 타임어택 (문제당 최대 약 900)
  ('pottery', 300000), -- 우주 도자기 공방: 도자기 한 점 최대 약 3,000 + 고양이 쫓기, 목숨이 남는 동안 계속
  ('office', 2000000) -- 사장실 청소하쥬: 방 하나 최대 약 40,000 (콤보 3배 + 변수 배율), 시말서 3장 전까지 계속
on conflict (game) do update set max_score = excluded.max_score;

create or replace function public.guard_score()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  lim int;
begin
  select max_score into lim from public.score_limits where game = new.game;
  if lim is not null and new.score > lim then
    raise exception 'score too high for %', new.game using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from public.scores
    where user_id = new.user_id and game = new.game and created_at > now() - interval '2 seconds'
  ) then
    raise exception 'too many scores, slow down' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists scores_guard on public.scores;
create trigger scores_guard before insert on public.scores
  for each row execute function public.guard_score();
