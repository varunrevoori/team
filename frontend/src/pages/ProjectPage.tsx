import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import client from '../api/client';
import type { Project, Task, User } from '../types';
import { KanbanView } from '../components/projects/KanbanView';
import { CalendarView } from '../components/projects/CalendarView';
import { ListView } from '../components/projects/ListView';
import { TaskModal } from '../components/tasks/TaskModal';
import { TaskForm } from '../components/tasks/TaskForm';
import { Modal } from '../components/ui/Modal';
import { Spinner } from '../components/ui/Spinner';

type ViewMode = 'kanban' | 'calendar' | 'list';

export function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const storageKey = `tf_view_${projectId}`;
  const [view, setView] = useState<ViewMode>(() => {
    return (localStorage.getItem(storageKey) as ViewMode) || 'kanban';
  });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [showAddTask, setShowAddTask] = useState(false);
  const [addTaskStatus, setAddTaskStatus] = useState('TODO');
  const [showMembers, setShowMembers] = useState(false);
  const [filters, setFilters] = useState({ status: '', priority: '', search: '' });

  useEffect(() => { localStorage.setItem(storageKey, view); }, [view, storageKey]);

  const { data: project, isLoading: projectLoading } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: () => client.get(`/projects/${projectId}`).then((r) => r.data),
    enabled: !!projectId,
  });

  const { data: tasks = [], isLoading: tasksLoading } = useQuery<Task[]>({
    queryKey: ['tasks', projectId, filters],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.status) params.append('status', filters.status);
      if (filters.priority) params.append('priority', filters.priority);
      if (filters.search) params.append('search', filters.search);
      return client.get(`/tasks/project/${projectId}?${params}`).then((r) => r.data);
    },
    enabled: !!projectId,
  });

  const { data: allTasks = [] } = useQuery<Task[]>({
    queryKey: ['tasks', projectId],
    queryFn: () => client.get(`/tasks/project/${projectId}`).then((r) => r.data),
    enabled: !!projectId,
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ['users'],
    queryFn: () => client.get('/users').then((r) => r.data),
  });

  const addMember = useMutation({
    mutationFn: (userId: string) => client.post(`/projects/${projectId}/members`, { userId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });

  const removeMember = useMutation({
    mutationFn: (uid: string) => client.delete(`/projects/${projectId}/members/${uid}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });

  if (projectLoading || !project) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  const memberIds = project.members.map((m) => m.userId);
  const nonMembers = users.filter((u) => !memberIds.includes(u.id));

  const handleAddTask = (status: string) => {
    setAddTaskStatus(status);
    setShowAddTask(true);
  };

  return (
    <div className="p-6 flex flex-col gap-4 min-h-0 flex-1">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-1">
            <button onClick={() => navigate('/')} className="hover:text-blue-600">Dashboard</button>
            <span>/</span>
            <span className="text-gray-900 dark:text-gray-100 font-medium">{project.name}</span>
          </div>
          {project.description && (
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-2xl">{project.description}</p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1">
            {project.members.map((m) => (
              <div key={m.id} className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs" title={`${m.user.name} (${m.role})`}>
                {m.user.name.charAt(0).toUpperCase()}
              </div>
            ))}
            <button onClick={() => setShowMembers(true)} className="w-7 h-7 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center text-gray-600 dark:text-gray-300 text-xs hover:bg-gray-300 dark:hover:bg-gray-500">
              +
            </button>
          </div>
          <button onClick={() => setShowAddTask(true)} className="btn-primary">+ Add Task</button>
        </div>
      </div>

      {/* View toggle */}
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg w-fit">
        {(['kanban', 'calendar', 'list'] as ViewMode[]).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${view === v ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}
          >
            {v === 'kanban' ? '📋 Kanban' : v === 'calendar' ? '📅 Calendar' : '📃 List'}
          </button>
        ))}
      </div>

      {/* Views */}
      {tasksLoading ? (
        <div className="flex justify-center py-12"><Spinner size="lg" /></div>
      ) : (
        <>
          {view === 'kanban' && (
            <KanbanView
              tasks={tasks}
              projectId={projectId!}
              onTaskClick={setSelectedTaskId}
              onAddTask={handleAddTask}
            />
          )}
          {view === 'calendar' && (
            <CalendarView tasks={tasks} onTaskClick={setSelectedTaskId} />
          )}
          {view === 'list' && (
            <ListView
              tasks={tasks}
              projectId={projectId!}
              onTaskClick={setSelectedTaskId}
              filters={filters}
              onFilterChange={(f) => setFilters((prev) => ({ ...prev, ...f }))}
            />
          )}
        </>
      )}

      {/* Task modal */}
      <TaskModal taskId={selectedTaskId} onClose={() => setSelectedTaskId(null)} projectId={projectId!} />

      {/* Add task modal */}
      <Modal open={showAddTask} onClose={() => setShowAddTask(false)} title="New Task">
        <TaskForm projectId={projectId!} onClose={() => setShowAddTask(false)} initialStatus={addTaskStatus} />
      </Modal>

      {/* Members modal */}
      <Modal open={showMembers} onClose={() => setShowMembers(false)} title="Project Members" size="md">
        <div className="space-y-4">
          <div className="space-y-2">
            {project.members.map((m) => (
              <div key={m.id} className="flex items-center justify-between py-2 border-b border-gray-100 dark:border-gray-700">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm">
                    {m.user.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{m.user.name}</p>
                    <p className="text-xs text-gray-400">{m.user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded-full">{m.role}</span>
                  {m.role !== 'OWNER' && (
                    <button onClick={() => removeMember.mutate(m.userId)} className="text-gray-400 hover:text-red-500 text-xs">Remove</button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {nonMembers.length > 0 && (
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Add member:</p>
              <select className="input" onChange={(e) => { if (e.target.value) { addMember.mutate(e.target.value); e.target.value = ''; } }} defaultValue="">
                <option value="">Select a user...</option>
                {nonMembers.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
              </select>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
