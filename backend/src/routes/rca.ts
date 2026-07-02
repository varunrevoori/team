import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authenticate, AuthRequest } from '../middleware/auth';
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

const VALID_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

async function assertProjectMember(projectId: string, userId: string, res: Response): Promise<boolean> {
  const m = await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } } });
  if (!m) { res.status(403).json({ error: 'Not a project member' }); return false; }
  return true;
}

async function getProjectMemberIds(projectId: string): Promise<string[]> {
  const members = await prisma.projectMember.findMany({ where: { projectId }, select: { userId: true } });
  return members.map((m) => m.userId);
}

router.get('/project/:projectId', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertProjectMember(req.params.projectId, req.user!.id, res))) return;
  const { status } = req.query as Record<string, string>;
  const rcas = await prisma.rCA.findMany({
    where: { projectId: req.params.projectId, ...(status && { status }) },
    include: {
      createdBy: { select: { id: true, name: true } },
      reviewers: { include: { reviewer: { select: { id: true, name: true } } } },
      reviews: { select: { reviewerId: true, decision: true } },
      _count: { select: { comments: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(rcas);
});

router.post('/project/:projectId', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!(await assertProjectMember(req.params.projectId, req.user!.id, res))) return;
  const { title, description, severity } = req.body;
  if (!title) { res.status(400).json({ error: 'title is required' }); return; }
  if (severity && !VALID_SEVERITIES.includes(severity)) {
    res.status(400).json({ error: 'Invalid severity' }); return;
  }
  const rca = await prisma.rCA.create({
    data: {
      projectId: req.params.projectId,
      title,
      description,
      severity: severity || 'MEDIUM',
      createdById: req.user!.id,
      sections: {
        create: [
          { type: 'TIMELINE', content: '' },
          { type: 'CONTRIBUTING_FACTORS', content: '' },
          { type: 'CORRECTIVE_ACTIONS', content: '' },
          { type: 'PREVENTIVE_MEASURES', content: '' },
        ],
      },
    },
    include: {
      createdBy: { select: { id: true, name: true } },
      sections: true,
      reviewers: { include: { reviewer: { select: { id: true, name: true } } } },
    },
  });
  await logActivity(rca.id, 'RCA', 'CREATED', req.user!.id, { title });
  res.status(201).json(rca);
});

router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({
    where: { id: req.params.id },
    include: {
      createdBy: { select: { id: true, name: true } },
      sections: { orderBy: { type: 'asc' } },
      reviewers: { include: { reviewer: { select: { id: true, name: true, email: true } } } },
      reviews: { include: { reviewer: { select: { id: true, name: true } } } },
      comments: { include: { author: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } },
      attachments: { include: { uploadedBy: { select: { id: true, name: true } } } },
    },
  });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (!(await assertProjectMember(rca.projectId, req.user!.id, res))) return;
  res.json(rca);
});

router.put('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({ where: { id: req.params.id } });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (!(await assertProjectMember(rca.projectId, req.user!.id, res))) return;
  if (rca.status !== 'DRAFT') { res.status(400).json({ error: 'Only DRAFT RCAs can be edited' }); return; }

  const { title, description, severity, sections } = req.body;
  const updated = await prisma.rCA.update({
    where: { id: req.params.id },
    data: {
      ...(title !== undefined && { title }),
      ...(description !== undefined && { description }),
      ...(severity !== undefined && { severity }),
    },
    include: { sections: true },
  });

  if (sections && Array.isArray(sections)) {
    for (const section of sections) {
      await prisma.rCASection.updateMany({
        where: { rcaId: req.params.id, type: section.type },
        data: { content: section.content },
      });
    }
  }

  res.json(updated);
});

router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({ where: { id: req.params.id } });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (rca.createdById !== req.user!.id) { res.status(403).json({ error: 'Only the creator can delete this RCA' }); return; }
  if (rca.status !== 'DRAFT') { res.status(400).json({ error: 'Only DRAFT RCAs can be deleted' }); return; }
  await prisma.rCA.delete({ where: { id: req.params.id } });
  res.status(204).send();
});

router.post('/:id/submit', async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({
    where: { id: req.params.id },
    include: { reviewers: true },
  });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (!(await assertProjectMember(rca.projectId, req.user!.id, res))) return;
  if (rca.status !== 'DRAFT') { res.status(400).json({ error: 'RCA is not in DRAFT status' }); return; }
  if (rca.reviewers.length === 0) { res.status(400).json({ error: 'At least one reviewer must be assigned before submitting' }); return; }

  const updated = await prisma.rCA.update({
    where: { id: req.params.id },
    data: { status: 'UNDER_REVIEW' },
  });

  await logActivity(rca.id, 'RCA', 'SUBMITTED', req.user!.id, {});
  const reviewerIds = rca.reviewers.map((r) => r.reviewerId);
  await notifyMany(reviewerIds, {
    type: 'RCA_REVIEW_REQUESTED',
    title: 'RCA review requested',
    message: `Review requested for RCA: "${rca.title}"`,
    entityId: rca.id,
    entityType: 'RCA',
  });

  res.json(updated);
});

router.post('/:id/reviewers', async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({ where: { id: req.params.id } });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (!(await assertProjectMember(rca.projectId, req.user!.id, res))) return;
  if (rca.status !== 'DRAFT') { res.status(400).json({ error: 'Reviewers can only be assigned to DRAFT RCAs' }); return; }
  const { reviewerId } = req.body;
  if (!reviewerId) { res.status(400).json({ error: 'reviewerId is required' }); return; }

  const existing = await prisma.rCAReviewer.findUnique({
    where: { rcaId_reviewerId: { rcaId: req.params.id, reviewerId } },
  });
  if (existing) { res.status(409).json({ error: 'Reviewer already assigned' }); return; }

  const r = await prisma.rCAReviewer.create({
    data: { rcaId: req.params.id, reviewerId },
    include: { reviewer: { select: { id: true, name: true, email: true } } },
  });
  res.status(201).json(r);
});

router.delete('/:id/reviewers/:uid', async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({ where: { id: req.params.id } });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (!(await assertProjectMember(rca.projectId, req.user!.id, res))) return;
  if (rca.status !== 'DRAFT') { res.status(400).json({ error: 'Reviewers can only be removed from DRAFT RCAs' }); return; }
  await prisma.rCAReviewer.deleteMany({ where: { rcaId: req.params.id, reviewerId: req.params.uid } });
  res.status(204).send();
});

router.get('/:id/reviews', async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({ where: { id: req.params.id } });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (!(await assertProjectMember(rca.projectId, req.user!.id, res))) return;
  const reviews = await prisma.review.findMany({
    where: { rcaId: req.params.id },
    include: { reviewer: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json(reviews);
});

router.post('/:id/reviews', async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({
    where: { id: req.params.id },
    include: { reviewers: true },
  });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (rca.status !== 'UNDER_REVIEW') { res.status(400).json({ error: 'RCA is not under review' }); return; }

  const isReviewer = rca.reviewers.some((r) => r.reviewerId === req.user!.id);
  if (!isReviewer) { res.status(403).json({ error: 'You are not assigned as a reviewer' }); return; }

  const existing = await prisma.review.findUnique({
    where: { rcaId_reviewerId: { rcaId: req.params.id, reviewerId: req.user!.id } },
  });
  if (existing) { res.status(409).json({ error: 'You have already submitted a review' }); return; }

  const { decision, comment } = req.body;
  if (!decision || !['APPROVED', 'REJECTED'].includes(decision)) {
    res.status(400).json({ error: 'decision must be APPROVED or REJECTED' }); return;
  }
  if (!comment || !comment.trim()) { res.status(400).json({ error: 'comment is required' }); return; }

  const review = await prisma.review.create({
    data: { rcaId: req.params.id, reviewerId: req.user!.id, decision, comment },
    include: { reviewer: { select: { id: true, name: true } } },
  });

  await logActivity(rca.id, 'RCA', 'REVIEWED', req.user!.id, { decision });

  // Check if all reviewers have decided
  const allReviews = await prisma.review.findMany({ where: { rcaId: req.params.id } });
  const allDecided = rca.reviewers.every((r) => allReviews.some((rev) => rev.reviewerId === r.reviewerId));

  if (allDecided) {
    await prisma.rCA.update({ where: { id: req.params.id }, data: { status: 'CLOSED' } });
    const memberIds = await getProjectMemberIds(rca.projectId);
    await notifyMany(memberIds, {
      type: 'RCA_CLOSED',
      title: 'RCA closed',
      message: `RCA "${rca.title}" has been closed after all reviews`,
      entityId: rca.id,
      entityType: 'RCA',
    });
  } else {
    const memberIds = await getProjectMemberIds(rca.projectId);
    await notifyMany(memberIds.filter((id) => id !== req.user!.id), {
      type: 'RCA_REVIEW_SUBMITTED',
      title: 'RCA review submitted',
      message: `${req.user!.name} ${decision.toLowerCase()} the RCA "${rca.title}"`,
      entityId: rca.id,
      entityType: 'RCA',
    });
  }

  res.status(201).json(review);
});

router.post('/:id/comments', async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({ where: { id: req.params.id } });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (!(await assertProjectMember(rca.projectId, req.user!.id, res))) return;
  const { content } = req.body;
  if (!content) { res.status(400).json({ error: 'content is required' }); return; }
  const comment = await prisma.comment.create({
    data: { content, authorId: req.user!.id, rcaId: req.params.id },
    include: { author: { select: { id: true, name: true, email: true } } },
  });
  res.status(201).json(comment);
});

router.post('/:id/attachments', upload.single('file'), async (req: AuthRequest, res: Response): Promise<void> => {
  const rca = await prisma.rCA.findUnique({ where: { id: req.params.id } });
  if (!rca) { res.status(404).json({ error: 'RCA not found' }); return; }
  if (!(await assertProjectMember(rca.projectId, req.user!.id, res))) return;
  if (!req.file) { res.status(400).json({ error: 'No file uploaded' }); return; }
  const attachment = await prisma.attachment.create({
    data: {
      filename: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      storagePath: req.file.filename,
      rcaId: req.params.id,
      uploadedById: req.user!.id,
    },
    include: { uploadedBy: { select: { id: true, name: true } } },
  });
  res.status(201).json(attachment);
});

export default router;
