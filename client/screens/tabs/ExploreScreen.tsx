import React from 'react';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import DiscoverCirclesScreen from '../DiscoverCirclesScreen';

type Props = {
  onOpenCircle: (circleId: string) => void;
};

export default function ExploreScreen({ onOpenCircle }: Props) {
  const { mode } = useShellTheme();
  return <DiscoverCirclesScreen darkMode={mode === 'dark'} onOpenCircle={onOpenCircle} />;
}
