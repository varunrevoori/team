import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

router.use(authenticate);

router.get('/', async (_req: AuthRequest, res: Response): Promise<void> => {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, name: true },
    orderBy: { name: 'asc' },
  });
  res.json(users);
});

router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: { id: true, email: true, name: true, themePreference: true, emailOptOut: true, createdAt: true },
  });
  if (!user) { res.status(404).json({ error: 'User not found' }); return; }
  res.json(user);
});

router.put('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  if (req.user!.id !== req.params.id) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const { name, themePreference, emailOptOut } = req.body;
  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: {
      ...(name !== undefined && { name }),
      ...(themePreference !== undefined && { themePreference }),
      ...(emailOptOut !== undefined && { emailOptOut }),
    },
    select: { id: true, email: true, name: true, themePreference: true, emailOptOut: true },
  });
  res.json(user);
});

export default router;
