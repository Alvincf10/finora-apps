import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { loginSchema } from "@/lib/validations";
import { authConfig } from "@/lib/auth.config";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { reportOrionAccess } from "@/lib/orion-access";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  trustHost: true,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const emailKey = parsed.data.email.toLowerCase();
        const ip =
          request instanceof Request ? clientIp(request) : "unknown";
        const userAgent =
          request instanceof Request
            ? request.headers.get("user-agent")
            : null;

        // Dual bucket: per-email (credential stuffing one account) + per-IP (spray).
        if (!checkRateLimit(`login:email:${emailKey}`, 8, 15 * 60_000)) {
          await reportOrionAccess({
            event: "login.fail",
            actor: emailKey,
            ip,
            userAgent,
            reason: "rate_limited",
          });
          return null;
        }
        if (!checkRateLimit(`login:ip:${ip}`, 30, 15 * 60_000)) {
          await reportOrionAccess({
            event: "login.fail",
            actor: emailKey,
            ip,
            userAgent,
            reason: "rate_limited",
          });
          return null;
        }

        await connectDB();
        const user = await User.findOne({ email: emailKey });
        if (!user) {
          await reportOrionAccess({
            event: "login.fail",
            actor: emailKey,
            ip,
            userAgent,
            reason: "invalid_credentials",
          });
          return null;
        }

        const valid = await bcrypt.compare(
          parsed.data.password,
          user.passwordHash
        );
        if (!valid) {
          await reportOrionAccess({
            event: "login.fail",
            actor: emailKey,
            ip,
            userAgent,
            reason: "invalid_credentials",
          });
          return null;
        }

        await reportOrionAccess({
          event: "login.success",
          actor: user.email,
          ip,
          userAgent,
        });

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          image: user.image ?? undefined,
          baseCurrency: user.baseCurrency,
        };
      },
    }),
  ],
});
