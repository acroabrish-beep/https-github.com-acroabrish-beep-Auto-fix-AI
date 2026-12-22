import React, { useCallback } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { WorkshopEmulator } from './WorkshopEmulator';
import { VitzSimulationView } from '../workshop/vitz/VitzSimulationView';

export const WorkshopHub: React.FC = () => {
  const { taskId } = useParams<{ taskId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const modeParam = searchParams.get('mode');
  const materialId = searchParams.get('materialId');
  const courseId = searchParams.get('courseId');

  const showVitz =
    modeParam === 'vitz' ||
    taskId === 'vitz' ||
    (!taskId && !materialId && !courseId && modeParam !== 'full');

  const switchToFullLab = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.set('mode', 'full');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  if (showVitz) {
    return <VitzSimulationView onSwitchToFullLab={switchToFullLab} />;
  }

  return <WorkshopEmulator />;
};
