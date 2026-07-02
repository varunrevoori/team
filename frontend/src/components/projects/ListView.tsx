import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import client from '../../api/client';
import type { Task } from '../../types';
import { Badge } from '../ui/Badge';
import { format } from 'date-fns';

interface ListViewProps {
  tasks: Task[];
  projectId: string;
  onTaskClick: (taskId: string) => void;
  filters: { status: string; priority: string; search: string };
  onFilterChange: (f: Partial<{ status: string; priority: string; search: string }>) => void;
}

type SortKey = 'title' | 'status' | 'priority' | 'dueDate' | 'createdAt';

const PRIORITY_ORDER: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

export function ListView({ tasks, projectId, onTaskClick, filters, onFilterChange }: ListViewProps) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'createdAt', dir: 'desc' });
  const qc = useQueryClient();

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => client.put(`/tasks/${id}`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks', projectId] }),
  });

  const sorted = [...tasks].sort((a, b) => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    if (sort.key === 'priority') return dir * (PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
    if (sort.key === 'dueDate') {
      const ad = a.dueDate ? new Date(a.dueDate).getTime() : 0;
      const bd = b.dueDate ? new Date(b.dueDate).getTime() : 0;
      return dir * (ad - bd);
    }
    if (sort.key === 'createdAt') return dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const av = String(a[sort.key] || '');
    const bv = String(b[sort.key] || '');
    return dir * av.localeCompare(bv);
  });

  const handleSort = (key: SortKey) => {
    setSort((prev) => prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' });
  };

  const exportCSV = async () => {
    const params = new URLSearchParams();
    if (filters.status) params.append('status', filters.status);
    if (filters.priority) params.append('priority', filters.priority);
    if (filters.search) params.append('search', filters.search);
    const resp = await client.get(`/reports/project/${projectId}/export/tasks?${params}`, { responseType: 'blob' });
    const url = URL.createObjectURL(resp.data);
    const a = document.createElement('a');
    a.href = url; a.download = 'tasks.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const SortIcon = ({ k }: { k: SortKey }) => (
    <span className="ml-1 text-gray-400">
      {sort.key === k ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'}
    </span>
  );

  return (
    <div className="space-y-3">
      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="label">Search</label>
          <input className="input w-48" placeholder="Search tasks..." value={filters.search} onChange={(e) => onFilterChange({ search: e.target.value })} />
        </div>
        <div>
          <label className="label">Status</label>
          <select className="input w-36" value={filters.status} onChange={(e) => onFilterChange({ status: e.target.value })}>
            <option value="">All</option>
            {['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DONE'].map((s) => (
              <option key={s} value={s}>{s.replace('_', ' ')}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Priority</label>
          <select className="input w-32" value={filters.priority} onChange={(e) => onFilterChange({ priority: e.target.value })}>
            <option value="">All</option>
            {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <button onClick={exportCSV} className="btn-secondary text-sm">↓ Export CSV</button>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
                {([['title', 'Title'], ['status', 'Status'], ['priority', 'Priority'], ['dueDate', 'Due Date'], ['createdAt', 'Created']] as [SortKey, string][]).map(([key, label]) => (
                  <th key={key} className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400 cursor-pointer hover:text-gray-900 dark:hover:text-gray-200" onClick={() => handleSort(key)}>
                    {label}<SortIcon k={key} />
                  </th>
                ))}
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">Assignee</th>
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No tasks found</td></tr>
              )}
              {sorted.map((task) => {
                const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'DONE';
                return (
                  <tr key={task.id} className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer" onClick={() => onTaskClick(task.id)}>
                    <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100 max-w-xs">
                      <span className="truncate block">{task.title}</span>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={task.status}
                        onChange={(e) => updateStatus.mutate({ id: task.id, status: e.target.value })}
                        className="text-xs border-0 bg-transparent focus:ring-1 focus:ring-blue-500 rounded p-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DONE'].map((s) => (
                          <option key={s} value={s}>{s.replace('_', ' ')}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3"><Badge value={task.priority} /></td>
                    <td className={`px-4 py-3 text-xs ${isOverdue ? 'text-red-500 font-medium' : 'text-gray-500 dark:text-gray-400'}`}>
                      {task.dueDate ? format(new Date(task.dueDate), 'MMM d, yyyy') : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                      {format(new Date(task.createdAt), 'MMM d, yyyy')}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                      {task.assignee?.name || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-gray-400 dark:text-gray-500">{sorted.length} tasks</p>
    </div>
  );
}
