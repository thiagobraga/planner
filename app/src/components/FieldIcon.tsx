import { createElement } from 'react';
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

const ICONS: Record<CustomFieldIcon, LucideIcon> = {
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

export const CUSTOM_FIELD_ICON_NAMES = Object.keys(ICONS) as CustomFieldIcon[];

/** Shows the link icon for a name this version does not know, as after an API update with the tab still open. */
export function FieldIcon({ icon, size }: { icon: string; size: number }) {
  const component = Object.hasOwn(ICONS, icon) ? ICONS[icon as CustomFieldIcon] : Link;
  return createElement(component, { size, className: 'shrink-0', 'aria-hidden': true });
}
