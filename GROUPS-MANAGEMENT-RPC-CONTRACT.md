# YootushiiApp — second tranche: group management RPC contract

**Status: DESIGN / REVIEW ONLY. No SQL executed. No Supabase objects changed.**
**Depends on:** `GROUPS-MVP-SQL-REVIEW-DRAFT.sql`, `GROUPS-MIGRATION-VERIFICATION-ADDENDUM.md`, and `GROUPS-CLIENT-COMPATIBILITY-PLAN.md`.

## 1. Scope

This tranche specifies the remaining server operations needed before the Groups screen can be enabled:

- read group details and participant list;
- rename a group;
- add accepted contacts;
- remove a participant;
- transfer the administrator role;
- leave a group safely.

It deliberately does not add group deletion, public invite links, anonymous access, or client-side writes to the roles table.

## 2. Role model and policy decisions for review

The MVP uses one active administrator at a time. The creator starts as administrator. A transfer is an explicit handoff: the selected existing member becomes `admin`, and the acting administrator becomes `member`.

Rules proposed for the first release:

1. Only a current group member can read details or participant names.
2. Only the current administrator can rename the group, add members, remove members, or transfer administration.
3. Only reciprocal accepted contacts may be added. Adding the same person twice, the caller, a non-contact, or a null ID is rejected.
4. The creator account cannot be removed by another participant. The creator may leave only after transferring administration and no longer being the sole administrator.
5. An administrator cannot remove another administrator. Transfer must happen first.
6. The sole administrator cannot leave. They must transfer administration first.
7. A member may leave at any time. Leaving removes only that user's membership and cascades their role row; it does not delete the conversation or messages.
8. No operation deletes the group globally. No operation deletes historical messages.
9. A partial unique index on `(conversation_id) WHERE role = 'admin'` enforces at most one administrator at the database level. Transfer must demote the current administrator before promoting the target, in the same transaction. The reviewed RPCs preserve at least one administrator by rejecting the sole administrator's leave; the unique index alone does not enforce that lower bound.
10. The 50-person total limit (creator included) remains **provisional**, inherited from tranche one. It must be explicitly approved before deployment.
11. Group title length 2–60 characters remains provisional and should be confirmed against product UX.

These rules intentionally favor recoverability over convenience. In particular, they prevent an owner/admin handoff from leaving a group with no administrator.

## 3. RPC contracts

All functions below are proposals, not yet deployed.

### `vanluc_get_group_details(p_conversation_id uuid)`

Returns one row per participant with common group metadata:

- `conversation_id uuid`
- `title text`
- `created_by uuid`
- `created_at timestamptz`
- `member_id uuid`
- `display_name text`
- `role text`
- `joined_at timestamptz`

Authorization: authenticated caller must have a membership row for this group and a corresponding role row. Non-members receive a generic authorization error; no participant names or group existence should be disclosed. Names come from `public.profiles.display_name`, with a neutral fallback if blank.

### `vanluc_update_group_title(p_conversation_id uuid, p_title text)`

Authorization: current administrator only. Lock the conversation row before validating/updating. Require `is_group = true`; trim and validate title. Return the updated title or a simple success result. No changes to direct-chat titles.

### `vanluc_add_group_members(p_conversation_id uuid, p_member_ids uuid[])`

Authorization: current administrator only. Lock the conversation row to serialize membership-count checks. Validate a non-empty, duplicate-free list; reject null IDs, caller IDs, existing members, and users without reciprocal accepted-contact rows. Check the provisional 50-person total after accounting for current members. Insert membership rows and matching `member` role rows in the same transaction. Any invalid member aborts the whole request; no partial adds.

### `vanluc_remove_group_member(p_conversation_id uuid, p_member_id uuid)`

Authorization: current administrator only. Lock the conversation row. Target must be a current member with role `member`; reject attempts to remove the creator or any administrator. Delete only the target membership row; the role row should cascade via the FK. Do not delete messages or the conversation.

### `vanluc_transfer_group_admin(p_conversation_id uuid, p_new_admin_id uuid)`

Authorization: current administrator only. Lock the conversation row. Target must be a different current member with role `member`. In one transaction, demote caller to `member`, then promote target to `admin`, in the same transaction. The order is required by the partial unique index that prevents two administrators. If promotion fails, the transaction rolls back. Exactly one administrator remains after a successful operation. This is a handoff, not an additional co-admin grant.

### `vanluc_leave_group(p_conversation_id uuid)`

Authorization: authenticated caller must be a current member. Lock the conversation row. If caller is the sole administrator, reject and require an admin transfer first. Otherwise delete only caller's membership row; role row cascades. Never delete the group or its messages. If the creator has already transferred administration, the creator may leave under the same rule.

## 4. Security and implementation requirements

Every RPC must:

- be `SECURITY DEFINER` only if the verified function owner/role can safely read the RLS-protected tables; this is not yet established;
- use an empty or otherwise strictly safe `search_path`, schema-qualify every object, and obtain identity only from `auth.uid()`;
- reject null `auth.uid()` and never accept a caller-supplied actor ID;
- check group type, membership, role, and target constraints inside the transaction;
- lock the conversation row (`SELECT ... FOR UPDATE`) before any membership/role mutation to serialize competing admin operations;
- revoke execution from `PUBLIC` and `anon`, then grant only to `authenticated`;
- return no sensitive group data to non-members;
- avoid changing any existing RPC signature, ACL, RLS policy, table grant, or Realtime publication.

Do not assume that `SECURITY DEFINER` bypasses RLS: confirm the function owner, `rolbypassrls`, ownership and effective privileges in a disposable environment. If that cannot be proven, stop and redesign rather than broadening table grants or weakening RLS.

The current live membership SELECT policy exposes only the caller's own membership row. The details function therefore needs a carefully reviewed privileged read path; do not create a broad client SELECT policy on membership or role tables as a shortcut.

## 5. Transaction and race-condition cases

The implementation must serialize competing changes on the same group. Test at least:

- two admins are not possible under the single-admin model; two concurrent transfers must not create zero or two admins;
- two simultaneous add-member calls cannot exceed the participant cap;
- an add and a remove for the same user cannot leave an orphan role or membership;
- remove and leave operations racing on the same target fail cleanly without deleting another user's membership;
- a transfer racing with leave must never leave zero administrators;
- repeated requests are either safely rejected or idempotent as explicitly documented.

All multi-row role/membership changes must commit or roll back atomically.

## 6. Required test matrix before any production migration

Use two authenticated test accounts (A and B), a third non-member (C), and an anonymous session.

| Scenario | Expected result |
|---|---|
| A creates group with accepted B | Group created; A admin, B member |
| A creates group with non-contact C | Entire request rejected |
| B reads group details | Participant list visible |
| C reads group details/list | No group data disclosed |
| Anonymous calls any group RPC | Rejected |
| B tries rename/add/remove/transfer | Rejected while B is member |
| A renames group | Title updated |
| A adds accepted C | C becomes member; count increases once |
| A adds C twice / existing member | Entire request rejected |
| A adds non-contact | Entire request rejected |
| A removes ordinary B | B loses membership and cannot read messages |
| A tries removing creator/admin | Rejected |
| A transfers admin to B | B admin; A member |
| A leaves after transfer | A removed; group and history remain |
| Sole admin attempts leave | Rejected |
| Member B leaves | Only B membership removed |
| Removed B reconnects / refreshes | No group details/messages access |
| Existing direct chat listing | Same rows and behavior as before |
| Existing direct audio/video calls | Continue to resolve only direct-chat peers |
| Group RPC / Realtime failure | UI refresh fallback works; no false success shown |

Also test effective function ACLs (`anon=false`, `authenticated=true`), function owner behavior, RLS with real JWTs, and rollback in a disposable project.

## 7. Client rollout gate

The current chat UI treats every row from `vanluc_list_my_conversations()` as a direct chat and calls `vanluc_get_chat_peer()` for calls. Therefore:

1. Preserve the old RPC unchanged.
2. Keep direct chats on `vanluc_list_my_direct_conversations()`.
3. Load groups only through `vanluc_list_my_groups()` and details through the group-specific RPC.
4. Never route a group into the one-to-one call flow.
5. Keep the Groups navigation disabled until all server RPCs, authorization tests, and client rendering are verified.
6. Do not promise instant removal notifications until the private Realtime authorization design has been tested. Database RLS remains the authority; foreground refresh is the safe fallback.

## 8. Deployment status

Nothing in this document is deployed. No production SQL has been run. The first-tranche SQL remains a review draft, and this document is a contract for the second tranche, not an executable migration. Before deployment, re-inspect the live schema/ACLs and verify the function owner in a disposable environment.

## 9. Read-only function-owner check (2026-12-13)

A read-only query of the three existing chat RPCs found:

| Function | Owner | SECURITY DEFINER | Owner BYPASSRLS | search_path |
|---|---|---:|---:|---|
| `vanluc_get_chat_peer` | `postgres` | yes | yes | `public` |
| `vanluc_list_my_conversations` | `postgres` | yes | yes | `public` |
| `vanluc_start_direct_chat` | `postgres` | yes | yes | `public` |

This confirms the owner of those existing functions currently has `BYPASSRLS`; it does **not** prove the new functions should copy their settings. The new RPCs still require an explicit least-privilege owner/ACL decision and testing in a disposable project. No function, grant, table, policy, or production data was changed by this inspection.
