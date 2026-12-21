// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Badge, Button, Chip, Dialog, EmptyState, IconButton, ProgressBar, SegmentedControl, TabPanel, Tabs, Toggle, Tooltip } from './index';

afterEach(() => cleanup());

describe('Button', () => {
  it('blocks clicks and announces busy while loading', () => {
    const click = vi.fn();
    render(
      <Button loading onClick={click}>
        Save
      </Button>,
    );
    const b = screen.getByRole('button', { name: 'Save' });
    expect(b.getAttribute('aria-busy')).toBe('true');
    expect((b as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(b);
    expect(click).not.toHaveBeenCalled();
  });

  it('icon buttons always have an accessible name and expose pressed state', () => {
    render(<IconButton icon="bookmark" label="Save puzzle" pressed />);
    const b = screen.getByRole('button', { name: 'Save puzzle' });
    expect(b.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('Tabs', () => {
  function Harness() {
    const [tab, setTab] = useState('a');
    return (
      <>
        <Tabs
          label="Sections"
          idPrefix="t"
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'a', label: 'Alpha' },
            { id: 'b', label: 'Beta', badge: 3 },
            { id: 'c', label: 'Gamma' },
          ]}
        />
        {['a', 'b', 'c'].map((id) => (
          <TabPanel key={id} idPrefix="t" id={id} active={tab}>
            panel {id}
          </TabPanel>
        ))}
      </>
    );
  }

  it('has one tab stop and moves with the arrow keys, Home and End', () => {
    render(<Harness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: /Beta/ }).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /Beta/ }));
    expect(screen.getByRole('tabpanel').textContent).toBe('panel b');
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(screen.getByRole('tabpanel').textContent).toBe('panel c');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(screen.getByRole('tabpanel').textContent).toBe('panel a');
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe('t-tab-a');
  });
});

describe('Toggle and SegmentedControl', () => {
  it('a toggle is a labelled switch that states On or Off in text', () => {
    function Harness() {
      const [on, setOn] = useState(false);
      return <Toggle checked={on} onChange={setOn} label="Hints" description="Three per puzzle" />;
    }
    render(<Harness />);
    const sw = screen.getByRole('switch', { name: 'Hints' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(sw.textContent).toContain('Off');
    fireEvent.click(sw);
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(sw.textContent).toContain('On');
    expect(sw.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('a segmented control is a radio group with arrow-key selection', () => {
    function Harness() {
      const [v, setV] = useState<number | null>(10);
      return (
        <SegmentedControl<number | null>
          label="Session length"
          value={v}
          onChange={setV}
          options={[
            { value: 10, label: 'Short' },
            { value: 25, label: 'Standard' },
            { value: null, label: 'Unlimited' },
          ]}
        />
      );
    }
    render(<Harness />);
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    radios[0].focus();
    fireEvent.keyDown(radios[0], { key: 'ArrowLeft' });
    expect(screen.getByRole('radio', { name: 'Unlimited' }).getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Unlimited' }));
  });
});

describe('Dialog', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Reset progress
        </button>
        <Dialog
          open={open}
          title="Reset all progress?"
          onClose={() => setOpen(false)}
          actions={
            <>
              <Button onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="danger" onClick={() => setOpen(false)}>
                Reset everything
              </Button>
            </>
          }
        >
          <p>This deletes your statistics.</p>
        </Dialog>
      </>
    );
  }

  it('moves focus inside, traps Tab, closes on Esc and returns focus', () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Reset progress' });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Reset all progress?' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const reset = screen.getByRole('button', { name: 'Reset everything' });
    expect(document.activeElement).toBe(cancel);
    reset.focus();
    fireEvent.keyDown(reset, { key: 'Tab' });
    expect(document.activeElement).toBe(cancel);
    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(reset);
    fireEvent.keyDown(reset, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe('small primitives', () => {
  it('ProgressBar exposes its value to assistive technology', () => {
    render(<ProgressBar label="XP to next level" value={30} max={50} showValue />);
    const bar = screen.getByRole('progressbar', { name: 'XP to next level' });
    expect(bar.getAttribute('aria-valuenow')).toBe('30');
    expect(bar.getAttribute('aria-valuemax')).toBe('50');
    expect(bar.getAttribute('aria-valuetext')).toBe('60%');
    expect(screen.getByText('60%')).toBeTruthy();
  });

  it('Badge and Chip carry their meaning in text', () => {
    render(
      <>
        <Badge tone="success">Solved</Badge>
        <Chip category="grids" />
        <Chip category="chance" selected onToggle={() => {}} />
      </>,
    );
    expect(screen.getByText('Solved')).toBeTruthy();
    expect(screen.getByText('Grids')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Chance/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('EmptyState renders a heading, body and action', () => {
    render(<EmptyState title="Nothing saved yet" action={<Button>Browse puzzles</Button>}>Save a puzzle to replay it later.</EmptyState>);
    expect(screen.getByRole('heading', { name: 'Nothing saved yet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Browse puzzles' })).toBeTruthy();
  });

  it('Tooltip opens on keyboard focus, describes its trigger and closes on Esc', () => {
    render(
      <Tooltip content="Exactly 72 out of 100">
        <button type="button">Accuracy</button>
      </Tooltip>,
    );
    const trigger = screen.getByRole('button', { name: 'Accuracy' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(trigger);
    const tip = screen.getByRole('tooltip');
    expect(trigger.getAttribute('aria-describedby')).toBe(tip.id);
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
