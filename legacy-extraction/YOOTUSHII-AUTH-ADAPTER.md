# Yootushii Auth adapter

Status: isolated implementation prepared; not loaded by the public app yet.

Files:
- `yootushii-auth-adapter.js` — Auth/session adapter.
- `yootushii-supabase-config.js` — isolated public project URL and publishable key.

## Why this adapter exists

YootushiiApp must reuse the existing Supabase Auth project and preserve existing user UUIDs. The adapter receives the already-created Supabase client from the host application; it does not create a second client and does not contain project credentials.

## Existing backend contract verified read-only

The live Auth signup trigger `vanluc_create_profile_after_signup` calls `vanluc_create_profile_for_new_user()`. That function:
- reads `raw_user_meta_data.full_name` to populate `public.profiles.display_name`;
- reads `raw_user_meta_data.vanluc_handle` to create `public.vanluc_handles`;
- uses the Supabase Auth user's existing UUID as `profiles.user_id` and `vanluc_handles.user_id`;
- validates handles as 3–20 lowercase letters, numbers, or underscores.

The adapter therefore sends those exact metadata keys and checks availability with the existing `vanluc_handle_available(p_handle)` RPC before signup. The database's unique constraint/trigger remains the final authority if two people race for the same handle.

## API

```js
const auth = window.YootushiiAuthAdapter.create({
  supabase: existingSupabaseClient,
  onSessionChange(session, event) {
    // Update app UI only. Avoid running Supabase Auth calls inside this callback.
  },
  onError(error) {
    // Optional centralized logging/UI reporting.
  }
});

await auth.init();
await auth.signIn(email, password);
await auth.signUp({
  email,
  password,
  fullName,
  handle,
  emailRedirectTo // optional; must be allowed in Supabase Auth URL settings
});
await auth.requestPasswordReset(email, redirectTo);
await auth.updatePassword(newPassword);
await auth.signOut();
auth.getSession();
auth.getSupabaseClient();
auth.destroy();
```

Load this file after the Supabase client library and before the Yootushii application code. Pass the existing configured client as `supabase`. Use `yootushii-supabase-config.js` only as the public client configuration source when the host is ready. It contains a publishable key (not a secret). Do not expose a service-role or secret key.

## Important constraints before activation

- The public root `index.html` is still the local-state prototype and does not load this adapter.
- The adapter has not yet been connected to the Yootushii login/register UI.
- The public client configuration is now verified and stored separately, but neither file is loaded by the public root app.
- Before enabling signup/recovery, verify the Supabase Auth Site URL and Redirect URLs allow-list for the Yootushii Pages domain; do not change these settings without a deliberate review.
- Password reset redirect URLs must be configured/allow-listed in Supabase Auth before production use.
- Email confirmation behavior depends on the existing Supabase Auth project settings.
- Signup metadata must remain exactly `full_name` and `vanluc_handle` while using the current profile trigger.
- Do not re-run SQL or modify Auth triggers to accommodate this adapter.
- Test login, signup, email confirmation, duplicate handles, password recovery, session refresh, and sign-out with test accounts before enabling the adapter publicly.
