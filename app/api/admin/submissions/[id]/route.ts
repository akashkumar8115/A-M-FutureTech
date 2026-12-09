import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin';
import {
  addSubmissionNote,
  completeSubmissionFollowUp,
  deleteSubmission,
  listSubmissions,
  scheduleSubmissionFollowUp,
  updateSubmission,
} from '@/lib/submissions';
import { SHEET_NAMES } from '@/lib/constants';
import { deleteSheetRow, updateSheetRow } from '@/lib/google-sheets';

export const runtime = 'nodejs';

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  if (!isAdminAuthenticated()) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  const items = await listSubmissions();
  const item = items.find((entry) => entry.id === params.id);
  if (!item) return NextResponse.json({ success: false, message: 'Record not found.' }, { status: 404 });
  return NextResponse.json({ success: true, record: item });
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  if (!isAdminAuthenticated()) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, message: 'Invalid request body.' }, { status: 400 });

  let updated;
  if (body.action === 'note') {
    if (typeof body.text !== 'string' || !body.text.trim()) return NextResponse.json({ success: false, message: 'Note text is required.' }, { status: 400 });
    updated = await addSubmissionNote(params.id, body.text.trim());
  } else if (body.action === 'follow-up') {
    if (typeof body.dueAt !== 'string' || !body.dueAt.trim()) return NextResponse.json({ success: false, message: 'Follow-up date is required.' }, { status: 400 });
    updated = await scheduleSubmissionFollowUp(params.id, body.dueAt, typeof body.note === 'string' ? body.note : '');
  } else if (body.action === 'complete-follow-up') {
    if (typeof body.followUpId !== 'string') return NextResponse.json({ success: false, message: 'Follow-up ID is required.' }, { status: 400 });
    updated = await completeSubmissionFollowUp(params.id, body.followUpId);
  } else {
    const allowedPriorities = ['Low', 'Normal', 'High', 'Urgent'];
    if (body.priority && !allowedPriorities.includes(body.priority)) return NextResponse.json({ success: false, message: 'Invalid priority.' }, { status: 400 });
    updated = await updateSubmission(params.id, {
      data: body.data && typeof body.data === 'object' ? body.data : undefined,
      status: typeof body.status === 'string' ? body.status : undefined,
      priority: body.priority,
    });
  }
  if (!updated) return NextResponse.json({ success: false, message: 'Record not found.' }, { status: 404 });
  const sheet = updated.type === 'contact' ? SHEET_NAMES.contact : updated.type === 'quote' ? SHEET_NAMES.quote : SHEET_NAMES.careers;
  const sheetValues = body.status
    ? { ...updated.data, 'Lead Status': body.status, 'Recruitment Status': body.status, Status: body.status }
    : updated.data;
  if (body.action !== 'note' && body.action !== 'follow-up' && body.action !== 'complete-follow-up') {
    await updateSheetRow(sheet, params.id, sheetValues);
  }
  return NextResponse.json({ success: true, record: updated });
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  if (!isAdminAuthenticated()) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  const removed = await deleteSubmission(params.id);
  if (!removed) return NextResponse.json({ success: false, message: 'Record not found.' }, { status: 404 });
  const sheet = removed.type === 'contact' ? SHEET_NAMES.contact : removed.type === 'quote' ? SHEET_NAMES.quote : SHEET_NAMES.careers;
  await deleteSheetRow(sheet, params.id);
  return NextResponse.json({ success: true });
}
