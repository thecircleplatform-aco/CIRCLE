import React from 'react';
import { Platform } from 'react-native';

import { MobileMediaViewer } from './MobileMediaViewer';
import type { MediaViewerProps } from './types';
import { WebMediaViewer } from './WebMediaViewer';

/**
 * Premium full-screen / modal image viewer. Platform-specific presentation;
 * extend later for carousel, GIF, video, documents.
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
