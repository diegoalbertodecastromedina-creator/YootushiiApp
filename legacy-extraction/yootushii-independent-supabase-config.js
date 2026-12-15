/* Independent YootushiiApp Supabase project.
 * This file intentionally remains separate from the current live config
 * until legacy Yootushii account and conversation migration is verified.
 * Only a publishable key belongs in browser code. Never expose service_role.
 */
(function (root) {
  "use strict";
  root.YootushiiIndependentSupabaseConfig = Object.freeze({
    url: "https://xqutaplnbgcdhakvmtzo.supabase.co",
    publishableKey: "sb_publishable_zzCXnZ51PzhqFoSa3_ay-w_nMrTGaoP"
  });
})(typeof window !== "undefined" ? window : globalThis);
