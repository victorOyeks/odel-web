#!/bin/bash
# Before a retake of video 11 on the demo university (wesley-demo only): removes the tickets, forum threads and posts, the
# "was this helpful" votes and recorded searches, the students' notification settings and the support bell messages. The help
# articles stay. Dev database only; the credentials stay on the dev server.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table demo on commit drop as select id from tenant.tenants where slug = 'wesley-demo';
delete from support.ticket_attachments where tenant_id in (select id from demo);
delete from support.ticket_events where tenant_id in (select id from demo);
delete from support.ticket_messages where tenant_id in (select id from demo);
delete from support.tickets where tenant_id in (select id from demo);
delete from support.forum_reports where tenant_id in (select id from demo);
delete from support.forum_moderation where tenant_id in (select id from demo);
delete from support.forum_follows where tenant_id in (select id from demo);
delete from support.forum_posts where tenant_id in (select id from demo);
delete from support.forum_threads where tenant_id in (select id from demo);
delete from support.article_votes where tenant_id in (select id from demo);
delete from support.help_searches where tenant_id in (select id from demo);
delete from notification.notification_preferences where tenant_id in (select id from demo);
delete from notification.notifications where tenant_id in (select id from demo) and (type like 'support.%' or type like 'forum.%');
select 'reset: tickets, forum posts, votes and notification settings of wesley-demo';
commit;
SQL
