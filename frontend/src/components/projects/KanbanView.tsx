import React, { useState } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import client from '../../api/client';
import type { Task } from '../../types';
import { TaskCard } from '../tasks/TaskCard';
import { Badge } from '../ui/Badge';

const COLUMNS = [
  { id: 'TODO', label: 'To Do' },
  { id: 'IN_PROGRESS', label: 'In Progress' },
  { id: 'IN_REVIEW', label: 'In Review' },
  { id: 'BLOCKED', label: 'Blocked' },
  { id: 'DONE', label: 'Done' },
];

interface KanbanViewProps {
  tasks: Task[];
  projectId: string;
  onTaskClick: (taskId: string) => void;
  onAddTask: (status: string) => void;
}

export function KanbanView({ tasks, projectId, onTaskClick, onAddTask }: KanbanViewProps) {
  const qc = useQueryClient();
  const [statusError, setStatusError] = useState('');

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      client.put(`/tasks/${id}`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      setStatusError('');
    },
    onError: (err: { response?: { data?: { error?: string } } }) => {
      setStatusError(err.response?.data?.error || 'Invalid status transition');
      qc.invalidateQueries({ queryKey: ['tasks', projectId] });
    },
  });

  const onDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    const taskId = result.draggableId;
    const newStatus = result.destination.droppableId;
    const task = tasks.find((t) => t.id === taskId);
    if (task && task.status !== newStatus) {
      updateStatus.mutate({ id: taskId, status: newStatus });
    }
  };

  const grouped = COLUMNS.reduce<Record<string, Task[]>>((acc, col) => {
    acc[col.id] = tasks.filter((t) => t.status === col.id);
    return acc;
  }, {});

  return (
    <div>
      {statusError && (
        <div className="mb-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-2 text-sm text-red-700 dark:text-red-400">
          {statusError}
        </div>
      )}
      <DragDropContext onDragEnd={onDragEnd}>
        <div className="flex gap-4 overflow-x-auto pb-4 min-h-[600px]">
          {COLUMNS.map((col) => (
            <div key={col.id} className="flex-shrink-0 w-64">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Badge value={col.id} label={col.label} />
                  <span className="text-xs text-gray-400 dark:text-gray-500 font-medium">
                    {grouped[col.id].length}
                  </span>
                </div>
                <button
                  onClick={() => onAddTask(col.id)}
                  className="text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 text-lg leading-none"
                  title={`Add task to ${col.label}`}
                >
                  +
                </button>
              </div>
              <Droppable droppableId={col.id}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={`min-h-24 rounded-xl p-2 space-y-2 transition-colors ${
                      snapshot.isDraggingOver ? 'bg-blue-50 dark:bg-blue-900/20' : 'bg-gray-100 dark:bg-gray-800/50'
                    }`}
                  >
                    {grouped[col.id].map((task, index) => (
                      <Draggable key={task.id} draggableId={task.id} index={index}>
                        {(prov, snap) => (
                          <div
                            ref={prov.innerRef}
                            {...prov.draggableProps}
                            {...prov.dragHandleProps}
                            className={snap.isDragging ? 'opacity-80 rotate-1' : ''}
                          >
                            <TaskCard task={task} onClick={() => onTaskClick(task.id)} />
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </div>
          ))}
        </div>
      </DragDropContext>
    </div>
  );
}
