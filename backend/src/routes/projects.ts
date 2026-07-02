import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth';
import { logActivity } from '../services/activityService';
import { notifyMany } from '../services/notificationService';

const router = Router();
const prisma = new PrismaClient();

router.use(authenticate);

async function getProjectMemberIds(projectId: string): Promise<string[]> {
  const members = await prisma.projectMember.findMany({
    where: { projectId },
    select: { userId: true },
  });
  return members.map((m) => m.userId);
}

async function assertMember(projectId: string, userId: string, res: Response): Promise<boolean> {
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  if (!member) {
    res.status(403).json({ error: 'Not a project member' });
    return false;
  }
  return true;
}

async function assertAdminOrOwner(projectId: string, userId: string, res: Response): Promise<boolean> {
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  if (!member || (member.role !== 'OWNER' && member.role !== 'ADMIN')) {
    res.status(403).json({ error: 'Requires OWNER or ADMIN role' });
    return false;
  }
  return true;
}

router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  const projects = await prisma.project.findMany({
    where: { members: { some: { userId: req.user!.id } } },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
      _count: { select: { tasks: true, rcas: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
  res.json(projects);
});

router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  const { name, description } = req.body;
  if (!name) { res.status(400).json({ error: 'name is required' }); return; }
  const project = await prisma.project.create({
    data: {
      name,
      description,
      ownerId: req.user!.id,
      members: { create: { userId: req.user!.id, role: 'OWNER' } },
    },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });
  await logActivity(project.id, 'PROJECT', 'CREATED', req.user!.id, { name });
  res.status(201).json(project);
});

router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertMember(req.params.id, req.user!.id, res))) return;
  const project = await prisma.project.findUnique({
    where: { id: req.params.id },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
      _count: { select: { tasks: true, rcas: true } },
    },
  });
  if (!project) { res.status(404).json({ error: 'Project not found' }); return; }
  res.json(project);
});

router.put('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertAdminOrOwner(req.params.id, req.user!.id, res))) return;
  const { name, description } = req.body;
  const project = await prisma.project.update({
    where: { id: req.params.id },
    data: {
      ...(name !== undefined && { name }),
      ...(description !== undefined && { description }),
    },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });
  await logActivity(project.id, 'PROJECT', 'UPDATED', req.user!.id, { name });
  res.json(project);
});

router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: req.params.id, userId: req.user!.id } },
  });
  if (!member || member.role !== 'OWNER') {
    res.status(403).json({ error: 'Only the project owner can delete it' });
    return;
  }
  await prisma.project.delete({ where: { id: req.params.id } });
  res.status(204).send();
});

router.get('/:id/members', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertMember(req.params.id, req.user!.id, res))) return;
  const members = await prisma.projectMember.findMany({
    where: { projectId: req.params.id },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  res.json(members);
});

router.post('/:id/members', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertAdminOrOwner(req.params.id, req.user!.id, res))) return;
  const { userId, role } = req.body;
  if (!userId) { res.status(400).json({ error: 'userId is required' }); return; }
  const existing = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: req.params.id, userId } },
  });
  if (existing) { res.status(409).json({ error: 'User is already a member' }); return; }
  const member = await prisma.projectMember.create({
    data: { projectId: req.params.id, userId, role: role || 'MEMBER' },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  const project = await prisma.project.findUnique({ where: { id: req.params.id } });
  await notifyMany([userId], {
    type: 'PROJECT_INVITE',
    title: 'Added to project',
    message: `You have been added to project "${project?.name}"`,
    entityId: req.params.id,
    entityType: 'PROJECT',
  });
  res.status(201).json(member);
});

router.delete('/:id/members/:uid', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertAdminOrOwner(req.params.id, req.user!.id, res))) return;
  const { uid } = req.params;
  const target = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: req.params.id, userId: uid } },
  });
  if (!target) { res.status(404).json({ error: 'Member not found' }); return; }
  if (target.role === 'OWNER') { res.status(400).json({ error: 'Cannot remove project owner' }); return; }
  await prisma.projectMember.delete({
    where: { projectId_userId: { projectId: req.params.id, userId: uid } },
  });
  res.status(204).send();
});

router.get('/:id/analytics', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertMember(req.params.id, req.user!.id, res))) return;

  const tasks = await prisma.task.findMany({
    where: { projectId: req.params.id },
    select: { status: true, assigneeId: true, createdAt: true, updatedAt: true },
  });

  const rcas = await prisma.rCA.findMany({
    where: { projectId: req.params.id },
    select: { severity: true, status: true },
  });

  const tasksByStatus = tasks.reduce<Record<string, number>>((acc, t) => {
    acc[t.status] = (acc[t.status] || 0) + 1;
    return acc;
  }, {});

  const workloadMap: Record<string, number> = {};
  for (const t of tasks) {
    if (t.assigneeId) workloadMap[t.assigneeId] = (workloadMap[t.assigneeId] || 0) + 1;
  }

  const members = await prisma.projectMember.findMany({
    where: { projectId: req.params.id },
    include: { user: { select: { id: true, name: true } } },
  });
  const workload = members.map((m) => ({
    userId: m.userId,
    name: m.user.name,
    taskCount: workloadMap[m.userId] || 0,
  }));

  const now = new Date();
  const weeks: Record<string, number> = {};
  for (let i = 5; i >= 0; i--) {
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - i * 7);
    const label = `Week ${6 - i}`;
    weeks[label] = tasks.filter((t) => {
      const d = new Date(t.updatedAt);
      return t.status === 'DONE' && d >= weekStart && d < new Date(weekStart.getTime() + 7 * 86400000);
    }).length;
  }
  const velocity = Object.entries(weeks).map(([week, completed]) => ({ week, completed }));

  const rcaBySeverity = rcas.reduce<Record<string, number>>((acc, r) => {
    acc[r.severity] = (acc[r.severity] || 0) + 1;
    return acc;
  }, {});

  const total = tasks.length;
  const done = tasksByStatus['DONE'] || 0;
  const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;

  res.json({ tasksByStatus, workload, velocity, rcaBySeverity, completionRate, total, done });
});

export default router;
