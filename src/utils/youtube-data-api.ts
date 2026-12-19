import { env } from "~/env";
import { cache } from "~/server/cache";
import { TRPCError } from "@trpc/server";
type Snippet = { title: string; channelTitle: string };
type Video = {
  id: string;
  title: string;
  channelTitle: string;
  seconds: number;
};
async function request<T>(endpoint: string, params: Record<string, string>) {
  const url = new URL("https://www.googleapis.com/youtube/v3/" + endpoint);
  url.search = new URLSearchParams(params).toString();
  for (const key of env.YOUTUBE_API_KEY.split(",")) {
    const r = await fetch(url, {
      headers: { "X-Goog-Api-Key": key.trim() },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (r.ok) return ((await r.json()) as { items: T[] }).items;
  }
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: "YouTube indisponível ou cota esgotada. Tente colar um link.",
  });
}
const youtube = {
  async searchVideo(q: string, maxResults: number) {
    return request<{ id: { videoId: string }; snippet: Snippet }>("search", {
      q,
      part: "snippet",
      type: "video",
      videoEmbeddable: "true",
      maxResults: String(maxResults),
      fields: "items(id/videoId,snippet(title,channelTitle))",
    });
  },
  async info(id: string, days: number) {
    const key = "info:" + days + ":" + id;
    const saved = await cache.get<Video>(key);
    if (saved) return saved;
    const [v] = await request<{
      snippet: Snippet;
      contentDetails: { duration: string };
      status: { embeddable: boolean };
    }>("videos", { id, part: "snippet,contentDetails,status" });
    const d = v?.contentDetails.duration.match(
      /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/,
    );
    const seconds =
      Number(d?.[1] ?? 0) * 3600 +
      Number(d?.[2] ?? 0) * 60 +
      Number(d?.[3] ?? 0);
    if (!v?.status.embeddable || !seconds)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message:
          "Vídeo indisponível, ao vivo ou com reprodução externa bloqueada.",
      });
    const video = {
      id,
      title: v.snippet.title,
      channelTitle: v.snippet.channelTitle,
      seconds,
    };
    await cache.set(key, video, days * 86400);
    return video;
  },
};
export default youtube;
