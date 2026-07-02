import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import client from '../../api/client';
import type { RCA, User } from '../../types';
import { Badge } from '../ui/Badge';
import { Spinner } from '../ui/Spinner';
import { useAuth } from '../../context/AuthContext';

interface ReviewPanelProps {
  rca: RCA;
  projectId: string;
}

export function ReviewPanel({ rca, projectId }: ReviewPanelProps) {
  const { user } = useAuth();
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [comment, setComment] = useState('');
  const qc = useQueryClient();

  const { data: members = [] } = useQuery<{ user: User }[]>({
    queryKey: ['project-members', projectId],
    queryFn: () => client.get(`/projects/${projectId}/members`).then((r) => r.data),
  });

  const addReviewer = useMutation({
    mutationFn: (reviewerId: string) => client.post(`/rca/${rca.id}/reviewers`, { reviewerId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rca', rca.id] }),
  });

  const removeReviewer = useMutation({
    mutationFn: (uid: string) => client.delete(`/rca/${rca.id}/reviewers/${uid}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rca', rca.id] }),
  });

  const submit = useMutation({
    mutationFn: () => client.post(`/rca/${rca.id}/submit`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rca', rca.id] }),
  });

  const review = useMutation({
    mutationFn: () => client.post(`/rca/${rca.id}/reviews`, { decision, comment }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rca', rca.id] });
      setComment('');
    },
  });

  const assignedIds = rca.reviewers?.map((r) => r.reviewerId) || [];
  const reviewedIds = rca.reviews?.map((r) => r.reviewerId) || [];
  const isReviewer = assignedIds.includes(user?.id || '');
  const hasReviewed = reviewedIds.includes(user?.id || '');
  const availableMembers = members.filter((m) => !assignedIds.includes(m.user.id));

  return (
    <div className="space-y-6">
      {/* Reviewers */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Assigned Reviewers</h3>
        {rca.reviewers?.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500">No reviewers assigned</p>
        ) : (
          <div className="space-y-2">
            {rca.reviewers?.map((r) => {
              const rev = rca.reviews?.find((rv) => rv.reviewerId === r.reviewerId);
              return (
                <div key={r.id} className="flex items-center justify-between bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs">
                      {r.reviewer.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{r.reviewer.name}</p>
                      {rev && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">"{rev.comment}"</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {rev ? <Badge value={rev.decision} /> : <span className="text-xs text-gray-400">Pending</span>}
                    {rca.status === 'DRAFT' && (
                      <button onClick={() => removeReviewer.mutate(r.reviewerId)} className="text-gray-400 hover:text-red-500 text-xs">✕</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {rca.status === 'DRAFT' && availableMembers.length > 0 && (
          <div className="mt-3">
            <select
              className="input"
              onChange={(e) => { if (e.target.value) { addReviewer.mutate(e.target.value); e.target.value = ''; } }}
              defaultValue=""
            >
              <option value="">+ Assign reviewer...</option>
              {availableMembers.map((m) => <option key={m.user.id} value={m.user.id}>{m.user.name}</option>)}
            </select>
          </div>
        )}
      </div>

      {/* Submit for review */}
      {rca.status === 'DRAFT' && (rca.reviewers?.length || 0) > 0 && (
        <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
            {rca.reviewers?.length} reviewer{rca.reviewers?.length !== 1 ? 's' : ''} assigned. Ready to submit for review?
          </p>
          <button onClick={() => submit.mutate()} disabled={submit.isPending} className="btn-primary">
            {submit.isPending ? <Spinner size="sm" /> : 'Submit for Review'}
          </button>
        </div>
      )}

      {/* Review form */}
      {rca.status === 'UNDER_REVIEW' && isReviewer && !hasReviewed && (
        <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Your Review</h3>
          <div className="space-y-3">
            <div className="flex gap-3">
              {(['APPROVED', 'REJECTED'] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDecision(d)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                    decision === d
                      ? d === 'APPROVED' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {d === 'APPROVED' ? '✓ Approve' : '✗ Reject'}
                </button>
              ))}
            </div>
            <textarea
              className="textarea"
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Your review comment (required)..."
            />
            <button
              onClick={() => review.mutate()}
              disabled={!comment.trim() || review.isPending}
              className={decision === 'APPROVED' ? 'btn-primary' : 'btn-danger'}
            >
              {review.isPending ? <Spinner size="sm" /> : `Submit ${decision === 'APPROVED' ? 'Approval' : 'Rejection'}`}
            </button>
          </div>
        </div>
      )}

      {rca.status === 'UNDER_REVIEW' && isReviewer && hasReviewed && (
        <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
          <p className="text-sm text-green-600 dark:text-green-400">✓ You have submitted your review</p>
        </div>
      )}

      {rca.status === 'CLOSED' && (
        <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
          <p className="text-sm text-gray-500 dark:text-gray-400">This RCA is closed. All reviews have been submitted.</p>
        </div>
      )}
    </div>
  );
}
