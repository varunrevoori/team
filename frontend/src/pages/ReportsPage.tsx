import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import client from '../api/client';
import type { Analytics } from '../types';
import { Spinner } from '../components/ui/Spinner';
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  LineChart, Line,
} from 'recharts';

const STATUS_COLORS: Record<string, string> = {
  TODO: '#6b7280',
  IN_PROGRESS: '#3b82f6',
  IN_REVIEW: '#f59e0b',
  BLOCKED: '#ef4444',
  DONE: '#10b981',
};

const SEVERITY_COLORS: Record<string, string> = {
  LOW: '#6b7280',
  MEDIUM: '#3b82f6',
  HIGH: '#f59e0b',
  CRITICAL: '#ef4444',
};

export function ReportsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const { data: analytics, isLoading } = useQuery<Analytics>({
    queryKey: ['analytics', projectId],
    queryFn: () => client.get(`/projects/${projectId}/analytics`).then((r) => r.data),
    enabled: !!projectId,
  });

  const exportCSV = async () => {
    const resp = await client.get(`/reports/project/${projectId}/export/tasks`, { responseType: 'blob' });
    const url = URL.createObjectURL(resp.data);
    const a = document.createElement('a');
    a.href = url; a.download = 'tasks.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading || !analytics) {
    return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  }

  const statusPieData = Object.entries(analytics.tasksByStatus).map(([name, value]) => ({ name, value }));
  const severityPieData = Object.entries(analytics.rcaBySeverity).map(([name, value]) => ({ name, value }));

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-6">
        <button onClick={() => navigate(`/projects/${projectId}`)} className="hover:text-blue-600">Board</button>
        <span>/</span>
        <span className="text-gray-900 dark:text-gray-100 font-medium">Reports & Analytics</span>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-blue-600">{analytics.total}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">Total Tasks</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-green-600">{analytics.done}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">Completed</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-purple-600">{analytics.completionRate}%</div>
          <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">Completion Rate</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-orange-600">{Object.values(analytics.rcaBySeverity).reduce((a, b) => a + b, 0)}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">Total RCAs</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Task completion pie */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">Tasks by Status</h3>
          {statusPieData.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">No tasks yet</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={statusPieData} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, percent }) => `${name.replace('_', ' ')} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {statusPieData.map((entry) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#6b7280'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Workload bar chart */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">Team Workload</h3>
          {analytics.workload.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">No workload data</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={analytics.workload} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="taskCount" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Tasks" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Velocity line chart */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">Velocity (6 weeks)</h3>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={analytics.velocity} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="week" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="completed" stroke="#10b981" strokeWidth={2} dot={{ r: 4 }} name="Completed" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* RCA severity pie */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">RCA Severity Distribution</h3>
          {severityPieData.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">No RCAs yet</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={severityPieData} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, value }) => `${name} (${value})`}>
                  {severityPieData.map((entry) => (
                    <Cell key={entry.name} fill={SEVERITY_COLORS[entry.name] || '#6b7280'} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={exportCSV} className="btn-secondary">↓ Export All Tasks as CSV</button>
      </div>
    </div>
  );
}
