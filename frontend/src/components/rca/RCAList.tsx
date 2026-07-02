import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import client from '../../api/client';
import type { RCA } from '../../types';
import { Badge } from '../ui/Badge';
import { format } from 'date-fns';
import { Spinner } from '../ui/Spinner';
import { RCAForm } from './RCAForm';
import { Modal } from '../ui/Modal';

interface RCAListProps {
  projectId: string;
  onSelect: (id: string) => void;
}

export function RCAList({ projectId, onSelect }: RCAListProps) {
  const [statusFilter, setStatusFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const qc = useQueryClient();

  const { data: rcas = [], isLoading } = useQuery<RCA[]>({
    queryKey: ['rcas', projectId, statusFilter],
    queryFn: () => client.get(`/rca/project/${projectId}${statusFilter ? `?status=${statusFilter}` : ''}`).then((r) => r.data),
  });

  if (isLoading) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {['', 'DRAFT', 'UNDER_REVIEW', 'CLOSED'].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${statusFilter === s ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'}`}
            >
              {s || 'All'}
            </button>
          ))}
        </div>
        <button onClick={() => setShowForm(true)} className="btn-primary">+ New RCA</button>
      </div>

      {rcas.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-gray-400 dark:text-gray-500">No RCAs yet</p>
          <button onClick={() => setShowForm(true)} className="btn-primary mt-4">Create first RCA</button>
        </div>
      ) : (
        <div className="space-y-3">
          {rcas.map((rca) => {
            const reviewCount = rca.reviews?.length || 0;
            const reviewerCount = rca.reviewers?.length || 0;
            return (
              <div
                key={rca.id}
                onClick={() => onSelect(rca.id)}
                className="card p-4 cursor-pointer hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge value={rca.status} />
                      <Badge value={rca.severity} />
                    </div>
                    <h3 className="font-semibold text-gray-900 dark:text-gray-100">{rca.title}</h3>
                    {rca.description && (
                      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">{rca.description}</p>
                    )}
                  </div>
                  <div className="text-right text-xs text-gray-400 dark:text-gray-500 flex-shrink-0">
                    <p>{format(new Date(rca.createdAt), 'MMM d, yyyy')}</p>
                    <p>{rca.createdBy.name}</p>
                    {rca.status === 'UNDER_REVIEW' && reviewerCount > 0 && (
                      <p className="mt-1 text-yellow-600 dark:text-yellow-400 font-medium">
                        {reviewCount}/{reviewerCount} reviews
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={showForm} onClose={() => setShowForm(false)} title="New Root Cause Analysis">
        <RCAForm projectId={projectId} onClose={() => { setShowForm(false); qc.invalidateQueries({ queryKey: ['rcas', projectId] }); }} />
      </Modal>
    </div>
  );
}
