import {
  BookOpen,
  Code,
  Coffee,
  Dumbbell,
  Globe,
  Lock,
  Moon,
  Music,
  Plane,
  Shield,
  Smile,
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import type { NoteMoodIconKey, NotePrivacyIconKey } from './notesApi';

const MOOD_ICONS: Record<NoteMoodIconKey, LucideIcon> = {
  smile: Smile,
  book: BookOpen,
  plane: Plane,
  code: Code,
  dumbbell: Dumbbell,
  moon: Moon,
  coffee: Coffee,
  music: Music,
};

const PRIVACY_ICONS: Record<NotePrivacyIconKey, LucideIcon> = {
  globe: Globe,
  users: Users,
  shield: Shield,
  lock: Lock,
};

export function getNoteMoodLucideIcon(key: NoteMoodIconKey): LucideIcon {
  return MOOD_ICONS[key];
}

export function getNotePrivacyLucideIcon(key: NotePrivacyIconKey): LucideIcon {
  return PRIVACY_ICONS[key];
}
