import type { CircleCatalogKind } from '../../lib/circleCatalogApi';
import { Bookmark,
  Megaphone,
  Bot,
  CalendarClock,
  Ghost,
  Globe,
  GraduationCap,
  Languages,
  LifeBuoy,
  Pin,
  Settings,
  Sparkles,
  StickyNote,
  Users,
} from 'lucide-react-native';
import React from 'react';

type Props = {
  kind: CircleCatalogKind;
  color: string;
  size: number;
};

export function MiniCircleKindIcon({ kind, color, size }: Props) {
  const props = { color, size, strokeWidth: 2.2 as const };
  switch (kind) {
    case 'save_messages':
      return <Bookmark {...props} />;
    case 'pinned_messages':
      return <Pin {...props} />;
    case 'rivenn_ai':
      return <Sparkles {...props} />;
    case 'ghost_security':
      return <Ghost {...props} />;
    case 'ai_support':
      return <LifeBuoy {...props} />;
    case 'translator':
      return <Languages {...props} />;
    case 'web_console':
      return <Globe {...props} />;
    case 'family':
      return <Users {...props} />;
    case 'class_study':
      return <GraduationCap {...props} />;
    case 'circle_studio':
      return <Sparkles {...props} />;
    case 'circle_manager':
      return <Settings {...props} />;
    case 'circle_notes':
      return <StickyNote {...props} />;
    case 'smart_reminders':
      return <CalendarClock {...props} />;
    case 'circle_broadcast':
      return <Megaphone {...props} />;
    default:
      return <Bot {...props} />;
  }
}
