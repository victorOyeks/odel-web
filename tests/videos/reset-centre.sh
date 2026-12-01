#!/bin/bash
# Before a retake of video 7 on the demo university (wesley-demo only): removes the in-person sessions (with their check-ins
# and registers), the coordinator's messages and the room bookings. Computers are left as they are (the video puts A-07 back).
# Dev database only; the credentials stay on the dev server.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table demo on commit drop as select id from tenant.tenants where slug = 'wesley-demo';
delete from centre.session_students where tenant_id in (select id from demo);
delete from centre.attendance_corrections where tenant_id in (select id from demo);
delete from centre.offline_batches where tenant_id in (select id from demo);
delete from centre.check_in_refusals where tenant_id in (select id from demo);
delete from centre.room_bookings where tenant_id in (select id from demo);
delete from centre.sessions where tenant_id in (select id from demo);
delete from centre.message_recipients where tenant_id in (select id from demo);
delete from centre.messages where tenant_id in (select id from demo);
select 'reset: in-person sessions and messages of wesley-demo';
commit;
SQL
