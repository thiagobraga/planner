import {
  CircleDot,
  FileText,
  Folder,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Link,
  PenTool,
  Tag,
  User,
  type LucideIcon,
} from 'lucide-react';
import type { CustomFieldIcon } from '../contracts/customField';

export const CUSTOM_FIELD_ICONS: Record<CustomFieldIcon, LucideIcon> = {
  link: Link,
  'pull-request': GitPullRequest,
  branch: GitBranch,
  commit: GitCommitHorizontal,
  issue: CircleDot,
  design: PenTool,
  document: FileText,
  folder: Folder,
  person: User,
  tag: Tag,
};

/** Falls back to the link icon for a name this version does not know, as after an API update with the tab still open. */
export function customFieldIcon(icon: string): LucideIcon {
  return Object.hasOwn(CUSTOM_FIELD_ICONS, icon) ? CUSTOM_FIELD_ICONS[icon as CustomFieldIcon] : Link;
}
