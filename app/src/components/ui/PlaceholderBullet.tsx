import { useCheckboxStore } from '../../stores/checkboxStore';
import { CheckboxMark } from './Checkbox';

/** Leading marker of an add-task row: a plus sign, or an empty checkbox when that setting is on. */
export function PlaceholderBullet() {
  const showCheckboxes = useCheckboxStore((s) => s.enabled);
  return (
    <span aria-hidden="true" className="w-6 h-6 flex items-center justify-center text-[14px] leading-6 text-ink-light select-none shrink-0">
      {showCheckboxes ? <CheckboxMark checked={false} /> : '+'}
    </span>
  );
}
