import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { FocusEvent } from 'react';
import { useAfterPress } from '../../hooks/useAfterPress';
import { useNaturalInputDraft } from '../../hooks/useNaturalInputDraft';
import type { NaturalInputDismissal } from '../../types/naturalInput';
import type { NaturalInputFieldProps, NaturalInputSubmitTrigger } from '../../types/naturalInputField';
import { focusAtEnd } from '../../utils/editableText';
import { NO_DRAG_ATTR } from '../dnd/sensors';
import { EditableText } from '../ui/EditableText';
import { NaturalInputChipRow } from './NaturalInputChipRow';
import { NaturalInputHighlight } from './NaturalInputHighlight';

/** The text field for a task, new or being renamed, that shows what it recognises in the text. */
export function NaturalInputField({
  ref,
  fieldRef,
  label,
  placeholder,
  textClassName,
  fieldClassName = '',
  showChips,
  autoFocus = false,
  initialText,
  submitOnBlur = false,
  onSubmit,
  onTextChange,
  onKeyDown,
}: NaturalInputFieldProps) {
  const isEditing = initialText !== undefined;
  const [hasFocus, setHasFocus] = useState(false);
  const draft = useNaturalInputDraft({ initialText, isActive: hasFocus || !isEditing });
  const isRowOpen = hasFocus && showChips === 'focused' && draft.parse.spans.length > 0;
  const runAfterPress = useAfterPress(isRowOpen);
  const rootRef = useRef<HTMLDivElement>(null);
  const elRef = useRef<HTMLDivElement>(null);
  // Refs, because a blur can follow a submit before the next render.
  const textRef = useRef(draft.text);
  const isSubmittedRef = useRef(false);
  const dismissedRef = useRef<NaturalInputDismissal[]>([]);

  const changeText = (text: string) => {
    textRef.current = text;
    isSubmittedRef.current = false;
    draft.setText(text);
    onTextChange?.(text);
  };

  const dismiss = (dismissals: NaturalInputDismissal[]) => {
    isSubmittedRef.current = false;
    dismissedRef.current = [...dismissedRef.current, ...dismissals];
    dismissals.forEach(draft.dismiss);
  };

  const clear = () => {
    textRef.current = '';
    dismissedRef.current = [];
    draft.reset();
    onTextChange?.('');
  };

  const submit = (trigger: NaturalInputSubmitTrigger) => {
    const text = textRef.current;
    const dismissed = dismissedRef.current;
    if (isSubmittedRef.current || (!isEditing && !text.trim())) return;

    const submission = draft.submission();
    if (!isEditing) clear();
    isSubmittedRef.current = true;

    void Promise.resolve(onSubmit(submission, trigger)).catch(() => {
      isSubmittedRef.current = false;
      if (isEditing || textRef.current) return;
      changeText(text);
      dismiss(dismissed);
    });
  };

  useImperativeHandle(ref, () => ({ submit: () => submit('button'), setText: changeText }));
  useImperativeHandle(fieldRef, () => elRef.current as HTMLDivElement, []);

  useEffect(() => {
    if (autoFocus && elRef.current) focusAtEnd(elRef.current);
  }, [autoFocus]);

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    const leave = () => {
      setHasFocus(false);
      if (submitOnBlur) submit('blur');
    };
    const isWaiting = runAfterPress(() => {
      if (!rootRef.current?.contains(document.activeElement)) leave();
    });
    if (!isWaiting) leave();
  };

  const handleRemove = (dismissals: NaturalInputDismissal[]) => {
    dismiss(dismissals);
    if (elRef.current && elRef.current !== document.activeElement) focusAtEnd(elRef.current);
  };

  return (
    <div
      ref={rootRef}
      {...{ [NO_DRAG_ATTR]: '' }}
      className="w-full min-w-0 flex-1"
      onFocus={() => setHasFocus(true)}
      onBlur={handleBlur}
    >
      {/* The field and its tint inherit their text style from here, so they measure the same. Contextual
          glyphs are off because a mark cuts their context: Playpen Sans would draw other letter widths. */}
      <div className={`relative [font-variant-ligatures:no-contextual] ${textClassName}`}>
        <NaturalInputHighlight text={draft.text} spans={draft.parse.spans} />
        <EditableText
          ref={elRef}
          value={draft.text}
          onValueChange={changeText}
          onEnter={() => submit('enter')}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={label}
          className={`natural-input-field relative min-h-6 border-0 bg-transparent p-0 outline-none ${fieldClassName}`}
          spellCheck={false}
        />
      </div>
      {(showChips === 'always' || isRowOpen) && (
        <NaturalInputChipRow
          parse={draft.parse}
          newTagNames={draft.submission().newTagNames}
          isEditing={isEditing}
          onRemove={handleRemove}
          className={showChips === 'always' ? 'mt-3' : 'mt-1'}
        />
      )}
    </div>
  );
}
