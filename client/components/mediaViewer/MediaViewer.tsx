import React from 'react';
import { Platform } from 'react-native';

import { MobileMediaViewer } from './MobileMediaViewer';
import type { MediaViewerProps } from './types';
import { WebMediaViewer } from './WebMediaViewer';

/**
 * Full-screen image viewer. Web: custom layout (edge nav, labelled dock, gallery strip);
 * native: modal + gestures (see {@link MobileMediaViewer}).
 */
export function MediaViewer(props: MediaViewerProps) {
  if (!props.visible || !props.imageUrl) {
    return null;
  }
  if (Platform.OS === 'web') {
    return <WebMediaViewer {...props} />;
  }
  return <MobileMediaViewer {...props} />;
}
