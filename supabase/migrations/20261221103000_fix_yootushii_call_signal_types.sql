-- Allow every call-signal state emitted/handled by the Yootushii call runtime.
-- The previous CHECK only allowed offer/answer/ice/reject, so busy/hangup
-- inserts failed and could break call termination and busy responses.
alter table public.vanluc_call_signals
  drop constraint if exists vanluc_call_signals_signal_type_check;

alter table public.vanluc_call_signals
  add constraint vanluc_call_signals_signal_type_check
  check (signal_type in ('offer','answer','ice','reject','busy','hangup'));
