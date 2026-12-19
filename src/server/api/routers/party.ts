import { randomUUID } from "node:crypto";
import type { KaraokeParty } from "party";
import { log } from "next-axiom";
import { z } from "zod";
import { env } from "~/env";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";

export const partyRouter = createTRPCRouter({
  create: publicProcedure
    .input(
      z.object({
        name: z.string().trim().min(3).max(64),
        source: z
          .string()
          .regex(/^[a-zA-Z0-9]{6,32}$/)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      log.info("Creating party", { name: input.name });

      const token = randomUUID();
      let copy;
      if (input.source) {
        const old = await fetch(
          (process.env.PARTYKIT_INTERNAL_URL ?? env.NEXT_PUBLIC_PARTYKIT_URL) +
            "/party/" +
            input.source,
          { cache: "no-store" },
        );
        const previous = (await old.json()) as KaraokeParty;
        if (!previous?.legacy) throw new Error("Sala incompatível.");
        copy = await Promise.all(
          previous.playlist
            .slice(0, 150)
            .map(async (v) => ({
              ...(await ctx.youtube.info(v.id, 7)),
              singerName: v.singerName,
            })),
        );
      }
      const party = await ctx.db.party.createWithHash({ name: input.name });

      const res = await fetch(
        `${process.env.PARTYKIT_INTERNAL_URL ?? env.NEXT_PUBLIC_PARTYKIT_URL}/party/${party.hash}`,
        {
          method: "POST",
          body: JSON.stringify({ type: "create", token, copy }),
          headers: {
            "Content-Type": "application/json",
          },
        },
      );

      if (!res.ok) {
        await ctx.db.party.delete({ where: { id: party.id } });

        log.error("Failed to create party", { response: res });
        throw new Error("Failed to create party");
      }

      log.info("Party created", { party });
      return { ...party, token };
    }),

  getByHash: publicProcedure
    .input(z.object({ hash: z.string() }))
    .query(({ input, ctx }) => {
      const party = ctx.db.party.findUnique({ where: { hash: input.hash } });

      return party;
    }),
});
