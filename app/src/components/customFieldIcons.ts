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

export function isCustomFieldIcon(icon: string): icon is CustomFieldIcon {
  return Object.hasOwn(CUSTOM_FIELD_ICONS, icon);
}
