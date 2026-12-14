import {
  BookOpen,
  Briefcase,
  Code,
  Coffee,
  Dumbbell,
  Heart,
  Home,
  ShoppingBag,
  Sparkles,
  Tag,
  User,
  Wallet,
} from 'lucide-react';

export const CATEGORY_ICON_OPTIONS = [
  'briefcase',
  'book-open',
  'dumbbell',
  'user',
  'home',
  'heart',
  'code',
  'shopping-bag',
  'wallet',
  'coffee',
  'sparkles',
  'tag',
] as const;

export function CategoryIcon({
  name,
  className = 'w-4 h-4',
}: {
  name?: string;
  className?: string;
}) {
  switch (name) {
    case 'briefcase':
      return <Briefcase className={className} aria-hidden="true" />;
    case 'book-open':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'dumbbell':
      return <Dumbbell className={className} aria-hidden="true" />;
    case 'user':
      return <User className={className} aria-hidden="true" />;
    case 'home':
      return <Home className={className} aria-hidden="true" />;
    case 'heart':
      return <Heart className={className} aria-hidden="true" />;
    case 'code':
      return <Code className={className} aria-hidden="true" />;
    case 'shopping-bag':
      return <ShoppingBag className={className} aria-hidden="true" />;
    case 'wallet':
      return <Wallet className={className} aria-hidden="true" />;
    case 'coffee':
      return <Coffee className={className} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    default:
      return <Tag className={className} aria-hidden="true" />;
  }
}
