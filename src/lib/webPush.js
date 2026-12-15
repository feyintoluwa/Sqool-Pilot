import { base44 } from "@/api/base44Client";

export function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function isStandalonePwa() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    window.navigator?.standalone === true
  );
}

export function isPushSupported() {
  if (typeof window === "undefined") return false;
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function detectPushPlatform() {
  if (isIosDevice()) return isStandalonePwa() ? "ios_pwa" : "other";
  if (typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent || "")) {
    return "android";
  }
  return "desktop";
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerPushServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return reg;
}

export async function getPushStatus() {
  const ios = isIosDevice();
  const standalone = isStandalonePwa();
  const supported = isPushSupported();
  const permission =
    typeof Notification !== "undefined" ? Notification.permission : "default";

  let browserEndpoint = "";
  if (supported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      browserEndpoint = sub?.endpoint || "";
    } catch {
      browserEndpoint = "";
    }
  }

  let server = { configured: false, subscribed: false, active_devices: 0, public_key: "" };
  try {
    const res = await base44.functions.invoke("managePushSubscription", {
      action: "status",
      endpoint: browserEndpoint,
    });
    server = res?.data || res || server;
  } catch {
    /* ignore */
  }

  return {
    ios,
    standalone,
    needsHomeScreenInstall: ios && !standalone,
    supported,
    permission,
    configured: Boolean(server.configured),
    subscribed: Boolean(browserEndpoint && server.subscribed),
    activeDevices: Number(server.active_devices || 0),
    publicKey: server.public_key || "",
    endpoint: browserEndpoint,
  };
}

export async function enableWebPush({ schoolId } = {}) {
  if (!isPushSupported()) {
    throw new Error("Push notifications are not supported in this browser.");
  }
  if (isIosDevice() && !isStandalonePwa()) {
    throw new Error("Add Sqool Pilot to your iPhone Home Screen first to enable push notifications.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  const keyRes = await base44.functions.invoke("managePushSubscription", {
    action: "public_key",
  });
  const keyData = keyRes?.data || keyRes || {};
  if (!keyData.configured || !keyData.public_key) {
    throw new Error("Web Push VAPID keys are not configured yet on the server.");
  }

  const reg = await registerPushServiceWorker();
  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyData.public_key),
    });
  }

  const subJson = sub.toJSON();
  const saveRes = await base44.functions.invoke("managePushSubscription", {
    action: "subscribe",
    school_id: schoolId || "",
    platform: detectPushPlatform(),
    user_agent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    subscription: subJson,
  });
  const saveData = saveRes?.data || saveRes || {};
  if (saveData.error) throw new Error(saveData.error);
  return saveData;
}

export async function disableWebPush() {
  let endpoint = "";
  if ("serviceWorker" in navigator) {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      endpoint = sub.endpoint || "";
      await sub.unsubscribe().catch(() => {});
    }
  }
  await base44.functions.invoke("managePushSubscription", {
    action: "unsubscribe",
    endpoint,
  });
}

export async function sendTestWebPush() {
  const res = await base44.functions.invoke("managePushSubscription", {
    action: "test",
  });
  const data = res?.data || res || {};
  if (data.error) throw new Error(data.error);
  return data;
}
