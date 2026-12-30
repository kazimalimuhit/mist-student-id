import { Platform } from "react-native";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import AsyncStorage from "@react-native-async-storage/async-storage";

const OFFLINE_CACHE_KEY = "demo_guard_offline_cache_v1";
const SERVER_URL_KEY = "demo_guard_server_url_v1";

// Deterministic dummy Ed25519 public key (32 bytes of 0x42, base64url) for the "wrong server key" DEMO test
export const WRONG_DEMO_SERVER_KEY = "QkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkI";

function detectDefaultServerUrl() {
  const configuredUrl = process.env.EXPO_PUBLIC_SERVER_URL;
  if (typeof configuredUrl === "string" && configuredUrl.trim().length > 0) {
    return configuredUrl.trim().replace(/\/+$/, "");
  }

  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost ||
    Constants.manifest?.debuggerHost;

  if (typeof hostUri === "string" && hostUri.length > 0) {
    const host = hostUri.split(":")[0];
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return `http://${host}:3001`;
    }
  }
  return Platform.OS === "android"
    ? "http://10.0.2.2:3001"
    : "http://localhost:3001";
}

export const DEFAULT_SERVER_URL = detectDefaultServerUrl();

async function fetchWithTimeout(url, options = {}, timeoutMs = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw new Error(
        `Connection timed out after ${timeoutMs / 1000}s reaching ${url}. If hosted on a free cloud tier, try again in a few seconds.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function saveServerUrl(url) {
  await AsyncStorage.setItem(SERVER_URL_KEY, url);
}

export async function loadServerUrl() {
  const saved = await AsyncStorage.getItem(SERVER_URL_KEY);
  if (
    saved &&
    (saved.includes("10.0.2.2") || saved.includes("localhost")) &&
    !DEFAULT_SERVER_URL.includes("10.0.2.2") &&
    !DEFAULT_SERVER_URL.includes("localhost")
  ) {
    return DEFAULT_SERVER_URL;
  }
  return saved || DEFAULT_SERVER_URL;
}

export async function loadOfflineCache() {
  const raw = await AsyncStorage.getItem(OFFLINE_CACHE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Online sync: fetches the server's Ed25519 public key, blocked list,
 * and downloads all student PNG photos into local offline app storage.
 */
export async function syncFromServer(serverUrl) {
  const cleanUrl = serverUrl.trim().replace(/\/+$/, "");
  await saveServerUrl(cleanUrl);

  const res = await fetchWithTimeout(`${cleanUrl}/api/guard/sync`, {}, 45000);
  if (!res.ok) {
    throw new Error(`Sync failed: server returned HTTP ${res.status}`);
  }
  const bundle = await res.json();

  const photoMap = {};
  const students = bundle.students || [];

  if (Platform.OS === "web") {
    for (const s of students) {
      photoMap[s.studentId] = `${cleanUrl}${s.photoUrl}`;
    }
  } else {
    const photosDir = `${FileSystem.documentDirectory}demo_student_photos/`;
    await FileSystem.makeDirectoryAsync(photosDir, { intermediates: true });

    for (const s of students) {
      const remoteUrl = `${cleanUrl}${s.photoUrl}`;
      const localUri = `${photosDir}${s.studentId}.png`;
      const dl = await FileSystem.downloadAsync(remoteUrl, localUri);
      if (dl.status === 200) {
        photoMap[s.studentId] = dl.uri;
      }
    }
  }

  const cache = {
    serverUrl: cleanUrl,
    serverPublicKey: bundle.serverPublicKey,
    blocked: bundle.blocked || [],
    students,
    photoMap,
    syncedAt: Math.floor(Date.now() / 1000),
  };

  await AsyncStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(cache));
  return cache;
}
