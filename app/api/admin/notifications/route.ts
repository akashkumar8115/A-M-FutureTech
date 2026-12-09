import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin';
import { listSubmissions, markSubmissionRead, markSubmissionsRead } from '@/lib/submissions';

export const runtime = 'nodejs';

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  }
  const items = await listSubmissions();
  const notifications = items.map((item) => ({
    id: item.id,
    type: item.type === 'contact' ? 'CONTACT_NEW' : item.type === 'quote' ? 'QUOTE_NEW' : 'CAREER_NEW',
    createdAt: item.createdAt,
    read: item.read,
    data: item.data,
  }));
  return NextResponse.json({ success: true, notifications, unread: notifications.filter((item) => !item.read).length });
}

export async function POST(request: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  if (body.action === 'mark-all-read') {
    await markSubmissionsRead();
  } else if (body.id) {
    await markSubmissionRead(String(body.id), body.read !== false);
  } else {
    return NextResponse.json({ success: false, message: 'Invalid notification action.' }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}
