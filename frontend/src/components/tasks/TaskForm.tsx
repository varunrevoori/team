import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import client from '../../api/client';
import type { User } from '../../types';
import { Spinner } from '../ui/Spinner';

interface TaskFormProps {
  projectId: string;
  onClose: () => void;
  initialStatus?: string;
}

export function TaskForm({ projectId, onClose, initialStatus = 'TODO' }: TaskFormProps) {
  const [form, setForm] = useState({
    title: '',
    description: '',
    status: initialStatus,
    priority: 'MEDIUM',
    assigneeId: '',
    dueDate: '',
  });
  const qc = useQueryClient();

  const { data: members = [] } = useQuery<{ user: User }[]>({
    queryKey: ['project-members', projectId],
    queryFn: () => client.get(`/projects/${projectId}/members`).then((r) => r.data),
  });

  const create = useMutation({
    mutationFn: () => client.post(`/tasks/project/${projectId}`, {
      ...form,
      assigneeId: form.assigneeId || null,
      dueDate: form.dueDate || null,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    create.mutate();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="label">Title *</label>
        <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Task title" required />
      </div>
      <div>
        <label className="label">Description</label>
        <textarea className="textarea" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional description..." />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Status</label>
          <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            {['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DONE'].map((s) => (
              <option key={s} value={s}>{s.replace('_', ' ')}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Priority</label>
          <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
            {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Assignee</label>
          <select className="input" value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
            <option value="">Unassigned</option>
            {members.map((m) => <option key={m.user.id} value={m.user.id}>{m.user.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Due Date</label>
          <input type="date" className="input" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
        </div>
      </div>
      <div className="flex gap-3 pt-2">
        <button type="submit" disabled={!form.title.trim() || create.isPending} className="btn-primary">
          {create.isPending ? <Spinner size="sm" /> : 'Create Task'}
        </button>
        <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
      </div>
    </form>
  );
}
