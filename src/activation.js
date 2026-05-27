import AsyncStorage from "@react-native-async-storage/async-storage";

const DEVICE_ID_KEY = "CASHIO_DEVICE_ID_V1";

// Create or load a stable per-device ID.
// Timerpro uses AsyncStorage + random/timestamp; we keep the same idea here.
export async function getDeviceId() {
  try {
    let deviceId = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (!deviceId) {
      deviceId = `DEV-${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
      await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
    }
    return deviceId;
  } catch (error) {
    // Fallback (won't persist if AsyncStorage fails).
    return `DEV-${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
  }
}

// Generate activation code from deviceId (XXXX-XXXX).
export function generateActivationCode(deviceId) {
  if (!deviceId || deviceId.length === 0) return "0000-0000";

  let hash = 0;
  for (let i = 0; i < deviceId.length; i++) {
    const char = deviceId.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash | 0; // 32-bit signed
  }

  const unsignedHash = hash >>> 0;
  const code = unsignedHash.toString().padStart(8, "0").substring(0, 8);
  return code.match(/.{1,4}/g).join("-");
}

// Generate license key from activation code (same algorithm as Timerpro activator.py).
export function generateLicenseKey(activationCode) {
  if (!activationCode) return null;

  // Remove dashes/spaces, keep as uppercase.
  const cleanCode = activationCode.replace(/[- ]/g, "").toUpperCase();
  if (cleanCode.length < 8) return null;

  let hash = 0;
  for (let i = 0; i < cleanCode.length; i++) {
    const char = cleanCode.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & 0xFFFFFFFF; // 32-bit
  }

  const unsignedHash = hash >>> 0;
  const codeNum = Math.abs(unsignedHash);
  const codeStr = codeNum.toString().padStart(8, "0").substring(0, 8);
  return `${codeStr.substring(0, 4)}-${codeStr.substring(4)}`;
}

