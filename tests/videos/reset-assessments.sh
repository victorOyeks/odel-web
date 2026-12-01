#!/bin/bash
# Before a retake of video 8 on the demo university (wesley-demo only): removes the quizzes, assignments, attempts and handed-in
# work, the question bank (the take adds its three questions again), their bell messages, and the coursework sent to the CSC 201 score sheet while it is still a
# draft. Dev database only; the credentials stay on the dev server.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table demo on commit drop as select id from tenant.tenants where slug = 'wesley-demo';
delete from assessment.attempt_answers where tenant_id in (select id from demo);
delete from assessment.attempts where tenant_id in (select id from demo);
delete from assessment.extra_attempts where tenant_id in (select id from demo);
delete from assessment.extensions where tenant_id in (select id from demo);
delete from assessment.submission_marks where tenant_id in (select id from demo);
delete from assessment.submission_shingles where tenant_id in (select id from demo);
delete from assessment.submission_sources where tenant_id in (select id from demo);
delete from assessment.submission_texts where tenant_id in (select id from demo);
delete from assessment.submissions where tenant_id in (select id from demo);
delete from assessment.coursework_sent where tenant_id in (select id from demo);
delete from assessment.quiz_questions where tenant_id in (select id from demo);
delete from assessment.rubric_levels where tenant_id in (select id from demo);
delete from assessment.rubric_criteria where tenant_id in (select id from demo);
delete from assessment.assessments where tenant_id in (select id from demo);
delete from assessment.questions where tenant_id in (select id from demo);
delete from notification.notifications where tenant_id in (select id from demo) and type like 'assessment.%';
update results.sheet_rows set ca = null, total = null, grade = null, point = null
  where sheet_id in (select id from results.sheets where tenant_id in (select id from demo) and course_code = 'CSC 201' and status = 'DRAFT');
update results.sheets set ca_source = 'TYPED'
  where tenant_id in (select id from demo) and course_code = 'CSC 201' and status = 'DRAFT';
select 'reset: assessments of wesley-demo';
commit;
SQL
