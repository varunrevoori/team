import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authenticate, AuthRequest } from '../middleware/auth';
import { isValidTransition, VALID_STATUSES, VALID_PRIORITIES } from '../utils/taskRules';
import { logActivity } from '../services/activityService';
import { notify, notifyMany } from '../services/notificationService';
import { config } from '../config/env';

const router = Router();
const prisma = new PrismaClient();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});
const upload = multer({ storage, limits: { fileSize: config.maxFileSize } });

router.use(authenticate);

async function assertProjectMember(projectId: string, userId: string, res: Response): Promise<boolean> {
  const m = await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } } });
  if (!m) { res.status(403).json({ error: 'Not a project member' }); return false; }
  return true;
}

async function getProjectMemberIds(projectId: string): Promise<string[]> {
  const members = await prisma.projectMember.findMany({ where: { projectId }, select: { userId: true } });
  return members.map((m) => m.userId);
}

// Project task routes
router.get('/project/:projectId', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertProjectMember(req.params.projectId, req.user!.id, res))) return;
  const { status, assigneeId, search, priority } = req.query as Record<string, string>;
  const tasks = await prisma.task.findMany({
    where: {
      projectId: req.params.projectId,
      ...(status && { status }),
      ...(assigneeId && { assigneeId }),
      ...(priority && { priority }),
      ...(search && { title: { contains: search } }),
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true } },
      blocking: { include: { targetTask: { select: { id: true, title: true, status: true } } } },
      blockedBy: { include: { sourceTask: { select: { id: true, title: true, status: true } } } },
      _count: { select: { comments: true, attachments: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  res.json(tasks);
});

router.post('/project/:projectId', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertProjectMember(req.params.projectId, req.user!.id, res))) return;
  const { title, description, status, priority, assigneeId, dueDate, parentTaskId } = req.body;
  if (!title) { res.status(400).json({ error: 'title is required' }); return; }
  if (status && !VALID_STATUSES.includes(status)) { res.status(400).json({ error: 'Invalid status' }); return; }
  if (priority && !VALID_PRIORITIES.includes(priority)) { res.status(400).json({ error: 'Invalid priority' }); return; }

  const task = await prisma.task.create({
    data: {
      projectId: req.params.projectId,
      title,
      description,
      status: status || 'TODO',
      priority: priority || 'MEDIUM',
      assigneeId: assigneeId || null,
      dueDate: dueDate ? new Date(dueDate) : null,
      parentTaskId: parentTaskId || null,
      createdById: req.user!.id,
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true } },
    },
  });

  await logActivity(task.id, 'TASK', 'CREATED', req.user!.id, { title, projectId: req.params.projectId });

  if (assigneeId && assigneeId !== req.user!.id) {
    await notify({
      userId: assigneeId,
      type: 'TASK_ASSIGNED',
      title: 'Task assigned to you',
      message: `You have been assigned to "${task.title}"`,
      entityId: task.id,
      entityType: 'TASK',
    });
  }

  res.status(201).json(task);
});

router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  const task = await prisma.task.findUnique({
    where: { id: req.params.id },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true } },
      blocking: { include: { targetTask: { select: { id: true, title: true, status: true } } } },
      blockedBy: { include: { sourceTask: { select: { id: true, title: true, status: true } } } },
      subTasks: { select: { id: true, title: true, status: true } },
      _count: { select: { comments: true, attachments: true } },
    },
  });
  if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
  if (!(await assertProjectMember(task.projectId, req.user!.id, res))) return;
  res.json(task);
});

router.put('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!existing) { res.status(404).json({ error: 'Task not found' }); return; }
  if (!(await assertProjectMember(existing.projectId, req.user!.id, res))) return;

  const { title, description, status, priority, assigneeId, dueDate } = req.body;

  if (status && status !== existing.status) {
    if (!isValidTransition(existing.status, status)) {
      res.status(422).json({ error: `Invalid status transition: ${existing.status} → ${status}` });
      return;
    }
  }

  const oldAssignee = existing.assigneeId;
  const task = await prisma.task.update({
    where: { id: req.params.id },
    data: {
      ...(title !== undefined && { title }),
      ...(description !== undefined && { description }),
      ...(status !== undefined && { status }),
      ...(priority !== undefined && { priority }),
      ...(assigneeId !== undefined && { assigneeId: assigneeId || null }),
      ...(dueDate !== undefined && { dueDate: dueDate ? new Date(dueDate) : null }),
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true } },
    },
  });

  await logActivity(task.id, 'TASK', 'UPDATED', req.user!.id, {
    changes: { status: status !== existing.status ? { from: existing.status, to: status } : undefined },
  });

  if (status && status !== existing.status) {
    const memberIds = await getProjectMemberIds(existing.projectId);
    await notifyMany(memberIds.filter((id) => id !== req.user!.id), {
      type: 'TASK_STATUS_CHANGED',
      title: 'Task status updated',
      message: `"${task.title}" moved from ${existing.status} to ${status}`,
      entityId: task.id,
      entityType: 'TASK',
    });
  }

  if (assigneeId && assigneeId !== oldAssignee && assigneeId !== req.user!.id) {
    await notify({
      userId: assigneeId,
      type: 'TASK_ASSIGNED',
      title: 'Task assigned to you',
      message: `You have been assigned to "${task.title}"`,
      entityId: task.id,
      entityType: 'TASK',
    });
  }

  res.json(task);
});

router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  const task = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
  if (!(await assertProjectMember(task.projectId, req.user!.id, res))) return;
  await prisma.task.delete({ where: { id: req.params.id } });
  res.status(204).send();
});

// Comments
router.get('/:id/comments', async (req: AuthRequest, res: Response): Promise<void> => {
  const task = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
  if (!(await assertProjectMember(task.projectId, req.user!.id, res))) return;
  const comments = await prisma.comment.findMany({
    where: { taskId: req.params.id },
    include: { author: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json(comments);
});

router.post('/:id/comments', async (req: AuthRequest, res: Response): Promise<void> => {
  const task = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
  if (!(await assertProjectMember(task.projectId, req.user!.id, res))) return;
  const { content } = req.body;
  if (!content) { res.status(400).json({ error: 'content is required' }); return; }
  const comment = await prisma.comment.create({
    data: { content, authorId: req.user!.id, taskId: req.params.id },
    include: { author: { select: { id: true, name: true, email: true } } },
  });

  const mentionRegex = /@(\w+)/g;
  const mentioned: string[] = [];
  let match;
  while ((match = mentionRegex.exec(content)) !== null) mentioned.push(match[1]);

  if (mentioned.length) {
    const users = await prisma.user.findMany({ where: { name: { in: mentioned } } });
    await notifyMany(users.map((u) => u.id).filter((id) => id !== req.user!.id), {
      type: 'MENTION',
      title: 'You were mentioned',
      message: `${req.user!.name} mentioned you in a comment on "${task.title}"`,
      entityId: task.id,
      entityType: 'TASK',
    });
  }

  res.status(201).json(comment);
});

// Attachments
router.get('/:id/attachments', async (req: AuthRequest, res: Response): Promise<void> => {
  const task = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
  if (!(await assertProjectMember(task.projectId, req.user!.id, res))) return;
  const attachments = await prisma.attachment.findMany({
    where: { taskId: req.params.id },
    include: { uploadedBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json(attachments);
});

router.post('/:id/attachments', upload.single('file'), async (req: AuthRequest, res: Response): Promise<void> => {
  const task = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
  if (!(await assertProjectMember(task.projectId, req.user!.id, res))) return;
  if (!req.file) { res.status(400).json({ error: 'No file uploaded' }); return; }

  const attachment = await prisma.attachment.create({
    data: {
      filename: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      storagePath: req.file.filename,
      taskId: req.params.id,
      uploadedById: req.user!.id,
    },
    include: { uploadedBy: { select: { id: true, name: true } } },
  });
  res.status(201).json(attachment);
});

// Task relations
router.post('/:id/relations', async (req: AuthRequest, res: Response): Promise<void> => {
  const task = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
  if (!(await assertProjectMember(task.projectId, req.user!.id, res))) return;
  const { targetTaskId, type } = req.body;
  if (!targetTaskId) { res.status(400).json({ error: 'targetTaskId is required' }); return; }
  if (targetTaskId === req.params.id) { res.status(400).json({ error: 'A task cannot depend on itself' }); return; }

  const existing = await prisma.taskRelation.findUnique({
    where: { sourceTaskId_targetTaskId: { sourceTaskId: req.params.id, targetTaskId } },
  });
  if (existing) { res.status(409).json({ error: 'Relation already exists' }); return; }

  const relation = await prisma.taskRelation.create({
    data: { sourceTaskId: req.params.id, targetTaskId, type: type || 'BLOCKS' },
  });
  res.status(201).json(relation);
});

router.delete('/:id/relations/:rid', async (req: AuthRequest, res: Response): Promise<void> => {
  const relation = await prisma.taskRelation.findUnique({ where: { id: req.params.rid } });
  if (!relation) { res.status(404).json({ error: 'Relation not found' }); return; }
  const task = await prisma.task.findUnique({ where: { id: relation.sourceTaskId } });
  if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
  if (!(await assertProjectMember(task.projectId, req.user!.id, res))) return;
  await prisma.taskRelation.delete({ where: { id: req.params.rid } });
  res.status(204).send();
});

// Attachment download
router.get('/attachments/:aid/download', async (req: AuthRequest, res: Response): Promise<void> => {
  const attachment = await prisma.attachment.findUnique({ where: { id: req.params.aid } });
  if (!attachment) { res.status(404).json({ error: 'Attachment not found' }); return; }
  const filePath = path.join(process.cwd(), config.uploadDir, attachment.storagePath);
  if (!fs.existsSync(filePath)) { res.status(404).json({ error: 'File not found on disk' }); return; }
  res.setHeader('Content-Disposition', `attachment; filename="${attachment.filename}"`);
  res.setHeader('Content-Type', attachment.mimeType);
  res.sendFile(filePath);
});

router.delete('/attachments/:aid', async (req: AuthRequest, res: Response): Promise<void> => {
  const attachment = await prisma.attachment.findUnique({ where: { id: req.params.aid } });
  if (!attachment) { res.status(404).json({ error: 'Attachment not found' }); return; }
  const filePath = path.join(process.cwd(), config.uploadDir, attachment.storagePath);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  await prisma.attachment.delete({ where: { id: req.params.aid } });
  res.status(204).send();
});

export default router;
