const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const cryptoSecret = import.meta.env.VITE_PAYLOAD_CRYPTO_SECRET || '';

export interface EncryptedEnvelope {
  encrypted_payload: string;
  iv: string;
}

let cachedKeyPromise: Promise<CryptoKey> | null = null;

const assertCryptoReady = () => {
  if (!cryptoSecret.trim()) {
    throw new Error('未配置传输加密密钥 VITE_PAYLOAD_CRYPTO_SECRET');
  }

  if (!globalThis.crypto?.subtle) {
    throw new Error('当前浏览器不支持 Web Crypto 加密接口');
  }
};

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
};

const base64ToBytes = (value: string): Uint8Array<ArrayBuffer> => {
  const normalized = value.replace(/\s/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
};

const getAesKey = async (): Promise<CryptoKey> => {
  assertCryptoReady();

  if (!cachedKeyPromise) {
    cachedKeyPromise = crypto.subtle
      .digest('SHA-256', textEncoder.encode(cryptoSecret))
      .then((keyBytes) =>
        crypto.subtle.importKey('raw', keyBytes, { name: 'AES-CBC' }, false, ['encrypt', 'decrypt'])
      );
  }

  return cachedKeyPromise;
};

export const encryptPayload = async (payload: unknown): Promise<EncryptedEnvelope> => {
  const key = await getAesKey();
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, key, plaintext);

  return {
    encrypted_payload: bytesToBase64(new Uint8Array(ciphertext)),
    iv: bytesToBase64(iv),
  };
};

export const decryptPayload = async <T>(envelope: EncryptedEnvelope): Promise<T> => {
  const key = await getAesKey();
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.encrypted_payload);
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, key, ciphertext);

  return JSON.parse(textDecoder.decode(plaintext)) as T;
};

export const buildEncryptedQueryString = async (payload: unknown): Promise<string> => {
  const envelope = await encryptPayload(payload);
  const params = new URLSearchParams();
  params.set('payload', envelope.encrypted_payload);
  params.set('iv', envelope.iv);
  return params.toString();
};

export const decryptQueryPayload = async <T>(params: URLSearchParams): Promise<T | null> => {
  const encryptedPayload = params.get('payload');
  const iv = params.get('iv');

  if (!encryptedPayload || !iv) {
    return null;
  }

  return decryptPayload<T>({
    encrypted_payload: encryptedPayload,
    iv,
  });
};
