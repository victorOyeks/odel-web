#!/bin/bash
# Before a retake of video 4 on the demo university (wesley-demo only): removes the imported students, their accounts and the
# welcome sends, so the import can be filmed again. Use only before any student has paid or registered (video 5).
# Dev database only; the credentials stay on the dev server.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table demo on commit drop as select id from tenant.tenants where slug = 'wesley-demo';
create temp table gone on commit drop as select id from identity.users where tenant_id in (select id from demo) and matric_number is not null;
delete from identity.trusted_devices where user_id in (select id from gone);
delete from identity.role_assignments where user_id in (select id from gone);
delete from identity.users where id in (select id from gone);
delete from student.welcome_deliveries where tenant_id in (select id from demo);
delete from student.welcome_sends where tenant_id in (select id from demo);
delete from student.import_problems where tenant_id in (select id from demo);
delete from student.imports where tenant_id in (select id from demo);
delete from student.profile_changes where tenant_id in (select id from demo);
delete from student.profile_requests where tenant_id in (select id from demo);
delete from student.student_status_history where tenant_id in (select id from demo);
delete from student.centre_moves where tenant_id in (select id from demo);
delete from student.students where tenant_id in (select id from demo);
select 'reset: ' || count(*) || ' student accounts removed' from gone;
commit;
SQL
