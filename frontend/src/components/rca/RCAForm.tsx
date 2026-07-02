import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import client from '../../api/client';
import { Spinner } from '../ui/Spinner';

interface RCAFormProps {
  projectId: string;
  onClose: () => void;
}

export function RCAForm({ projectId, onClose }: RCAFormProps) {
  const [form, setForm] = useState({ title: '', description: '', severity: 'MEDIUM' });
  const qc = useQueryClient();

  const create = useMutation({
    mutationFn: () => client.post(`/rca/project/${projectId}`, form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rcas', projectId] });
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
        <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Brief incident description" required />
      </div>
      <div>
        <label className="label">Description</label>
        <textarea className="textarea" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What happened?" />
      </div>
      <div>
        <label className="label">Severity</label>
        <select className="input" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
          {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div className="flex gap-3 pt-2">
        <button type="submit" disabled={!form.title.trim() || create.isPending} className="btn-primary">
          {create.isPending ? <Spinner size="sm" /> : 'Create RCA'}
        </button>
        <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
      </div>
    </form>
  );
}
