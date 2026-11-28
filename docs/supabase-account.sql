-- 닉네임 변경 / 회원탈퇴 기능을 켜는 SQL. Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요. (한 번만)
-- 위의 supabase.sql 을 먼저 실행한 뒤에 하세요.

-- 1) 로그인한 사람이 자기 점수 기록의 닉네임만 바꿀 수 있게 (랭킹에 보이는 이름이 같이 바뀜)
drop policy if exists "users update their own scores" on public.scores;
create policy "users update their own scores"
  on public.scores for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.scores from authenticated;
grant update (nickname) on public.scores to authenticated;

-- 2) 회원탈퇴: 로그인한 본인 계정만 지울 수 있는 함수 (점수도 같이 삭제됨)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from public.scores where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
