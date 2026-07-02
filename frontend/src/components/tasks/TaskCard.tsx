import React from 'react';
import { Badge } from '../ui/Badge';
import type { Task } from '../../types';
import { format } from 'date-fns';

interface TaskCardProps {
  task: Task;
  onClick: () => void;
  dragHandleProps?: Record<string, unknown>;
}

export function TaskCard({ task, onClick, dragHandleProps }: TaskCardProps) {
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'DONE';

  return (
    <div
      onClick={onClick}
      className="card p-3 cursor-pointer hover:shadow-md transition-shadow group"
      {...(dragHandleProps || {})}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 line-clamp-2 flex-1">{task.title}</p>
        <Badge value={task.priority} />
      </div>

      {task.description && (
        <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mb-2">{task.description}</p>
      )}

      <div className="flex items-center gap-2 flex-wrap mt-2">
        {task.assignee && (
          <div className="flex items-center gap-1">
            <div className="w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs">
              {task.assignee.name.charAt(0).toUpperCase()}
            </div>
            <span className="text-xs text-gray-500 dark:text-gray-400">{task.assignee.name.split(' ')[0]}</span>
          </div>
        )}
        {task.dueDate && (
          <span className={`text-xs ${isOverdue ? 'text-red-500 font-medium' : 'text-gray-400 dark:text-gray-500'}`}>
            📅 {format(new Date(task.dueDate), 'MMM d')}
          </span>
        )}
        {task._count && task._count.comments > 0 && (
          <span className="text-xs text-gray-400 dark:text-gray-500">💬 {task._count.comments}</span>
        )}
        {task._count && task._count.attachments > 0 && (
          <span className="text-xs text-gray-400 dark:text-gray-500">📎 {task._count.attachments}</span>
        )}
        {task.blockedBy && task.blockedBy.length > 0 && (
          <span className="text-xs text-red-500">🔒 blocked</span>
        )}
      </div>
    </div>
  );
}
