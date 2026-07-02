import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  const hash = (p: string) => bcrypt.hash(p, 12);

  const alice = await prisma.user.upsert({
    where: { email: 'alice@teamflow.dev' },
    update: {},
    create: {
      email: 'alice@teamflow.dev',
      name: 'Alice Chen',
      passwordHash: await hash('password123'),
      themePreference: 'light',
    },
  });

  const bob = await prisma.user.upsert({
    where: { email: 'bob@teamflow.dev' },
    update: {},
    create: {
      email: 'bob@teamflow.dev',
      name: 'Bob Smith',
      passwordHash: await hash('password123'),
      themePreference: 'dark',
    },
  });

  const carol = await prisma.user.upsert({
    where: { email: 'carol@teamflow.dev' },
    update: {},
    create: {
      email: 'carol@teamflow.dev',
      name: 'Carol Davis',
      passwordHash: await hash('password123'),
    },
  });

  const project = await prisma.project.upsert({
    where: { id: 'seed-project-1' },
    update: {},
    create: {
      id: 'seed-project-1',
      name: 'Platform Modernisation',
      description: 'Migrate the monolith to a service-oriented architecture with improved observability.',
      ownerId: alice.id,
      members: {
        create: [
          { userId: alice.id, role: 'OWNER' },
          { userId: bob.id, role: 'ADMIN' },
          { userId: carol.id, role: 'MEMBER' },
        ],
      },
    },
  });

  const tasks = [
    { title: 'Audit current monolith dependencies', status: 'DONE', priority: 'HIGH', assigneeId: alice.id },
    { title: 'Design service boundary diagram', status: 'DONE', priority: 'HIGH', assigneeId: bob.id },
    { title: 'Set up CI/CD pipeline', status: 'IN_PROGRESS', priority: 'HIGH', assigneeId: carol.id },
    { title: 'Extract user service', status: 'IN_PROGRESS', priority: 'MEDIUM', assigneeId: alice.id },
    { title: 'Extract notification service', status: 'TODO', priority: 'MEDIUM', assigneeId: bob.id },
    { title: 'Implement distributed tracing', status: 'TODO', priority: 'LOW', assigneeId: carol.id },
    { title: 'Load test new services', status: 'TODO', priority: 'HIGH', assigneeId: null },
    { title: 'Update API documentation', status: 'IN_REVIEW', priority: 'LOW', assigneeId: bob.id },
  ];

  const createdTasks: string[] = [];
  for (const t of tasks) {
    const due = new Date();
    due.setDate(due.getDate() + Math.floor(Math.random() * 30) - 10);
    const task = await prisma.task.create({
      data: {
        projectId: project.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        assigneeId: t.assigneeId,
        dueDate: due,
        createdById: alice.id,
      },
    });
    createdTasks.push(task.id);
  }

  // Add a dependency: task 5 BLOCKS task 6
  if (createdTasks[4] && createdTasks[5]) {
    await prisma.taskRelation.upsert({
      where: { sourceTaskId_targetTaskId: { sourceTaskId: createdTasks[4], targetTaskId: createdTasks[5] } },
      update: {},
      create: { sourceTaskId: createdTasks[4], targetTaskId: createdTasks[5], type: 'BLOCKS' },
    });
  }

  // Add comments
  await prisma.comment.create({
    data: {
      content: 'Completed the dependency audit — 47 external packages, 12 internal modules.',
      authorId: alice.id,
      taskId: createdTasks[0],
    },
  });
  await prisma.comment.create({
    data: {
      content: '@Bob Smith please review the diagram in the shared drive before we proceed.',
      authorId: alice.id,
      taskId: createdTasks[1],
    },
  });

  // Create an RCA
  const rca = await prisma.rCA.create({
    data: {
      projectId: project.id,
      title: 'Payment service timeout — 2024-12-15',
      description: 'The payment service became unresponsive for 23 minutes causing order failures.',
      severity: 'HIGH',
      status: 'UNDER_REVIEW',
      createdById: alice.id,
      sections: {
        create: [
          {
            type: 'TIMELINE',
            content: '14:02 — First timeout alerts fired\n14:08 — On-call engineer paged\n14:15 — Root cause identified\n14:25 — Service restored',
          },
          {
            type: 'CONTRIBUTING_FACTORS',
            content: '1. Connection pool exhausted after a surge in retry storms\n2. No backpressure mechanism on the queue\n3. Alert threshold was set too high',
          },
          {
            type: 'CORRECTIVE_ACTIONS',
            content: '1. Increased connection pool size from 10 to 50\n2. Added exponential backoff to retry logic\n3. Restored service within SLA',
          },
          {
            type: 'PREVENTIVE_MEASURES',
            content: '1. Implement circuit breaker pattern\n2. Add load shedding\n3. Lower alert threshold to P95 latency > 500ms',
          },
        ],
      },
      reviewers: {
        create: [{ reviewerId: bob.id }, { reviewerId: carol.id }],
      },
    },
  });

  await prisma.review.create({
    data: {
      rcaId: rca.id,
      reviewerId: bob.id,
      decision: 'APPROVED',
      comment: 'Timeline is accurate and corrective actions are well scoped.',
    },
  });

  console.log('Seed complete.');
  console.log('Demo accounts:');
  console.log('  alice@teamflow.dev / password123');
  console.log('  bob@teamflow.dev   / password123');
  console.log('  carol@teamflow.dev / password123');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
