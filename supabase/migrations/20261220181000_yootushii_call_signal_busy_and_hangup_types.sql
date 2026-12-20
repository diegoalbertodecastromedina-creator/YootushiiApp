-- Keep all signal types emitted by the Yootushii call runtime.
alter table public.vanluc_call_signals drop constraint if exists vanluc_call_signals_signal_type_check; alter table public.vanluc_call_signals add constraint vanluc_call_signals_signal_type_check check (signal_type in ('offer','answer','ice','reject','busy','hangup'));
