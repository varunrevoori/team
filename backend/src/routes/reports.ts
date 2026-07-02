import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

router.use(authenticate);

async function assertProjectMember(projectId: string, userId: string, res: Response): Promise<boolean> {
  const m = await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } } });
  if (!m) { res.status(403).json({ error: 'Not a project member' }); return false; }
  return true;
}

function escapeCSV(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCSV(rows: Record<string, unknown>[], headers: string[]): string {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCSV(row[h])).join(','));
  }
  return lines.join('\n');
}

router.get('/project/:projectId/export/tasks', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertProjectMember(req.params.projectId, req.user!.id, res))) return;

  const { status, assigneeId, priority, search } = req.query as Record<string, string>;
  const tasks = await prisma.task.findMany({
    where: {
      projectId: req.params.projectId,
      ...(status && { status }),
      ...(assigneeId && { assigneeId }),
      ...(priority && { priority }),
      ...(search && { title: { contains: search } }),
    },
    include: {
      assignee: { select: { name: true } },
      createdBy: { select: { name: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  const rows = tasks.map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    assignee: t.assignee?.name || '',
    createdBy: t.createdBy.name,
    dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : '',
    createdAt: t.createdAt.toISOString().slice(0, 10),
  }));

  const headers = ['id', 'title', 'status', 'priority', 'assignee', 'createdBy', 'dueDate', 'createdAt'];
  const csv = toCSV(rows, headers);

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="tasks.csv"');
  res.send(csv);
});

export default router;
