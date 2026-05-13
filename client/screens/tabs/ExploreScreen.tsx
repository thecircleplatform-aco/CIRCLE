import React from 'react';
import { ScreenProfiler } from '../../components/dev/ScreenProfiler';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import DiscoverCirclesScreen from '../DiscoverCirclesScreen';

type Props = {
  /** Web: current `location.pathname` from the shell (drives `/mart` Explore hub). */
  webPathname?: string;
  onOpenCircle: (circleId: string) => void;
  onOpenCircleInfo?: (circleSlug: string) => void;
  onOpenCreatorStudio?: () => void;
};

export default function ExploreScreen({
  webPathname,
  onOpenCircle,
  onOpenCircleInfo,
  onOpenCreatorStudio,
}: Props) {
  const { mode } = useShellTheme();
  return (
    <ScreenProfiler id="Circles">
      <DiscoverCirclesScreen
        webPathname={webPathname}
        darkMode={mode === 'dark'}
        onOpenCircle={onOpenCircle}
        onOpenCircleInfo={onOpenCircleInfo}
        onOpenCreatorStudio={onOpenCreatorStudio}
      />
    </ScreenProfiler>
  );
}
