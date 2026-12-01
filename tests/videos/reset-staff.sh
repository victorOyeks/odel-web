#!/bin/bash
# Before a retake of video 3 on the demo university (wesley-demo only): removes every staff member except the first admin
# (Ngozi Adebayo) and all staffing, so the invitations and assignments can be filmed again. Use only before students exist.
# Dev database only; the credentials stay on the dev server.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table gone on commit drop as
  select u.id from identity.users u join tenant.tenants t on t.id = u.tenant_id
  where t.slug = 'wesley-demo' and u.matric_number is null and u.email <> 'n.adebayo@wesleyuni.edu.ng';
delete from academic.staff_assignments where tenant_id = (select id from tenant.tenants where slug = 'wesley-demo');
delete from identity.mfa_backup_codes where user_id in (select id from gone);
delete from identity.trusted_devices where user_id in (select id from gone);
delete from identity.support_views where user_id in (select id from gone);
delete from identity.role_assignments where user_id in (select id from gone);
update identity.users set last_role_assignment_id = null where id in (select id from gone);
delete from identity.users where id in (select id from gone);
select 'reset: ' || count(*) || ' staff removed' from gone;
commit;
SQL
