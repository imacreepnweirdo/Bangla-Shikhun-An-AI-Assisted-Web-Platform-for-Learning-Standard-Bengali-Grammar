import { useMemo } from 'react';
import { useParams, useSearchParams, Navigate } from 'react-router-dom';
import SamasaAnalysis from '@/components/activities/SamasaAnalysis';

export default function SamasaAnalysisPlay() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();

  const groupId = useMemo(() => {
    const raw = searchParams.get('group_id');
    return raw ? parseInt(raw, 10) : NaN;
  }, [searchParams]);


  if (!Number.isFinite(groupId)) {
    // If no group provided, send user back to launch page for selection
    return <Navigate to={`/study_activities/${id ?? ''}/launch`} replace />;
  }

  return <SamasaAnalysis />;
}
