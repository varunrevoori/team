import React, { useState } from 'react';
import { Calendar, dateFnsLocalizer, Event } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import { enUS } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import type { Task } from '../../types';
import { Badge } from '../ui/Badge';

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales: { 'en-US': enUS },
});

interface CalEvent extends Event {
  taskId: string;
  status: string;
  priority: string;
}

interface CalendarViewProps {
  tasks: Task[];
  onTaskClick: (taskId: string) => void;
}

const STATUS_BG: Record<string, string> = {
  TODO: '#6b7280',
  IN_PROGRESS: '#3b82f6',
  IN_REVIEW: '#f59e0b',
  BLOCKED: '#ef4444',
  DONE: '#10b981',
};

export function CalendarView({ tasks, onTaskClick }: CalendarViewProps) {
  const [date, setDate] = useState(new Date());

  const events: CalEvent[] = tasks
    .filter((t) => t.dueDate)
    .map((t) => ({
      taskId: t.id,
      title: t.title,
      start: new Date(t.dueDate!),
      end: new Date(t.dueDate!),
      allDay: true,
      status: t.status,
      priority: t.priority,
    }));

  const eventStyleGetter = (event: CalEvent) => ({
    style: {
      backgroundColor: STATUS_BG[event.status] || '#6b7280',
      borderRadius: '6px',
      border: 'none',
      fontSize: '12px',
      padding: '2px 6px',
      cursor: 'pointer',
    },
  });

  return (
    <div className="h-[700px]">
      <Calendar
        localizer={localizer}
        events={events}
        date={date}
        onNavigate={setDate}
        startAccessor="start"
        endAccessor="end"
        style={{ height: '100%' }}
        eventPropGetter={eventStyleGetter}
        onSelectEvent={(event) => onTaskClick((event as CalEvent).taskId)}
        views={['month', 'week', 'agenda']}
        defaultView="month"
        popup
      />
    </div>
  );
}
