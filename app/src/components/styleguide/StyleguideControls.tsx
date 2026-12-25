import { useState, type ReactNode } from 'react';
import { Plus, Calendar, Trash2, Search, ListTodo, Kanban, EyeOff, FileClock, Repeat2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { ButtonGroup } from '../ui/ButtonGroup';
import { Input } from '../ui/Input';
import { Checkbox } from '../ui/Checkbox';
import { Radio } from '../ui/Radio';
import { Toggle } from '../ui/Toggle';
import { CustomSelect } from '../ui/CustomSelect';
import { StyleguideCard as Card } from './StyleguideCard';

export function StyleguideControls() {
  const [radioChoice, setRadioChoice] = useState('a');
  const [buttonGroupView, setButtonGroupView] = useState<'list' | 'kanban-list' | 'kanban'>('list');
  const [buttonGroupVisibility, setButtonGroupVisibility] = useState<('completed' | 'notes')[]>(['completed']);
  const [buttonGroupIconOnly, setButtonGroupIconOnly] = useState<'timeline' | 'calendar' | 'board'>('timeline');
  const [toggleOn, setToggleOn] = useState(true);
  const [checkOn, setCheckOn] = useState(false);
  const [customSelectValue, setCustomSelectValue] = useState('2');

  return (
    <>
      {/* Buttons */}
      <Card title="Buttons" span>
        <div className="h-6" />

        <div className="flex flex-col gap-6">
          {([
            { label: 'Primary', variant: 'primary' as const, disabled: false },
            { label: 'Secondary', variant: 'secondary' as const, disabled: false },
            { label: 'Tertiary', variant: 'tertiary' as const, disabled: false },
            { label: 'Destructive', variant: 'destructive' as const, disabled: false },
            { label: 'Disabled', variant: 'primary' as const, disabled: true },
          ]).map(({ label, variant, disabled }) => (
            <div key={label} className="flex flex-col">
              <span className="text-[10px] text-ink-light uppercase tracking-widest font-semibold block">{label}</span>
              <div className="flex flex-wrap items-start gap-3">
                <Button
                  variant={variant}
                  size="lg"
                  leftIcon={variant === 'destructive' ? <Trash2 /> : <Plus />}
                  disabled={disabled}
                >
                  Large
                </Button>
                <Button
                  variant={variant}
                  size="md"
                  leftIcon={variant === 'destructive' ? <Trash2 /> : <Calendar />}
                  disabled={disabled}
                >
                  Medium
                </Button>
                <Button variant={variant} size="sm" disabled={disabled}>
                  Small
                </Button>
                <Button variant={variant} size="xs" disabled={disabled}>
                  Tiny
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Button Group" span>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <span className="text-[10px] text-ink-light uppercase tracking-widest font-semibold block">
              Single-select (list / kanban lists / kanban cards)
            </span>
            <ButtonGroup<'list' | 'kanban-list' | 'kanban'>
              mode="single"
              value={buttonGroupView}
              onChange={setButtonGroupView}
              items={[
                { value: 'list', label: 'List view', showLabel: true, icon: <ListTodo size={12} strokeWidth={1.5} /> },
                { value: 'kanban-list', label: 'Kanban lists view', showLabel: true, icon: <span aria-hidden="true">▥</span> },
                { value: 'kanban', label: 'Kanban cards view', showLabel: true, icon: <Kanban size={12} strokeWidth={1.5} /> },
              ]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[10px] text-ink-light uppercase tracking-widest font-semibold block">
              Multi-select, label-only (Today / Upcoming)
            </span>
            <ButtonGroup<'today' | 'upcoming'>
              mode="single"
              value="today"
              onChange={() => {}}
              items={[
                { value: 'today', label: 'Today' },
                { value: 'upcoming', label: 'Upcoming' },
              ]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[10px] text-ink-light uppercase tracking-widest font-semibold block">
              Multi-select, independent toggles (completed / notes)
            </span>
            <ButtonGroup<'completed' | 'notes'>
              mode="multi"
              value={buttonGroupVisibility}
              onChange={(clicked) =>
                setButtonGroupVisibility((prev) =>
                  prev.includes(clicked) ? prev.filter((v) => v !== clicked) : [...prev, clicked],
                )
              }
              items={[
                { value: 'completed', label: 'Hide completed', icon: <EyeOff size={12} strokeWidth={1.8} /> },
                { value: 'notes', label: 'Hide old notes', icon: <FileClock size={12} strokeWidth={1.8} /> },
              ]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[10px] text-ink-light uppercase tracking-widest font-semibold block">
              Icon-only, three segments
            </span>
            <ButtonGroup<'timeline' | 'calendar' | 'board'>
              mode="single"
              value={buttonGroupIconOnly}
              onChange={setButtonGroupIconOnly}
              items={[
                { value: 'timeline', label: 'Timeline view', icon: <Repeat2 size={12} strokeWidth={1.8} /> },
                { value: 'calendar', label: 'Calendar view', icon: <Calendar size={12} strokeWidth={1.8} /> },
                { value: 'board', label: 'Board view', icon: <Kanban size={12} strokeWidth={1.8} />, disabled: true },
              ]}
            />
          </div>
        </div>
      </Card>

      {/* Fields & Controls */}
      <Card title="Forms">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="flex flex-col gap-4">
            <Field label="Text">
              <Input placeholder="Type something..." />
            </Field>
            <Field label="Search">
              <Input icon={<Search />} type="search" placeholder="Search tasks..." />
            </Field>
            <Field label="Select">
              <div className="flex flex-col gap-3">
                <CustomSelect
                  options={[
                    { value: '1', label: 'Another option' },
                    { value: '2', label: 'Available option' },
                    { value: '3', label: 'Disabled option', disabled: true },
                  ]}
                  value={customSelectValue}
                  onChange={setCustomSelectValue}
                />
                <CustomSelect
                  options={[{ value: '1', label: 'Disabled' }]}
                  disabled
                />
                <CustomSelect
                  options={[{ value: '1', label: 'Invalid choice' }]}
                  value="1"
                  error
                />
                <div className="pb-45">
                  <CustomSelect
                    placeholder="Select an option..."
                    options={[
                      { value: '1', label: 'Option 1' },
                      { value: '2', label: 'Option 2' },
                      { value: '3', label: 'Option 3' },
                      { value: '4', label: 'Option 4' },
                    ]}
                    alwaysOpen
                  />
                </div>
              </div>
            </Field>
            <Field label="Error state">
              <Input error defaultValue="Invalid value" errorText="Check the information." />
            </Field>
            <Field label="Help text">
              <Input placeholder="Add a note..." helpText="Tip: use @ for mentions and # for collections." />
            </Field>
          </div>
          <div className="flex flex-col gap-4">
            <Field label="Checkbox">
              <div className="flex flex-col gap-2">
                <Checkbox checked readOnly label="Checked" />
                <Checkbox checked={checkOn} onChange={(e) => setCheckOn(e.target.checked)} label="Unchecked" />
              </div>
            </Field>
            <Field label="Radio">
              <div className="flex flex-col gap-2">
                <Radio name="sg-radio" checked={radioChoice === 'a'} onChange={() => setRadioChoice('a')} label="Selected option" />
                <Radio name="sg-radio" checked={radioChoice === 'b'} onChange={() => setRadioChoice('b')} label="Another option" />
              </div>
            </Field>
            <Field label="Toggle">
              <div className="flex items-center gap-6">
                <Toggle checked={toggleOn} onChange={setToggleOn} label="On / off" />
                <Toggle checked={false} disabled label="Disabled" />
              </div>
            </Field>
          </div>
        </div>
      </Card>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="text-[10px] text-ink-light uppercase tracking-widest block mb-1.5">{label}</label>
      {children}
    </div>
  );
}
