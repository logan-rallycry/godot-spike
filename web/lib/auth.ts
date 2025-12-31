import NextAuth from 'next-auth';
import Discord from 'next-auth/providers/discord';
import Credentials from 'next-auth/providers/credentials';
import jwt from 'jsonwebtoken';

// Get JWT secret from environment or use a default for development
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Discord({
      clientId: process.env.DISCORD_CLIENT_ID,
      clientSecret: process.env.DISCORD_CLIENT_SECRET,
    }),
    // Guest login - creates a device-based session
    Credentials({
      id: 'guest',
      name: 'Guest',
      credentials: {
        deviceId: { label: 'Device ID', type: 'text' },
      },
      async authorize(credentials) {
        if (!credentials?.deviceId) {
          return null;
        }
        // Create a guest user based on device ID
        return {
          id: `guest_${credentials.deviceId}`,
          name: `Guest_${(credentials.deviceId as string).slice(0, 6)}`,
          email: null,
          image: null,
          isGuest: true,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, account }) {
      // Initial sign in
      if (user) {
        token.userId = user.id;
        token.isGuest = (user as any).isGuest || false;
        token.provider = account?.provider || 'guest';
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.userId;
        (session.user as any).isGuest = token.isGuest;
        (session.user as any).provider = token.provider;
      }
      return session;
    },
  },
  pages: {
    signIn: '/',
  },
  session: {
    strategy: 'jwt',
  },
});

// Generate a game token for WebSocket authentication
export function generateGameToken(userId: string, isGuest: boolean): string {
  return jwt.sign(
    {
      userId,
      isGuest,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24, // 24 hours
    },
    JWT_SECRET
  );
}

// Verify a game token (used by the socket server)
export function verifyGameToken(token: string): { userId: string; isGuest: boolean } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      userId: string;
      isGuest: boolean;
    };
    return decoded;
  } catch {
    return null;
  }
}
