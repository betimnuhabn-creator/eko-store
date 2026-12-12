-- =====================================================================
-- EKO Store – a customer deleted on eko-store.com is deleted in the app too
-- File: supabase/migrations/20261231000000_link_website_delete.sql
--
-- * WordPress (snippet "EKO – një llogari…") tells the Edge Function account-link
--   when a customer is deleted there; the LINKED app account (one made from the
--   other) is deleted the same way as "Fshi klientin": push tokens, profile and
--   notifications are removed, orders are kept (unlinked), an audit row is written
--   with via = 'website'.
-- * Administrators are never deleted. Service role only.
-- * One transaction; safe to run more than once; no existing row is changed.
-- =====================================================================

begin;

set local lock_timeout = '10s';

do $$
begin
  if to_regprocedure('public.delete_customer_account(uuid, uuid)') is null
     or to_regprocedure('public.link_user_info(text)') is null then
    raise exception 'Run the account-deletion and account-link migrations first. Nothing was changed.';
  end if;
end $$;

alter table public.account_deletion_audit drop constraint if exists account_deletion_audit_via_check;
alter table public.account_deletion_audit
  add constraint account_deletion_audit_via_check check (via in ('self', 'admin', 'website'));

create or replace function public.link_delete_account(p_user uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
  v_orders integer;
  v_open integer;
begin
  if p_user is null then raise exception 'INVALID_INPUT'; end if;
  select role into v_role from public.profiles where id = p_user for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_role = 'admin' then raise exception 'TARGET_IS_ADMIN'; end if;

  select count(*), count(*) filter (where status in ('new', 'confirmed', 'preparing', 'shipped', 'accepted'))
    into v_orders, v_open
    from public.orders where customer_id = p_user;

  delete from public.push_tokens where user_id = p_user;
  update public.password_reset_audit set customer_email = '' where customer_id = p_user;
  insert into public.account_deletion_audit (deleted_user_id, via, admin_id, orders_kept, open_orders)
  values (p_user, 'website', null, v_orders, v_open);
  delete from auth.users where id = p_user;      -- profile + notifications cascade; orders stay (customer_id → null)
  return jsonb_build_object('orders_kept', v_orders, 'open_orders', v_open);
end $$;

revoke all on function public.link_delete_account(uuid) from public, anon, authenticated;
grant execute on function public.link_delete_account(uuid) to service_role;

notify pgrst, 'reload schema';

commit;
