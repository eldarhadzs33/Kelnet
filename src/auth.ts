import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import type { UserRole } from "@/generated/prisma/enums";
import { db } from "@/server/db";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { checkRateLimit } from "@/server/rate-limit";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: UserRole;
      restaurantId: string | null;
    } & DefaultSession["user"];
  }
  interface User {
    role?: UserRole;
    restaurantId?: string | null;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    role?: UserRole;
    restaurantId?: string | null;
  }
}

class InvalidLogin extends CredentialsSignin {
  code = "invalid_credentials";
}
class TooManyAttempts extends CredentialsSignin {
  code = "rate_limited";
}

let dummyHashPromise: Promise<string> | null = null;
/** Real argon2 hash used for unknown emails so response timing does not reveal accounts. */
const dummyHash = () => (dummyHashPromise ??= hashPassword("smartorder-timing-equalizer"));

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 12 * 60 * 60 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) throw new InvalidLogin();
        const { email, password } = parsed.data;

        if (process.env.DISABLE_RATE_LIMIT !== "true" && !checkRateLimit(`login:${email}`, 8, 5 * 60_000)) {
          throw new TooManyAttempts();
        }

        const user = await db.user.findUnique({
          where: { email },
          include: {
            memberships: {
              where: { active: true, restaurant: { status: "ACTIVE" } },
              orderBy: { createdAt: "asc" },
              take: 1,
            },
          },
        });
        // Always run a hash verification to keep timing similar for unknown emails.
        const ok = await verifyPassword(user?.passwordHash ?? (await dummyHash()), password);
        if (!user || !ok || !user.active) throw new InvalidLogin();

        const membership = user.memberships[0];
        if (!user.isSuperAdmin && !membership) throw new InvalidLogin();

        await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.isSuperAdmin ? "SUPER_ADMIN" : membership!.role,
          restaurantId: user.isSuperAdmin ? null : membership!.restaurantId,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
        token.restaurantId = user.restaurantId ?? null;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.sub!;
      session.user.role = token.role!;
      session.user.restaurantId = token.restaurantId ?? null;
      return session;
    },
  },
});
