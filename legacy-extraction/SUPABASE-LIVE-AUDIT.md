# Supabase live audit — YootushiiApp integration

Date: 2026-12-13
Follow-up inspection: table columns/defaults, RLS flags, profile policies, Storage object policies, and Auth signup trigger were also inspected read-only.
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
- RLS is enabled on `profiles`, conversations, conversation memberships, messages, handles, contacts, contact requests, and call signals (the inspected tables do not have FORCE RLS enabled).
- `profiles` policies allow public SELECT, authenticated INSERT for the caller's own `user_id`, and authenticated UPDATE for the caller's own profile.
- Message reads are scoped through conversation membership; message inserts require the authenticated sender to be a member.
- Call-signal policies restrict reads to sender/recipient and inserts to the authenticated sender with the expected conversation peer.
- Storage policies for `vanluc-chat-media` were found: authenticated upload requires the first path folder to match `auth.uid()` and the second folder to match a conversation the user belongs to; reads require conversation membership; deletes are scoped to the owner's first path folder.
- Auth trigger `vanluc_create_profile_after_signup` exists on `auth.users` INSERT and calls `vanluc_create_profile_for_new_user()`.
- The inspected RPC definitions include authentication checks and conversation membership checks in relevant functions. This is not a complete security certification.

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

- Confirm profile trigger function behavior and whether existing users were backfilled; trigger presence alone does not prove backfill completeness.
- Review any missing or intentionally absent UPDATE/DELETE policies for chat tables before implementing edits/deletes.
- Storage upload/download behavior with two authenticated test accounts.
- Realtime send/receive with two accounts.
- WebRTC offer/answer/ICE exchange, permissions, and real-world network behavior. TURN relay availability is not yet verified.
- Two-device acceptance tests for signup/login, handles, contact requests, direct conversations, messages, media, and calls.

## Next implementation step

Build a Yootushii-specific UI shell and adapter around the existing authenticated Supabase session, then mount the extracted chat module through explicit dependencies. Keep the legacy source and VANLUC production branch untouched until the new app passes the acceptance tests above.
