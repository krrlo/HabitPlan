-- 닉네임을 바꾸면 랭킹에 보이는 이름도 같이 바뀌게 하는 SQL.
-- Supabase 대시보드 > SQL Editor > New query 에 이 파일 전체를 붙여넣고 Run 하세요. (한 번만)
-- 여러 번 실행해도 괜찮아요.

-- 로그인한 본인의 점수 기록에 있는 닉네임을 전부 새 닉네임으로 바꾸는 함수.
-- security definer: 표의 수정 권한을 따로 열지 않아도, 이 함수 안에서 "내 기록"만 바꿀 수 있어요.
create or replace function public.set_my_nickname(new_nick text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  nick text := btrim(coalesce(new_nick, ''));
  n integer;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if char_length(nick) < 1 or char_length(nick) > 20 then
    raise exception 'nickname must be 1-20 characters';
  end if;
  update public.scores set nickname = nick where user_id = auth.uid();
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.set_my_nickname(text) from public, anon;
grant execute on function public.set_my_nickname(text) to authenticated;
