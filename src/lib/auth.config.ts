import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const isLoggedIn = !!auth?.user;
      const { pathname } = request.nextUrl;
      if (pathname.startsWith("/register")) {
        return Response.redirect(new URL("/login", request.nextUrl));
      }

      // ORION service-to-service: let API routes through; requireUser() validates key+user.
      const expectedOrionKey = (process.env.ORION_SERVICE_KEY ?? "").trim();
      const orionKey =
        request.headers.get("x-orion-service-key")?.trim() ||
        request.headers
          .get("authorization")
          ?.replace(/^Bearer\s+/i, "")
          .trim() ||
        "";
      const isOrionService =
        Boolean(expectedOrionKey) &&
        Boolean(orionKey) &&
        orionKey === expectedOrionKey;

      const isAuthPage = pathname.startsWith("/login");
      // Auth.js handlers + closed register endpoint stay public.
      const isPublicApi =
        pathname.startsWith("/api/auth") ||
        pathname === "/api/auth/register" ||
        pathname.startsWith("/api/auth/");

      const isProtectedApi =
        pathname.startsWith("/api/") && !isPublicApi;

      const isProtectedPage =
        pathname.startsWith("/dashboard") ||
        pathname.startsWith("/transactions") ||
        pathname.startsWith("/accounts") ||
        pathname.startsWith("/budget") ||
        pathname.startsWith("/debts") ||
        pathname.startsWith("/fixed-costs") ||
        pathname.startsWith("/goals") ||
        pathname.startsWith("/reports") ||
        pathname.startsWith("/insights") ||
        pathname.startsWith("/simulator") ||
        pathname.startsWith("/whatsapp") ||
        pathname.startsWith("/settings") ||
        pathname.startsWith("/alerts") ||
        pathname.startsWith("/payday");

      if (isAuthPage) {
        if (isLoggedIn) {
          return Response.redirect(new URL("/dashboard", request.nextUrl));
        }
        return true;
      }

      if (isProtectedApi && isOrionService) {
        return true;
      }

      if (isProtectedApi || isProtectedPage) {
        return isLoggedIn;
      }

      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.baseCurrency =
          (user as { baseCurrency?: string }).baseCurrency ?? "IDR";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.baseCurrency =
          (token.baseCurrency as string) ?? "IDR";
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
