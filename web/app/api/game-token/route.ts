import { NextRequest, NextResponse } from 'next/server';
import { auth, generateGameToken } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const user = session.user as any;
  const token = generateGameToken(user.id, user.isGuest || false);

  return NextResponse.json({
    token,
    userId: user.id,
    name: user.name,
    isGuest: user.isGuest || false,
  });
}
