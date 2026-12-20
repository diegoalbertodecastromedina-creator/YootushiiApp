-- Support call history and notification actor lookups.
create index if not exists vanluc_call_signals_sender_created_idx on public.vanluc_call_signals(sender_id, created_at desc); create index if not exists yootushii_notifications_actor_idx on public.yootushii_notifications(actor_id);
