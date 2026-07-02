import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import client from '../../api/client';
import type { Task, User } from '../../types';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { CommentSection } from './CommentSection';
import { AttachmentSection } from './AttachmentSection';
import { Spinner } from '../ui/Spinner';
import { format } from 'date-fns';

const STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DONE'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

interface TaskModalProps {
  taskId: string | null;
  onClose: () => void;
  projectId: string;
}

export function TaskModal({ taskId, onClose, projectId }: TaskModalProps) {
  const [activeTab, setActiveTab] = useState<'details' | 'comments' | 'attachments' | 'dependencies'>('details');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Partial<Task>>({});
  const [transitionError, setTransitionError] = useState('');
  const qc = useQueryClient();

  const { data: task, isLoading } = useQuery<Task>({
    queryKey: ['task', taskId],
    queryFn: () => client.get(`/tasks/${taskId}`).then((r) => r.data),
    enabled: !!taskId,
  });

  const { data: members = [] } = useQuery<{ user: User }[]>({
    queryKey: ['project-members', projectId],
    queryFn: () => client.get(`/projects/${projectId}/members`).then((r) => r.data),
  });

  const { data: allTasks = [] } = useQuery<Task[]>({
    queryKey: ['tasks', projectId],
    queryFn: () => client.get(`/tasks/project/${projectId}`).then((r) => r.data),
  });

  useEffect(() => {
    if (task) setForm({ title: task.title, description: task.description, status: task.status, priority: task.priority, assigneeId: task.assigneeId, dueDate: task.dueDate });
  }, [task]);

  const updateTask = useMutation({
    mutationFn: (data: Partial<Task>) => client.put(`/tasks/${taskId}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['task', taskId] });
      qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      setEditing(false);
      setTransitionError('');
    },
    onError: (err: { response?: { data?: { error?: string } } }) => {
      setTransitionError(err.response?.data?.error || 'Failed to update task');
    },
  });

  const addRelation = useMutation({
    mutationFn: (targetTaskId: string) => client.post(`/tasks/${taskId}/relations`, { targetTaskId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['task', taskId] }),
  });

  const removeRelation = useMutation({
    mutationFn: (rid: string) => client.delete(`/tasks/${taskId}/relations/${rid}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['task', taskId] }),
  });

  if (!taskId) return null;

  const tabs = [
    { key: 'details', label: 'Details' },
    { key: 'comments', label: `Comments${task?._count?.comments ? ` (${task._count.comments})` : ''}` },
    { key: 'attachments', label: `Attachments${task?._count?.attachments ? ` (${task._count.attachments})` : ''}` },
    { key: 'dependencies', label: 'Dependencies' },
  ] as const;

  return (
    <Modal open={!!taskId} onClose={onClose} size="xl">
      {isLoading ? (
        <div className="flex justify-center py-12"><Spinner size="lg" /></div>
      ) : task ? (
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-start gap-3">
            <div className="flex-1">
              {editing ? (
                <input className="input text-lg font-semibold" value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              ) : (
                <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{task.title}</h1>
              )}
              <p className="text-xs text-gray-400 mt-1">
                Created by {task.createdBy.name} · {format(new Date(task.createdAt), 'MMM d, yyyy')}
              </p>
            </div>
            <div className="flex gap-2">
              {editing ? (
                <>
                  <button onClick={() => updateTask.mutate(form)} disabled={updateTask.isPending} className="btn-primary text-sm">
                    {updateTask.isPending ? <Spinner size="sm" /> : 'Save'}
                  </button>
                  <button onClick={() => { setEditing(false); setTransitionError(''); }} className="btn-secondary text-sm">Cancel</button>
                </>
              ) : (
                <button onClick={() => setEditing(true)} className="btn-secondary text-sm">Edit</button>
              )}
            </div>
          </div>

          {transitionError && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 text-sm text-red-700 dark:text-red-400">
              {transitionError}
            </div>
          )}

          {/* Tabs */}
          <div className="border-b border-gray-200 dark:border-gray-700 flex gap-4">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`pb-2 text-sm font-medium border-b-2 transition-colors ${activeTab === t.key ? 'border-blue-600 text-blue-600 dark:text-blue-400' : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab content */}
          {activeTab === 'details' && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="label">Description</label>
                {editing ? (
                  <textarea className="textarea" rows={4} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                ) : (
                  <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap min-h-8">
                    {task.description || <span className="text-gray-400">No description</span>}
                  </p>
                )}
              </div>
              <div>
                <label className="label">Status</label>
                {editing ? (
                  <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Task['status'] })}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                  </select>
                ) : <Badge value={task.status} />}
              </div>
              <div>
                <label className="label">Priority</label>
                {editing ? (
                  <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Task['priority'] })}>
                    {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                ) : <Badge value={task.priority} />}
              </div>
              <div>
                <label className="label">Assignee</label>
                {editing ? (
                  <select className="input" value={form.assigneeId || ''} onChange={(e) => setForm({ ...form, assigneeId: e.target.value || undefined })}>
                    <option value="">Unassigned</option>
                    {members.map((m) => <option key={m.user.id} value={m.user.id}>{m.user.name}</option>)}
                  </select>
                ) : (
                  <p className="text-sm text-gray-700 dark:text-gray-300">{task.assignee?.name || 'Unassigned'}</p>
                )}
              </div>
              <div>
                <label className="label">Due Date</label>
                {editing ? (
                  <input type="date" className="input" value={form.dueDate ? form.dueDate.slice(0, 10) : ''} onChange={(e) => setForm({ ...form, dueDate: e.target.value || undefined })} />
                ) : (
                  <p className="text-sm text-gray-700 dark:text-gray-300">
                    {task.dueDate ? format(new Date(task.dueDate), 'MMM d, yyyy') : 'Not set'}
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'comments' && <CommentSection entityId={task.id} entityType="task" />}
          {activeTab === 'attachments' && <AttachmentSection taskId={task.id} />}

          {activeTab === 'dependencies' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">This task blocks:</h3>
                {task.blocking?.length === 0 && <p className="text-sm text-gray-400">None</p>}
                <div className="space-y-2">
                  {task.blocking?.map((r) => (
                    <div key={r.id} className="flex items-center justify-between bg-gray-50 dark:bg-gray-700/50 rounded-lg p-2">
                      <div>
                        <span className="text-sm text-gray-700 dark:text-gray-300">{r.targetTask?.title}</span>
                        <Badge value={r.targetTask?.status || ''} />
                      </div>
                      <button onClick={() => removeRelation.mutate(r.id)} className="text-gray-400 hover:text-red-500 text-xs">Remove</button>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Blocked by:</h3>
                {task.blockedBy?.length === 0 && <p className="text-sm text-gray-400">None</p>}
                <div className="space-y-1">
                  {task.blockedBy?.map((r) => (
                    <div key={r.id} className="flex items-center gap-2 bg-red-50 dark:bg-red-900/20 rounded-lg p-2">
                      <span className="text-sm text-gray-700 dark:text-gray-300">{r.sourceTask?.title}</span>
                      <Badge value={r.sourceTask?.status || ''} />
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Add dependency (this task blocks):</h3>
                <select
                  className="input"
                  onChange={(e) => { if (e.target.value) { addRelation.mutate(e.target.value); e.target.value = ''; } }}
                  defaultValue=""
                >
                  <option value="">Select a task to block...</option>
                  {allTasks
                    .filter((t) => t.id !== task.id && !task.blocking?.some((r) => r.targetTaskId === t.id))
                    .map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
