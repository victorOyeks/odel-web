#!/bin/bash
# Before a retake of video 9 on the demo university (wesley-demo only): removes the exams, the question bank, the timetable, seats,
# hall computers and every CBT attempt, their bell messages, and the exam scores on the still-draft score sheets
# (cbt-service's clock is set back to real time by the take itself.) Dev database only; the credentials stay on the dev server.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table demo on commit drop as select id from tenant.tenants where slug = 'wesley-demo';
delete from cbt.removed_computer_changes where tenant_id in (select id from demo);
delete from cbt.computer_removals where tenant_id in (select id from demo);
delete from cbt.answer_events where tenant_id in (select id from demo);
delete from cbt.answers where tenant_id in (select id from demo);
delete from cbt.flags where tenant_id in (select id from demo);
delete from cbt.incidents where tenant_id in (select id from demo);
delete from cbt.attempts where tenant_id in (select id from demo);
delete from cbt.candidates where tenant_id in (select id from demo);
delete from cbt.hall_computers where tenant_id in (select id from demo);
delete from cbt.hall_setup_codes where tenant_id in (select id from demo);
delete from cbt.room_checks where tenant_id in (select id from demo);
delete from cbt.room_setups where tenant_id in (select id from demo);
delete from cbt.seat_faults where tenant_id in (select id from demo);
delete from cbt.sittings where tenant_id in (select id from demo);
delete from cbt.slots where tenant_id in (select id from demo);
delete from exam.theory_answers where tenant_id in (select id from demo);
delete from exam.results where tenant_id in (select id from demo);
delete from exam.submissions where tenant_id in (select id from demo);
delete from exam.score_batches where tenant_id in (select id from demo);
delete from exam.proctor_snapshots where tenant_id in (select id from demo);
delete from exam.proctor_events where tenant_id in (select id from demo);
delete from exam.online_sittings where tenant_id in (select id from demo);
delete from exam.papers where tenant_id in (select id from demo);
delete from exam.exam_pool where tenant_id in (select id from demo);
delete from exam.exams where tenant_id in (select id from demo);
delete from exam.question_imports where tenant_id in (select id from demo);
delete from exam.questions where tenant_id in (select id from demo);
delete from exam.bank_topics where tenant_id in (select id from demo);
delete from exam.banks where tenant_id in (select id from demo);
delete from notification.notifications where tenant_id in (select id from demo) and (type like 'exam.%' or type like 'cbt.%');
update results.sheet_rows set exam = null, exam_max = null, exam_source = 'NONE', exam_status = 'NONE', total = null, grade = null, point = null
  where sheet_id in (select id from results.sheets where tenant_id in (select id from demo) and status = 'DRAFT');
select 'reset: exams of wesley-demo';
commit;
SQL
