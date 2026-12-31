const CACHE_KEY = "tapshow:ice";
const CACHE_MS = 12 * 60 * 60 * 1000;
const EMPTY_CACHE_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 2_500;

export async function loadTurnServers(): Promise<RTCIceServer[]> {
  const cached = readCache();
  if (cached) return cached;
  try {
    const response = await fetch("/api/ice", {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const { iceServers } = (await response.json()) as {
      iceServers: RTCIceServer[];
    };
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ iceServers, at: Date.now() }),
    );
    return iceServers;
  } catch {
    return [];
  }
}

function readCache(): RTCIceServer[] | null {
  try {
    const { iceServers, at } = JSON.parse(
      localStorage.getItem(CACHE_KEY) ?? "",
    );
    const lifetime = iceServers.length > 0 ? CACHE_MS : EMPTY_CACHE_MS;
    return Date.now() - at < lifetime ? iceServers : null;
  } catch {
    return null;
  }
}
