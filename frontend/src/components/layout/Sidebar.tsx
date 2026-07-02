import React from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import client from '../../api/client';
import type { Project } from '../../types';

export function Sidebar() {
  const { projectId } = useParams();

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['projects'],
    queryFn: () => client.get('/projects').then((r) => r.data),
  });

  const navItem = (to: string, label: string, icon: string) => (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
          isActive
            ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 font-medium'
            : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
        }`
      }
    >
      <span>{icon}</span> {label}
    </NavLink>
  );

  return (
    <aside className="w-56 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col p-3 gap-1 overflow-y-auto flex-shrink-0">
      <div className="px-3 py-2">
        <NavLink to="/" className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide hover:text-gray-600">
          Dashboard
        </NavLink>
      </div>

      <div className="px-3 pt-2 pb-1">
        <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide">Projects</span>
      </div>

      {projects.map((p) => (
        <NavLink
          key={p.id}
          to={`/projects/${p.id}`}
          className={({ isActive }) =>
            `flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors truncate ${
              isActive
                ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 font-medium'
                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`
          }
        >
          <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />
          <span className="truncate">{p.name}</span>
        </NavLink>
      ))}

      {projectId && (
        <div className="mt-3 border-t border-gray-200 dark:border-gray-700 pt-3 flex flex-col gap-1">
          <div className="px-3 pb-1">
            <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide">Current Project</span>
          </div>
          {navItem(`/projects/${projectId}`, 'Board', '📋')}
          {navItem(`/projects/${projectId}/rca`, 'RCA', '🔍')}
          {navItem(`/projects/${projectId}/reports`, 'Reports', '📊')}
        </div>
      )}
    </aside>
  );
}
