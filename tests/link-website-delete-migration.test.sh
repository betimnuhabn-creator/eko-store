#!/usr/bin/env bash
# Verifies 20261231000000_link_website_delete.sql the way the SQL Editor runs it, on the LOCAL stack only.
set -euo pipefail
cd "$(dirname "$0")/.."
export PGPASSWORD=postgres PGOPTIONS='-c client_min_messages=warning'
PSQL=(psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -X -q -v ON_ERROR_STOP=1)
MIG=supabase/migrations/20261231000000_link_website_delete.sql
pass=0; fail=0
q() { "${PSQL[@]}" -tA -c "$1"; }
ok() { echo "  ✔ $1"; pass=$((pass+1)); }
bad() { echo "  ✖ $1"; fail=$((fail+1)); }
expect() { local got; got=$(q "$2" 2>&1 | tr -d '\n') || true; [[ "$got" == "$3" ]] && ok "$1" || bad "$1 — expected [$3] got [$got]"; }
run_editor() { "${PSQL[@]}" -c "$(cat "$1")" >/dev/null; }
w=$(mktemp -d); mkdir -p "$w/supabase/migrations"; cp supabase/config.toml "$w/supabase/"
npx supabase db reset --workdir "$w" >/dev/null 2>&1; rm -rf "$w"
echo "A. Without the earlier migrations the script refuses"
for f in supabase/migrations/2026110500*.sql; do run_editor "$f"; done
if run_editor "$MIG" 2>/dev/null; then bad "ran too early"; else ok "refused, nothing changed"; fi
echo "B. All earlier migrations + data"
for f in $(ls supabase/migrations/*.sql | grep -v 2026110500 | grep -v 20261231000000); do run_editor "$f"; done
U=00000000-0000-0000-0000-00000000000
q "insert into auth.users (id,email,aud,role,raw_user_meta_data) values ('${U}1','admin@x.com','authenticated','authenticated','{}'), ('${U}2','k@x.com','authenticated','authenticated','{}');
update public.profiles set role='admin' where id='${U}1';
insert into public.account_deletion_audit (deleted_user_id, via, orders_kept) values ('${U}9','self',0);
insert into public.orders (customer_id, status, total) values ('${U}2','new',5);" >/dev/null
echo "C. Migration twice"
run_editor "$MIG" && ok "run 1" || bad "run 1"
run_editor "$MIG" && ok "run 2 (idempotent)" || bad "run 2"
expect "old audit rows kept" "select count(*) from public.account_deletion_audit" "1"
expect "service role only" "select has_function_privilege('authenticated','public.link_delete_account(uuid)','execute')::text||has_function_privilege('service_role','public.link_delete_account(uuid)','execute')::text" "falsetrue"
echo "D. Behaviour"
expect "administrators refused" "select public.link_delete_account('${U}1')" "ERROR:  TARGET_IS_ADMINCONTEXT:  PL/pgSQL function public.link_delete_account(uuid) line 10 at RAISE"
q "select public.link_delete_account('${U}2')" >/dev/null
expect "customer deleted, audit 'website'" "select (select count(*) from auth.users where id='${U}2')||'/'||(select via from public.account_deletion_audit where deleted_user_id='${U}2')" "0/website"
expect "order kept, unlinked" "select count(*) from public.orders where customer_id is null and total=5" "1"
echo "E. Back to the normal local database"
npx supabase db reset >/dev/null 2>&1 && ok "reset" || bad "reset failed"
echo; echo "$pass passed, $fail failed"; [[ $fail -eq 0 ]]
