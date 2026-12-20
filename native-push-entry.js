import { registerPlugin } from "@capacitor/core";

const YootushiiPushNotifications = registerPlugin("PushNotifications");
window.YootushiiNativePush = YootushiiPushNotifications;
