import { Platform } from "react-native";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import * as ExpoCrypto from "expo-crypto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { generateKeyPair, publicKeyFromPrivateKey } from "@demo-id/crypto";

const PRIVATE_KEY_STORE_KEY = "demo_student_device_private_key_v1";
const PASS_STORAGE_KEY = "demo_student_signed_pass_v1";
const SERVER_URL_STORAGE_KEY = "demo_student_server_url_v1";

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

async function readSecret(key) {
  if (Platform.OS === "web") {
    return AsyncStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function writeSecret(key, value) {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

/**
 * Loads the phone's Ed25519 key pair from Expo SecureStore,
 * or generates and persists a new key pair on first launch.
 */
export async function getOrCreateDeviceKeyPair() {
  let privateKey = await readSecret(PRIVATE_KEY_STORE_KEY);

  if (!privateKey) {
    const kp = generateKeyPair((length) => ExpoCrypto.getRandomBytes(length));
    privateKey = kp.privateKey;
    await writeSecret(PRIVATE_KEY_STORE_KEY, privateKey);
  }

  const publicKey = publicKeyFromPrivateKey(privateKey);
  return {
    publicKey,
    privateKey,
    storageBackend:
      Platform.OS === "web" ? "Web Storage (DEMO fallback)" : "Expo SecureStore",
  };
}

export async function savePassRecord(record) {
  await AsyncStorage.setItem(PASS_STORAGE_KEY, JSON.stringify(record));
}

export async function loadPassRecord() {
  const raw = await AsyncStorage.getItem(PASS_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function clearPassRecord() {
  await AsyncStorage.removeItem(PASS_STORAGE_KEY);
}

export async function saveServerUrl(url) {
  await AsyncStorage.setItem(SERVER_URL_STORAGE_KEY, url);
}

export async function loadServerUrl() {
  const saved = await AsyncStorage.getItem(SERVER_URL_STORAGE_KEY);
  // If we previously saved a loopback/emulator address but Expo now knows the PC's LAN IP, prefer the LAN IP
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
