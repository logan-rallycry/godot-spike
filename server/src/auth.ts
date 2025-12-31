import jwt from 'jsonwebtoken';

// JWT secret should match the one used by the Next.js app
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const IS_DEV = process.env.NODE_ENV !== 'production';

// Log once on startup (without exposing the actual secret)
if (!process.env.JWT_SECRET) {
  console.log('[Auth] Warning: JWT_SECRET not set, using default (not secure for production)');
}

export interface TokenPayload {
  userId: string;
  isGuest: boolean;
  iat: number;
  exp: number;
}

export function verifyToken(token: string): TokenPayload | null {
  // Allow dev tokens in development mode (from Godot editor)
  if (IS_DEV && token.startsWith('dev_guest_')) {
    console.log('Allowing dev guest token:', token);
    return {
      userId: token,
      isGuest: true,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 86400,
    };
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
    return decoded;
  } catch (error) {
    console.error('Token verification failed:', error);
    return null;
  }
}

export function extractTokenFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  
  const parts = authHeader.split(' ');
  if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
    return parts[1];
  }
  
  return null;
}
