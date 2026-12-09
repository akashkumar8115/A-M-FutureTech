import { promises as fs } from 'fs';
import path from 'path';

export type SubmissionType = 'contact' | 'quote' | 'careers';

export type StoredSubmission = {
  id: string;
  type: SubmissionType;
  createdAt: string;
  updatedAt?: string;
  data: Record<string, string>;
  read: boolean;
  status?: string;
  priority?: 'Low' | 'Normal' | 'High' | 'Urgent';
  notes?: Array<{ id: string; text: string; createdAt: string }>;
  followUps?: Array<{ id: string; dueAt: string; note: string; completed: boolean; completedAt?: string; createdAt: string }>;
  activities?: Array<{ id: string; action: string; details: string; createdAt: string }>;
};

const filePath = path.join(process.cwd(), 'data', 'submissions.json');

async function readAll(): Promise<StoredSubmission[]> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAll(items: StoredSubmission[]) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(items, null, 2));
}

export async function saveSubmission(type: SubmissionType, data: Record<string, string>) {
  const items = await readAll();
  const stableId = data['Submission ID'];
  const fingerprint = JSON.stringify({
    type,
    fullName: data['Full Name'] || '',
    email: data.Email || data['Work Email'] || '',
    phone: data.Phone || data['Phone Number'] || '',
    details: data['Project Details'] || data.Message || data.Position || '',
  });
  const duplicate = items.find((item) =>
    item.type === type &&
    Date.now() - new Date(item.createdAt).getTime() < 10_000 &&
    JSON.stringify({
      type: item.type,
      fullName: item.data['Full Name'] || '',
      email: item.data.Email || item.data['Work Email'] || '',
      phone: item.data.Phone || item.data['Phone Number'] || '',
      details: item.data['Project Details'] || item.data.Message || item.data.Position || '',
    }) === fingerprint,
  );
  if (duplicate) return duplicate;
  const entry: StoredSubmission = {
    id: stableId || `${type}-${Date.now()}`,
    type,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    data,
    read: false,
    status: type === 'careers' ? 'New' : 'New',
    priority: 'Normal',
    notes: [],
    followUps: [],
    activities: [{ id: `activity-${Date.now()}`, action: 'Record created', details: 'Submitted through the website', createdAt: new Date().toISOString() }],
  };
  items.unshift(entry);
  await writeAll(items.slice(0, 500));
  return entry;
}

export async function listSubmissions() {
  return readAll();
}

export async function markSubmissionsRead() {
  const items = await readAll();
  await writeAll(items.map((item) => ({ ...item, read: true })));
}

export async function markSubmissionRead(id: string, read = true) {
  const items = await readAll();
  await writeAll(items.map((item) => (item.id === id ? { ...item, read, updatedAt: new Date().toISOString() } : item)));
  return items.find((item) => item.id === id);
}

export async function updateSubmission(
  id: string,
  patch: {
    data?: Record<string, string>;
    status?: string;
    priority?: 'Low' | 'Normal' | 'High' | 'Urgent';
  },
) {
  const items = await readAll();
  const now = new Date().toISOString();
  let updated: StoredSubmission | undefined;
  await writeAll(items.map((item) => {
    if (item.id !== id) return item;
    const activities = [...(item.activities || [])];
    if (patch.status && patch.status !== item.status) {
      activities.unshift({ id: `activity-${Date.now()}`, action: 'Status changed', details: `${item.status || 'New'} -> ${patch.status}`, createdAt: now });
    }
    if (patch.data) {
      activities.unshift({ id: `activity-${Date.now() + 1}`, action: 'Record updated', details: 'Submitted information was updated', createdAt: now });
    }
    updated = { ...item, ...patch, data: patch.data ? { ...item.data, ...patch.data } : item.data, updatedAt: now, activities };
    return updated;
  }));
  return updated;
}

export async function deleteSubmission(id: string) {
  const items = await readAll();
  const removed = items.find((item) => item.id === id);
  await writeAll(items.filter((item) => item.id !== id));
  return removed;
}

export async function addSubmissionNote(id: string, text: string) {
  const now = new Date().toISOString();
  const items = await readAll();
  let updated: StoredSubmission | undefined;
  await writeAll(items.map((item) => {
    if (item.id !== id) return item;
    const note = { id: `note-${Date.now()}`, text, createdAt: now };
    updated = {
      ...item,
      updatedAt: now,
      notes: [note, ...(item.notes || [])],
      activities: [{ id: `activity-${Date.now() + 1}`, action: 'Note added', details: 'Internal note added', createdAt: now }, ...(item.activities || [])],
    };
    return updated;
  }));
  return updated;
}

export async function scheduleSubmissionFollowUp(id: string, dueAt: string, note: string) {
  const now = new Date().toISOString();
  const items = await readAll();
  let updated: StoredSubmission | undefined;
  await writeAll(items.map((item) => {
    if (item.id !== id) return item;
    const followUp = { id: `follow-${Date.now()}`, dueAt, note, completed: false, createdAt: now };
    updated = {
      ...item,
      updatedAt: now,
      followUps: [followUp, ...(item.followUps || [])],
      activities: [{ id: `activity-${Date.now() + 1}`, action: 'Follow-up scheduled', details: `Scheduled for ${dueAt}`, createdAt: now }, ...(item.activities || [])],
    };
    return updated;
  }));
  return updated;
}

export async function completeSubmissionFollowUp(id: string, followUpId: string) {
  const now = new Date().toISOString();
  const items = await readAll();
  let updated: StoredSubmission | undefined;
  await writeAll(items.map((item) => {
    if (item.id !== id) return item;
    updated = {
      ...item,
      updatedAt: now,
      followUps: (item.followUps || []).map((followUp) => followUp.id === followUpId ? { ...followUp, completed: true, completedAt: now } : followUp),
      activities: [{ id: `activity-${Date.now()}`, action: 'Follow-up completed', details: 'Follow-up marked complete', createdAt: now }, ...(item.activities || [])],
    };
    return updated;
  }));
  return updated;
}
