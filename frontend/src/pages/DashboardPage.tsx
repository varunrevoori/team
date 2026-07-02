import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import client from '../api/client';
import type { Project } from '../types';
import { Modal } from '../components/ui/Modal';
import { Spinner } from '../components/ui/Spinner';
import { format } from 'date-fns';
import { useAuth } from '../context/AuthContext';

export function DashboardPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: projects = [], isLoading } = useQuery<Project[]>({
    queryKey: ['projects'],
    queryFn: () => client.get('/projects').then((r) => r.data),
  });

  const create = useMutation({
    mutationFn: () => client.post('/projects', form),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      setShowCreate(false);
      setForm({ name: '', description: '' });
      navigate(`/projects/${res.data.id}`);
    },
  });

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Dashboard</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Welcome back, {user?.name}</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary">+ New Project</button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner size="lg" /></div>
      ) : projects.length === 0 ? (
        <div className="card p-16 text-center">
          <div className="text-5xl mb-4">📋</div>
          <h2 className="text-xl font-semibold text-gray-700 dark:text-gray-300 mb-2">No projects yet</h2>
          <p className="text-gray-500 dark:text-gray-400 mb-6">Create your first project to get started</p>
          <button onClick={() => setShowCreate(true)} className="btn-primary">Create Project</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {projects.map((p) => {
            const taskCount = p._count?.tasks || 0;
            const rcaCount = p._count?.rcas || 0;
            const memberCount = p.members?.length || 0;
            return (
              <div
                key={p.id}
                onClick={() => navigate(`/projects/${p.id}`)}
                className="card p-5 cursor-pointer hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-lg">
                    {p.name.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-xs text-gray-400 dark:text-gray-500">
                    {format(new Date(p.updatedAt), 'MMM d')}
                  </span>
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-1">{p.name}</h3>
                {p.description && (
                  <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-2 mb-3">{p.description}</p>
                )}
                <div className="flex items-center gap-4 text-xs text-gray-400 dark:text-gray-500 mt-auto pt-3 border-t border-gray-100 dark:border-gray-700">
                  <span>📋 {taskCount} tasks</span>
                  <span>🔍 {rcaCount} RCAs</span>
                  <span>👥 {memberCount}</span>
                </div>
                <div className="flex items-center gap-1 mt-2">
                  {p.members?.slice(0, 4).map((m) => (
                    <div key={m.id} className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs" title={m.user.name}>
                      {m.user.name.charAt(0).toUpperCase()}
                    </div>
                  ))}
                  {(p.members?.length || 0) > 4 && (
                    <span className="text-xs text-gray-400 ml-1">+{(p.members?.length || 0) - 4}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Project">
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
          <div>
            <label className="label">Project Name *</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Platform Modernisation" required />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="textarea" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What is this project about?" />
          </div>
          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={!form.name.trim() || create.isPending} className="btn-primary">
              {create.isPending ? <Spinner size="sm" /> : 'Create Project'}
            </button>
            <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
