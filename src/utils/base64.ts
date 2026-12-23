const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";

export const encodeBase64 = (str: string): string => {
  // UTF-8 support
  const utf8Str = unescape(encodeURIComponent(str));
  let result = "";
  let i = 0;
  while (i < utf8Str.length) {
    const c1 = utf8Str.charCodeAt(i++);
    const c2 = i < utf8Str.length ? utf8Str.charCodeAt(i++) : NaN;
    const c3 = i < utf8Str.length ? utf8Str.charCodeAt(i++) : NaN;

    const byte1 = c1 >> 2;
    const byte2 = ((c1 & 3) << 4) | (isNaN(c2) ? 0 : c2 >> 4);
    const byte3 = isNaN(c2) ? 64 : ((c2 & 15) << 2) | (isNaN(c3) ? 0 : c3 >> 6);
    const byte4 = isNaN(c3) ? 64 : c3 & 63;

    result += chars.charAt(byte1) + chars.charAt(byte2) + chars.charAt(byte3) + chars.charAt(byte4);
  }
  return result;
};

export const decodeBase64 = (str: string): string => {
  let result = "";
  let i = 0;
  // Remove non-base64 characters
  const cleanStr = str.replace(/[^A-Za-z0-9+/=]/g, "");
  while (i < cleanStr.length) {
    const enc1 = chars.indexOf(cleanStr.charAt(i++) || "=");
    const enc2 = chars.indexOf(cleanStr.charAt(i++) || "=");
    const enc3 = chars.indexOf(cleanStr.charAt(i++) || "=");
    const enc4 = chars.indexOf(cleanStr.charAt(i++) || "=");

    const byte1 = (enc1 << 2) | (enc2 >> 4);
    const byte2 = ((enc2 & 15) << 4) | (enc3 >> 2);
    const byte3 = ((enc3 & 3) << 6) | enc4;

    result += String.fromCharCode(byte1);
    if (enc3 !== 64 && enc3 !== -1) result += String.fromCharCode(byte2);
    if (enc4 !== 64 && enc4 !== -1) result += String.fromCharCode(byte3);
  }
  
  try {
    return decodeURIComponent(escape(result));
  } catch (e) {
    return result; // Fallback to raw string
  }
};

export const encodeBase64Url = (str: string): string => {
  return encodeBase64(str)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
};

export const decodeBase64Url = (str: string): string => {
  const normalized = str.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLength);
  return decodeBase64(padded);
};

const urlChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const urlLookup = new Int16Array(128).fill(-1);
for (let i = 0; i < urlChars.length; i++) {
  urlLookup[urlChars.charCodeAt(i)] = i;
}

export const encodeBytesBase64Url = (bytes: Uint8Array): string => {
  let result = "";
  const len = bytes.length;
  let i = 0;
  while (i < len) {
    const b1 = bytes[i++];
    const hasB2 = i < len;
    const b2 = hasB2 ? bytes[i++] : 0;
    const hasB3 = i < len;
    const b3 = hasB3 ? bytes[i++] : 0;

    result += urlChars.charAt(b1 >> 2);
    result += urlChars.charAt(((b1 & 3) << 4) | (b2 >> 4));
    if (hasB2) {
      result += urlChars.charAt(((b2 & 15) << 2) | (b3 >> 6));
    }
    if (hasB3) {
      result += urlChars.charAt(b3 & 63);
    }
  }
  return result;
};

export const decodeBytesBase64Url = (str: string): Uint8Array | null => {
  if (!str || typeof str !== "string") {
    return null;
  }
  const len = str.length;
  const rem = len % 4;
  if (rem === 1) {
    return null;
  }

  const outLen = Math.floor((len * 3) / 4);
  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < len; i += 4) {
    const c1 = str.charCodeAt(i);
    const c2 = str.charCodeAt(i + 1);
    const e1 = c1 < 128 ? urlLookup[c1] : -1;
    const e2 = c2 < 128 ? urlLookup[c2] : -1;
    if (e1 === -1 || e2 === -1) {
      return null;
    }

    const hasC3 = i + 2 < len;
    const hasC4 = i + 3 < len;
    const c3 = hasC3 ? str.charCodeAt(i + 2) : 0;
    const c4 = hasC4 ? str.charCodeAt(i + 3) : 0;
    const e3 = hasC3 ? (c3 < 128 ? urlLookup[c3] : -1) : 0;
    const e4 = hasC4 ? (c4 < 128 ? urlLookup[c4] : -1) : 0;
    if ((hasC3 && e3 === -1) || (hasC4 && e4 === -1)) {
      return null;
    }

    out[outIdx++] = (e1 << 2) | (e2 >> 4);
    if (hasC3) {
      out[outIdx++] = ((e2 & 15) << 4) | (e3 >> 2);
    }
    if (hasC4) {
      out[outIdx++] = ((e3 & 3) << 6) | e4;
    }
  }

  return out;
};
