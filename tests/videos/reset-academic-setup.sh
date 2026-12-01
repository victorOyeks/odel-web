#!/bin/bash
# Puts the demo university (wesley-demo only) back to "no academic setup yet" before a take of video 2: no session, structure,
# courses, centres, staffing, grading or registration rules. Only rows of wesley-demo are deleted; nothing else is touched.
# Use only before students, payments or teaching exist (videos 2 and 3). Dev database only; the credentials stay on the dev server.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table demo on commit drop as select id from tenant.tenants where slug = 'wesley-demo';
delete from registration.unit_rules where tenant_id in (select id from demo);
delete from registration.semester_settings where tenant_id in (select id from demo);
delete from registration.settings where tenant_id in (select id from demo);
delete from academic.staff_assignments where tenant_id in (select id from demo);
delete from academic.grading_rules where tenant_id in (select id from demo);
delete from academic.course_programmes where tenant_id in (select id from demo);
delete from academic.courses where tenant_id in (select id from demo);
delete from academic.rooms where tenant_id in (select id from demo);
delete from academic.centres where tenant_id in (select id from demo);
delete from academic.programmes where tenant_id in (select id from demo);
delete from academic.departments where tenant_id in (select id from demo);
delete from academic.faculties where tenant_id in (select id from demo);
delete from academic.imports where tenant_id in (select id from demo);
delete from academic.promotions where tenant_id in (select id from demo);
delete from academic.semesters where tenant_id in (select id from demo);
delete from academic.sessions where tenant_id in (select id from demo);
select 'reset: academic setup of ' || count(*) || ' university' from demo;
commit;
SQL
