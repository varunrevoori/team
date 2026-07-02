import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import client from '../api/client';
import type { RCA, RCASection } from '../types';
import { RCAList } from '../components/rca/RCAList';
import { ReviewPanel } from '../components/rca/ReviewPanel';
import { Badge } from '../components/ui/Badge';
import { CommentSection } from '../components/tasks/CommentSection';
import { Spinner } from '../components/ui/Spinner';
import { format } from 'date-fns';

const SECTION_LABELS: Record<string, string> = {
  TIMELINE: '📅 Timeline',
  CONTRIBUTING_FACTORS: '🔎 Contributing Factors',
  CORRECTIVE_ACTIONS: '✅ Corrective Actions',
  PREVENTIVE_MEASURES: '🛡️ Preventive Measures',
};

export function RCAPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [selectedRCAId, setSelectedRCAId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'sections' | 'reviews' | 'comments'>('sections');
  const [editingSections, setEditingSections] = useState(false);
  const [sectionDraft, setSectionDraft] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: rca, isLoading } = useQuery<RCA>({
    queryKey: ['rca', selectedRCAId],
    queryFn: () => client.get(`/rca/${selectedRCAId}`).then((r) => r.data),
    enabled: !!selectedRCAId,
  });

  const updateRCA = useMutation({
    mutationFn: () => {
      const sections = Object.entries(sectionDraft).map(([type, content]) => ({ type, content }));
      return client.put(`/rca/${selectedRCAId}`, { sections });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rca', selectedRCAId] });
      setEditingSections(false);
    },
  });

  const startEditSections = () => {
    const draft: Record<string, string> = {};
    rca?.sections?.forEach((s) => { draft[s.type] = s.content; });
    setSectionDraft(draft);
    setEditingSections(true);
  };

  if (!selectedRCAId) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-6">
          <button onClick={() => navigate(`/projects/${projectId}`)} className="hover:text-blue-600">Board</button>
          <span>/</span>
          <span className="text-gray-900 dark:text-gray-100 font-medium">Root Cause Analyses</span>
        </div>
        <RCAList projectId={projectId!} onSelect={setSelectedRCAId} />
      </div>
    );
  }

  if (isLoading || !rca) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-4">
        <button onClick={() => navigate(`/projects/${projectId}`)} className="hover:text-blue-600">Board</button>
        <span>/</span>
        <button onClick={() => setSelectedRCAId(null)} className="hover:text-blue-600">RCAs</button>
        <span>/</span>
        <span className="text-gray-900 dark:text-gray-100 font-medium truncate">{rca.title}</span>
      </div>

      {/* RCA Header */}
      <div className="card p-6 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Badge value={rca.status} />
              <Badge value={rca.severity} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-1">{rca.title}</h1>
            {rca.description && <p className="text-gray-600 dark:text-gray-400">{rca.description}</p>}
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
              Created by {rca.createdBy.name} · {format(new Date(rca.createdAt), 'MMM d, yyyy')}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-700 mb-4 flex gap-4">
        {([['sections', 'Investigation Sections'], ['reviews', 'Review Workflow'], ['comments', 'Comments']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === key ? 'border-blue-600 text-blue-600 dark:text-blue-400' : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'sections' && (
        <div className="space-y-4">
          {rca.status === 'DRAFT' && (
            <div className="flex justify-end">
              {editingSections ? (
                <div className="flex gap-2">
                  <button onClick={() => updateRCA.mutate()} disabled={updateRCA.isPending} className="btn-primary text-sm">
                    {updateRCA.isPending ? <Spinner size="sm" /> : 'Save Sections'}
                  </button>
                  <button onClick={() => setEditingSections(false)} className="btn-secondary text-sm">Cancel</button>
                </div>
              ) : (
                <button onClick={startEditSections} className="btn-secondary text-sm">Edit Sections</button>
              )}
            </div>
          )}
          {rca.sections?.map((s) => (
            <div key={s.id} className="card p-5">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">{SECTION_LABELS[s.type] || s.type}</h3>
              {editingSections ? (
                <textarea
                  className="textarea"
                  rows={6}
                  value={sectionDraft[s.type] || ''}
                  onChange={(e) => setSectionDraft({ ...sectionDraft, [s.type]: e.target.value })}
                />
              ) : (
                <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                  {s.content || <span className="text-gray-400 italic">Not filled in yet</span>}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {activeTab === 'reviews' && <ReviewPanel rca={rca} projectId={projectId!} />}

      {activeTab === 'comments' && (
        <div className="card p-5">
          <CommentSection entityId={rca.id} entityType="rca" />
        </div>
      )}
    </div>
  );
}
