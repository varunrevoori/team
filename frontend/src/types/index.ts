export interface User {
  id: string;
  email: string;
  name: string;
  themePreference: string;
  emailOptOut: boolean;
  createdAt?: string;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
  user: Pick<User, 'id' | 'name' | 'email'>;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  owner: Pick<User, 'id' | 'name' | 'email'>;
  members: ProjectMember[];
  createdAt: string;
  updatedAt: string;
  _count?: { tasks: number; rcas: number };
}

export interface TaskRelation {
  id: string;
  sourceTaskId: string;
  targetTaskId: string;
  type: string;
  sourceTask?: Pick<Task, 'id' | 'title' | 'status'>;
  targetTask?: Pick<Task, 'id' | 'title' | 'status'>;
}

export interface Task {
  id: string;
  projectId: string;
  parentTaskId?: string;
  title: string;
  description?: string;
  status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'BLOCKED' | 'DONE';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  assigneeId?: string;
  assignee?: Pick<User, 'id' | 'name' | 'email'>;
  createdById: string;
  createdBy: Pick<User, 'id' | 'name'>;
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
  blocking?: TaskRelation[];
  blockedBy?: TaskRelation[];
  subTasks?: Pick<Task, 'id' | 'title' | 'status'>[];
  _count?: { comments: number; attachments: number };
}

export interface Comment {
  id: string;
  content: string;
  authorId: string;
  author: Pick<User, 'id' | 'name' | 'email'>;
  taskId?: string;
  rcaId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  storagePath: string;
  taskId?: string;
  rcaId?: string;
  uploadedById: string;
  uploadedBy: Pick<User, 'id' | 'name'>;
  createdAt: string;
}

export interface RCASection {
  id: string;
  rcaId: string;
  type: 'TIMELINE' | 'CONTRIBUTING_FACTORS' | 'CORRECTIVE_ACTIONS' | 'PREVENTIVE_MEASURES';
  content: string;
}

export interface RCAReviewer {
  id: string;
  rcaId: string;
  reviewerId: string;
  reviewer: Pick<User, 'id' | 'name' | 'email'>;
}

export interface Review {
  id: string;
  rcaId: string;
  reviewerId: string;
  reviewer: Pick<User, 'id' | 'name'>;
  decision: 'APPROVED' | 'REJECTED';
  comment: string;
  createdAt: string;
}

export interface RCA {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'DRAFT' | 'UNDER_REVIEW' | 'CLOSED';
  createdById: string;
  createdBy: Pick<User, 'id' | 'name'>;
  sections?: RCASection[];
  reviewers?: RCAReviewer[];
  reviews?: Review[];
  comments?: Comment[];
  attachments?: Attachment[];
  createdAt: string;
  updatedAt: string;
  _count?: { comments: number };
}

export interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  entityId?: string;
  entityType?: string;
  createdAt: string;
}

export interface Analytics {
  tasksByStatus: Record<string, number>;
  workload: { userId: string; name: string; taskCount: number }[];
  velocity: { week: string; completed: number }[];
  rcaBySeverity: Record<string, number>;
  completionRate: number;
  total: number;
  done: number;
}
