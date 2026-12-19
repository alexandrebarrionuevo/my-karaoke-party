import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { env } from "~/env";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { extractYouTubeVideoId } from "~/utils/url";
import type { Limits } from "party";

const session = z.object({
  room: z.string().regex(/^[a-zA-Z0-9]{6,32}$/),
  token: z.string().uuid(),
});
async function call(s: z.infer<typeof session>, data: object) {
  const r = await fetch(
    (process.env.PARTYKIT_INTERNAL_URL ?? env.NEXT_PUBLIC_PARTYKIT_URL) +
      "/party/" +
      s.room,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, token: s.token }),
      cache: "no-store",
    },
  );
  if (!r.ok)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: String(await r.json()),
    });
  return (await r.json()) as Limits;
}
export const youtubeRouter = createTRPCRouter({
  search: publicProcedure
    .input(session.extend({ keyword: z.string().trim().min(2).max(300) }))
    .mutation(async ({ input, ctx }) => {
      const id = /^(https?:\/\/|www\.|youtu\.be\/)/i.test(input.keyword)
        ? extractYouTubeVideoId(input.keyword)
        : null;
      const settings = await call(input, { type: "check", search: !id });
      if (id) {
        const video = await ctx.youtube.info(id, settings.days);
        return [
          {
            id: { videoId: id },
            snippet: { title: video.title, channelTitle: video.channelTitle },
          },
        ];
      }
      if (input.keyword.includes("://"))
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cole um link de vídeo do YouTube válido.",
        });
      const query =
        input.keyword
          .toLocaleLowerCase("pt-BR")
          .replace(/\s+/g, " ")
          .replace(/ karaoke$/, "") + " karaoke";
      const key = "yt:" + settings.days + ":" + query;
      const hit =
        await ctx.cache.get<
          Awaited<ReturnType<typeof ctx.youtube.searchVideo>>
        >(key);
      if (hit) return hit;
      const items = await ctx.youtube.searchVideo(query, 24);
      await ctx.cache.set(key, items, settings.days * 86400);
      return items;
    }),
  add: publicProcedure
    .input(session.extend({ id: z.string().regex(/^[\w-]{11}$/) }))
    .mutation(async ({ input, ctx }) => {
      const settings = await call(input, { type: "check", search: false });
      const video = await ctx.youtube.info(input.id, settings.days);
      await call(input, { type: "add", video });
      return true;
    }),
});
