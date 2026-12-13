# Supabase live audit — YootushiiApp integration

Date: 2026-12-13
Project inspected: existing VANLUC MUSIC Supabase project (project ref: `reeoyzhrhhhbmwmncpwh`)
Mode: read-only inspection. No schema, data, policies, credentials, or settings were changed.

## Purpose

Verify which existing VANLUC messaging services can be reused by YootushiiApp without creating a second identity system or disrupting VANLUC MUSIC.

## Verified findings

- The inspected project is the existing VANLUC MUSIC backend and is reported healthy by the Supabase project listing.
- Messaging/social RPCs present:
  - `vanluc_find_people(p_query text)`
  - `vanluc_get_chat_peer(p_conversation_id uuid)`
  - `vanluc_get_my_handle()`
  - `vanluc_handle_available(p_handle text)`
  - `vanluc_list_contact_requests()`
  - `vanluc_list_my_contacts()`
  - `vanluc_list_my_conversations()`
  - `vanluc_respond_contact_request(p_request_id uuid, p_accept boolean)`
  - `vanluc_send_contact_request(p_target_user_id uuid)`
  - `vanluc_set_handle(p_handle text)`
  - `vanluc_start_direct_chat(p_target_user_id uuid)`
- Realtime publication includes `public.vanluc_messages` and `public.vanluc_call_signals`.
- Private Storage bucket `vanluc-chat-media` exists (`public = false`).
- RLS policies were found for messages, conversations, conversation memberships, contacts, contact requests, and call signals. Message reads are scoped through conversation membership; message inserts require the authenticated sender to be a member.
- Call-signal policies restrict reads to sender/recipient and inserts to the authenticated sender with the expected conversation peer.
- The function definitions inspected include authentication checks and conversation membership checks in relevant RPCs. This is not a complete security certification.

## Security findings requiring a separate review

Supabase Security Advisor reported warnings:
- Multiple `SECURITY DEFINER` functions are executable by the `anon` and/or `authenticated` roles. Each function's intended exposure and authorization logic must be reviewed individually before changing grants or function modes.
- Leaked-password protection is disabled in Auth.

No security warning was automatically remediated. Do not revoke grants or alter function definitions as part of routine Yootushii integration; some RPCs are required by the existing application and VANLUC must remain operational.

## Important architecture decisions

1. Keep the existing Supabase Auth project and user UUIDs for the initial Yootushii integration. Do not create a second auth project or migrate passwords.
2. Keep the `vanluc_` database object names while VANLUC MUSIC and YootushiiApp share the backend.
3. Keep personal music libraries and music catalog data separate from Yootushii messaging UI and access paths.
4. Do not disable, remove, or modify the VANLUC chat while Yootushii is being integrated.
5. Do not run the archived SQL extraction scripts again as migrations.
6. Never expose a Supabase service-role key or secret key in browser code, GitHub, or client configuration. Client apps may use only the appropriate publishable/anon key with RLS.
7. This audit confirms object presence and selected policies, not end-to-end functionality.

## Still to verify before calling the integration live

- Full column/type/default inventory for all chat and profile tables.
- Complete RLS policy coverage, including UPDATE/DELETE and Storage object policies.
- Auth trigger behavior and profile creation/backfill assumptions.
- Storage upload/download behavior with two authenticated test accounts.
- Realtime send/receive with two accounts.
- WebRTC offer/answer/ICE exchange, permissions, and real-world network behavior. TURN relay availability is not yet verified.
- Two-device acceptance tests for signup/login, handles, contact requests, direct conversations, messages, media, and calls.

## Next implementation step

Build a Yootushii-specific UI shell and adapter around the existing authenticated Supabase session, then mount the extracted chat module through explicit dependencies. Keep the legacy source and VANLUC production branch untouched until the new app passes the acceptance tests above.
