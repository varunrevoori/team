import React, { useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import client from '../../api/client';
import type { Attachment } from '../../types';
import { format } from 'date-fns';
import { Spinner } from '../ui/Spinner';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function AttachmentSection({ taskId }: { taskId: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  const { data: attachments = [], isLoading } = useQuery<Attachment[]>({
    queryKey: ['attachments', taskId],
    queryFn: () => client.get(`/tasks/${taskId}/attachments`).then((r) => r.data),
  });

  const upload = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return client.post(`/tasks/${taskId}/attachments`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attachments', taskId] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      if (fileRef.current) fileRef.current.value = '';
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => client.delete(`/tasks/attachments/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['attachments', taskId] }),
  });

  if (isLoading) return <div className="flex justify-center py-4"><Spinner size="sm" /></div>;

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {attachments.length === 0 && (
          <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-4">No attachments</p>
        )}
        {attachments.map((a) => (
          <div key={a.id} className="flex items-center gap-3 p-2 rounded-lg bg-gray-50 dark:bg-gray-700/50">
            <span className="text-xl">📎</span>
            <div className="flex-1 min-w-0">
              <a
                href={`/api/tasks/attachments/${a.id}/download`}
                download={a.filename}
                className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline truncate block"
              >
                {a.filename}
              </a>
              <p className="text-xs text-gray-400 dark:text-gray-500">
                {formatBytes(a.size)} · {a.uploadedBy.name} · {format(new Date(a.createdAt), 'MMM d')}
              </p>
            </div>
            <button
              onClick={() => remove.mutate(a.id)}
              className="text-gray-400 hover:text-red-500 text-sm"
              title="Delete"
            >✕</button>
          </div>
        ))}
      </div>
      <div>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => { if (e.target.files?.[0]) upload.mutate(e.target.files[0]); }}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={upload.isPending}
          className="btn-secondary text-sm"
        >
          {upload.isPending ? <><Spinner size="sm" /> Uploading...</> : '+ Attach File'}
        </button>
      </div>
    </div>
  );
}
