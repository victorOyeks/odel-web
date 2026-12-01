#!/bin/bash
# Before a retake of video 6 on the demo university (wesley-demo only): removes the course content (weeks, items, progress),
# and every live class (video 6 schedules its welcome class again and waits for it to end). Dev database only.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table demo on commit drop as select id from tenant.tenants where slug = 'wesley-demo';
delete from content.item_progress where tenant_id in (select id from demo);
delete from content.items where tenant_id in (select id from demo);
delete from content.weeks where tenant_id in (select id from demo);
delete from live.attendance where tenant_id in (select id from demo);
delete from live.participants where tenant_id in (select id from demo);
delete from live.classes where tenant_id in (select id from demo);
delete from live.series where tenant_id in (select id from demo);
select 'reset: content and live classes of wesley-demo';
commit;
SQL
