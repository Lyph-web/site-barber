-- Acesso mínimo da área do cliente em projetos com grants explícitos.
grant select on public.profiles, public.appointments, public.appointment_services,
  public.plans, public.subscriptions to authenticated;
revoke execute on function public.handle_new_user(), public.set_updated_at() from public, anon, authenticated;
update public.settings set business_name = 'Fio de Bronze' where business_name = 'Navalha & Co.';
