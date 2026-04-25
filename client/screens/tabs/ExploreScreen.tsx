import React from 'react';
import { ScreenProfiler } from '../../components/dev/ScreenProfiler';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import DiscoverCirclesScreen from '../DiscoverCirclesScreen';

type Props = {
  onOpenCircle: (circleId: string) => void;
  onOpenCircleInfo?: (circleSlug: string) => void;
};

export default function ExploreScreen({ onOpenCircle, onOpenCircleInfo }: Props) {
  const { mode } = useShellTheme();
  return (
    <ScreenProfiler id="Explore">
      <DiscoverCirclesScreen
        darkMode={mode === 'dark'}
        onOpenCircle={onOpenCircle}
        onOpenCircleInfo={onOpenCircleInfo}
      />
    </ScreenProfiler>
  );
}
