#!/bin/bash
# Before a retake of video 10 on the demo university (wesley-demo only), as long as nothing is recorded by Senate or published yet:
# puts the CSC 201 score sheet back to a draft (its submit, return and approvals removed from the timeline) and clears the results
# bell messages. The other sheets stay where the take's off-camera part left them. Dev database only.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table demo on commit drop as select id from tenant.tenants where slug = 'wesley-demo';
create temp table sheet on commit drop as
  select id from results.sheets where tenant_id in (select id from demo) and course_code = 'CSC 201' and status in ('SUBMITTED', 'RETURNED', 'DRAFT');
delete from results.sheet_events where sheet_id in (select id from sheet);
update results.sheets set status = 'DRAFT', step = 0, submitted_at = null, approved_at = null where id in (select id from sheet);
update results.sheet_rows set was_at = null, was_ca = null, was_exam = null, was_exam_max = null, was_decision = null, was_total = null, was_grade = null, changed = false
  where sheet_id in (select id from sheet);
delete from notification.notifications where tenant_id in (select id from demo) and type like 'results.%';
select 'reset: CSC 201 score sheet of wesley-demo is a draft again';
commit;
SQL
