# Chat runtime dependency audit

Date: 2026-12-13
Source: `legacy-extraction/chat-runtime.js`
Purpose: define the adapter boundary before integrating the extracted chat into YootushiiApp.

## Confirmed external runtime dependencies

The extracted chat runtime is not a standalone module. It currently expects these outer-scope globals from the original VANLUC application:

- `supabaseClient`: existing Supabase client, used for database queries, RPC calls, Storage, and Realtime channels.
- `currentSession`: current Supabase session object; the runtime reads `currentSession.user.id`.
- `openAuth()`: called when a protected chat action requires login. This name must be mapped to Yootushii's login screen without loading VANLUC's music UI.
- Browser capabilities: Notifications, Service Worker, PushManager, MediaRecorder, getUserMedia, WebRTC, localStorage, and crypto.randomUUID. Feature checks/fallbacks are required, especially on mobile browsers.

## DOM contract

The runtime captures many elements immediately at script evaluation. Its markup must exist before the runtime executes. Important IDs include:

- Search/identity: `chatSearchForm`, `chatSearchInput`, `chatSearchResults`, `chatHandleForm`, `chatHandleInput`, `chatHandleStatus`.
- Social: `chatContactRequests`, `chatContactsList`.
- Conversations: `chatConversationList`, `chatMessages`, `chatActiveTitle`, `chatActiveName`, `chatStatus`.
- Composer: `chatComposeForm`, `chatComposeInput`, `chatSendButton`, `chatEnableNotifications`, `chatNotificationStatus`.
- Conversation shell: `chatSection`, `chatBackButton`, `chatAudioCallButton`, `chatVideoCallButton`, `chatMoreButton`.
- Call overlay and media elements are partly created dynamically by the runtime. Do not duplicate those dynamically generated nodes in static HTML.

The full markup source remains in `chat-section.html`; compare IDs before placing it into the Yootushii shell.

## Branding and decoupling issues found

- The runtime contains user-facing VANLUC strings, notification titles, fallback names, and CSS class names. Brand text must be changed carefully without renaming backend objects.
- The runtime uses localStorage key `vanlucChatRoomPreferences`. During shared-backend coexistence, use a Yootushii-specific preference key to avoid leaking presentation settings between apps.
- It uses a VANLUC notification channel prefix and UI toast IDs. These can be namespaced to Yootushii without changing database table names.
- It uses the backend's existing `vanluc_` tables, RPCs, and private Storage bucket. Those names must remain unchanged while VANLUC still depends on them.
- The runtime does not call a navigation callback; it directly toggles `#chatSection` and its conversation child. The Yootushii shell must provide that section or the runtime must be refactored behind an explicit navigation adapter.
- The chat uses `openAuth()`, not the planned `openLogin()`; this mismatch must be resolved in the adapter.

## Safe integration sequence

1. Create a small Yootushii session adapter that exposes the existing Supabase client and current session to the chat runtime. Do not instantiate a second client.
2. Replace the direct `openAuth()` dependency with an injected Yootushii login callback.
3. Mount the chat markup before loading the runtime, and verify every captured element ID exists.
4. Scope chat CSS under the Yootushii chat root to avoid collisions with the app shell.
5. Replace visible VANLUC branding and local UI preference keys, but preserve backend object names and storage path layout.
6. Add cleanup for Realtime channels, notification listeners, and media tracks when leaving the chat or signing out.
7. Run static checks, then two-account tests. Do not call the module live until real message send/receive, media access, and call signaling have been verified.

## Explicit non-goals

- Do not import all of `auth-runtime.js`; it includes unrelated VANLUC product functionality.
- Do not disable or modify VANLUC production chat.
- Do not run archived SQL scripts or change Supabase schema/policies as part of this frontend extraction.
- Do not add TURN credentials or secrets to client source. TURN configuration, if needed, must be handled through a secure deployment/configuration design.
