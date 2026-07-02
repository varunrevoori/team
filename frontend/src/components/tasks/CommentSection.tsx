import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import client from '../../api/client';
import type { Comment } from '../../types';
import { format } from 'date-fns';
import { Spinner } from '../ui/Spinner';

interface CommentSectionProps {
  entityId: string;
  entityType: 'task' | 'rca';
}

export function CommentSection({ entityId, entityType }: CommentSectionProps) {
  const [content, setContent] = useState('');
  const qc = useQueryClient();
  const baseUrl = entityType === 'task' ? `/tasks/${entityId}` : `/rca/${entityId}`;

  const { data: comments = [], isLoading } = useQuery<Comment[]>({
    queryKey: ['comments', entityType, entityId],
    queryFn: () => client.get(`${baseUrl}/comments`).then((r) => r.data),
  });

  const addComment = useMutation({
    mutationFn: (c: string) => client.post(`${baseUrl}/comments`, { content: c }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['comments', entityType, entityId] });
      if (entityType === 'task') qc.invalidateQueries({ queryKey: ['tasks'] });
      setContent('');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    addComment.mutate(content.trim());
  };

  if (isLoading) return <div className="flex justify-center py-4"><Spinner size="sm" /></div>;

  return (
    <div className="space-y-4">
      <div className="space-y-3 max-h-64 overflow-y-auto">
        {comments.length === 0 && (
          <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-4">No comments yet</p>
        )}
        {comments.map((c) => (
          <div key={c.id} className="flex gap-3">
            <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs flex-shrink-0">
              {c.author.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{c.author.name}</span>
                <span className="text-xs text-gray-400 dark:text-gray-500">
                  {format(new Date(c.createdAt), 'MMM d, h:mm a')}
                </span>
              </div>
              <p className="text-sm text-gray-700 dark:text-gray-300 mt-0.5 whitespace-pre-wrap">{c.content}</p>
            </div>
          </div>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="space-y-2">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Add a comment... Use @Name to mention someone"
          rows={3}
          className="textarea"
        />
        <button type="submit" disabled={!content.trim() || addComment.isPending} className="btn-primary text-sm">
          {addComment.isPending ? <Spinner size="sm" /> : 'Add Comment'}
        </button>
      </form>
    </div>
  );
}
