import { Platform } from 'react-native';
import { isStudioPreview } from './studioPreviewRuntime';

export type CirclePickTarget = {
  section: string;
  id: string;
  part?: string;
  label?: string;
};

/** Web-only data attributes so Studio can click-select a component in the real app preview. */
export function circlePickProps(section: string, id: string, part?: string, label?: string) {
  if (Platform.OS !== 'web' || !isStudioPreview()) return {};
  const dataSet: Record<string, string> = {
    circleSection: section,
    circleId: id,
  };
  if (part) dataSet.circlePart = part;
  if (label) dataSet.circleLabel = label;
  return { dataSet };
}
