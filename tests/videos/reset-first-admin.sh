#!/bin/bash
# Puts the demo university's first admin (Ngozi Adebayo, n.adebayo@wesleyuni.edu.ng on wesley-demo) back to "never signed in"
# before a take of video 1: two-step not set up, no backup codes, no trusted browser, her welcome bell item unread.
# Only her account on wesley-demo is changed. Dev database only; the credentials stay on the dev server.
ssh -i ~/.ssh/odel-test-vps -o ConnectTimeout=15 -o BatchMode=yes devoyeks@76.13.43.243 \
  'set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -' <<'SQL'
begin;
create temp table admin_account on commit drop as
  select u.id as user_id, u.tenant_id from identity.users u join tenant.tenants t on t.id = u.tenant_id
  where t.slug = 'wesley-demo' and u.email = 'n.adebayo@wesleyuni.edu.ng';
delete from identity.mfa_backup_codes where user_id in (select user_id from admin_account);
delete from identity.trusted_devices where user_id in (select user_id from admin_account);
update identity.users set mfa_secret_enc = null, mfa_enabled_at = null where id in (select user_id from admin_account);
update notification.notifications set read_at = null
  where (user_id, tenant_id) in (select user_id, tenant_id from admin_account) and title = 'Welcome to the staff portal';
select 'reset: ' || count(*) || ' account' from admin_account;
commit;
SQL
