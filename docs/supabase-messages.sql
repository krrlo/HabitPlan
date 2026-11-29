-- 친구에게 쪽지 보내기 기능을 켜는 SQL.
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요. (한 번만, supabase-social.sql 다음에)
--
-- 규칙
--  * 쪽지는 "서로 친구"(둘 다 서로를 친구로 추가한 사이)에게만 보낼 수 있어요. 모르는 사람의 스팸·괴롭힘을 막기 위해서예요.
--  * 내가 보냈거나 받은 쪽지만 볼 수 있어요. 남의 쪽지는 절대 안 보여요.
--  * 한 통은 1~200자. 같은 사람은 2초에 한 통, 하루 300통까지만 보낼 수 있어요.
--  * 받은 사람만 '읽음' 표시를 할 수 있고, 보낸 사람·받은 사람 모두 쪽지를 지울 수 있어요.

create table if not exists public.messages (
  id          bigint generated always as identity primary key,
  sender_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 200),
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  check (sender_id <> receiver_id)
);
create index if not exists messages_receiver_idx on public.messages (receiver_id, created_at desc);
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);

alter table public.messages enable row level security;

drop policy if exists "read my messages" on public.messages;
create policy "read my messages" on public.messages for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

-- 서로 친구일 때만 보내기
drop policy if exists "send to mutual friends" on public.messages;
create policy "send to mutual friends" on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (select 1 from public.friends f where f.user_id = auth.uid() and f.friend_id = receiver_id)
    and exists (select 1 from public.friends f where f.user_id = receiver_id and f.friend_id = auth.uid())
  );

-- 받은 사람만 읽음 표시 (read_at 칸만 바꿀 수 있게 아래 grant로 제한)
drop policy if exists "receiver marks read" on public.messages;
create policy "receiver marks read" on public.messages for update to authenticated
  using (receiver_id = auth.uid()) with check (receiver_id = auth.uid());

drop policy if exists "delete my messages" on public.messages;
create policy "delete my messages" on public.messages for delete to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

revoke all on public.messages from anon, authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;

-- 도배 막기: 2초에 한 통, 하루 300통
create or replace function public.guard_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.sender_id := auth.uid();
  new.created_at := now();
  new.read_at := null;
  new.body := btrim(new.body);
  if exists (select 1 from public.messages m where m.sender_id = new.sender_id and m.created_at > now() - interval '2 seconds') then
    raise exception '쪽지를 너무 빨리 보내고 있어요. 잠깐 뒤에 다시 보내주세요.';
  end if;
  if (select count(*) from public.messages m where m.sender_id = new.sender_id and m.created_at > now() - interval '1 day') >= 300 then
    raise exception '오늘 보낼 수 있는 쪽지를 다 썼어요.';
  end if;
  return new;
end $$;

drop trigger if exists guard_message on public.messages;
create trigger guard_message before insert on public.messages
  for each row execute function public.guard_message();
