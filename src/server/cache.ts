import { createClient } from "redis";

function createCacheClient() {
  const client = createClient({
    url: process.env.REDIS_URL,
    disableOfflineQueue: true,
    socket: { connectTimeout: 1500, reconnectStrategy: false },
  });
  client.on("error", () => console.warn("Redis unavailable"));
  return client;
}

const state = globalThis as typeof globalThis & {
  karaokeRedis?: ReturnType<typeof createCacheClient>;
};

async function connect() {
  if (!process.env.REDIS_URL) return null;
  const client = (state.karaokeRedis ??= createCacheClient());
  if (!client.isOpen) await client.connect();
  return client.isReady ? client : null;
}

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const client = await connect();
      const value = await client?.get(key);
      return value ? (JSON.parse(value) as T) : null;
    } catch {
      return null;
    }
  },

  async set<T>(key: string, value: T, seconds?: number) {
    try {
      const client = await connect();
      if (!client) return;
      const data = JSON.stringify(value);
      if (seconds && seconds > 0) await client.setEx(key, seconds, data);
      else await client.set(key, data);
    } catch {
      console.warn("Could not cache search results");
    }
  },
};
