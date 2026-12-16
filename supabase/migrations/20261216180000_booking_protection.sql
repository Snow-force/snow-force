create table public.booking_risk_decisions (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.member_profiles(id) on delete cascade,
  actor_id uuid not null,
  level text not null check (level in ('normal','watch','review','blocked')),
  reason text not null check (length(trim(reason)) between 1 and 300),
  created_at timestamptz not null default clock_timestamp()
);
create index booking_risk_member_idx on public.booking_risk_decisions(member_id,id desc);
alter table public.booking_risk_decisions enable row level security;
revoke all on public.booking_risk_decisions from public,anon,authenticated,service_role;
grant select,insert on public.booking_risk_decisions to service_role;

create view public.booking_risk_current with (security_invoker=true) as
select member_id, (array_agg(level order by id desc))[1] as level,
  jsonb_agg(jsonb_build_object('level',level,'reason',reason,'created_at',created_at,'actor_id',actor_id) order by id desc) as history
from public.booking_risk_decisions group by member_id;
revoke all on public.booking_risk_current from public,anon,authenticated;
grant select on public.booking_risk_current to service_role;

alter table public.registrations drop constraint registrations_attendance_status_check,
  add constraint registrations_attendance_status_check check (attendance_status in ('unmarked','attended','no_show','excused'));
