import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewPanel } from '../ReviewPanel';
import { runPipeline } from '../../domain/pipeline';
import { MockProvider } from '../../domain/model';
import { VIGNETTES } from '../../data/vignettes';

async function buildItem(id: string, noisy = false) {
  const vignette = VIGNETTES.find((v) => v.id === id)!;
  return runPipeline(vignette, { provider: new MockProvider(noisy), fallbackProvider: new MockProvider(noisy) });
}

describe('ReviewPanel', () => {
  it('allows approval for a grounded routine summary and reports the decision', async () => {
    const item = await buildItem('v-diabetes-review');
    const onDecide = vi.fn();
    render(<ReviewPanel item={item} onDecide={onDecide} />);
    const approve = screen.getByRole('button', { name: /approve for chart/i });
    expect(approve).toBeEnabled();
    await userEvent.click(approve);
    expect(onDecide).toHaveBeenCalledWith('v-diabetes-review', 'approved', undefined, undefined);
  });

  it('blocks approval and explains why for a safeguarding case', async () => {
    const item = await buildItem('v-low-mood');
    render(<ReviewPanel item={item} onDecide={vi.fn()} />);
    expect(screen.getByRole('button', { name: /approve for chart/i })).toBeDisabled();
    expect(screen.getByText(/approval is blocked/i)).toBeInTheDocument();
    expect(screen.getByText(/safeguarding-self-harm/i)).toBeInTheDocument();
  });

  it('validates the edit form before saving', async () => {
    const item = await buildItem('v-back-pain');
    const onDecide = vi.fn();
    render(<ReviewPanel item={item} onDecide={onDecide} />);
    await userEvent.click(screen.getByRole('button', { name: /edit summary/i }));
    const textarea = screen.getByLabelText(/edited summary text/i);
    await userEvent.clear(textarea);
    await userEvent.type(textarea, 'too short');
    await userEvent.click(screen.getByRole('button', { name: /save edit/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 20 characters/i);
    expect(onDecide).not.toHaveBeenCalled();

    await userEvent.clear(textarea);
    await userEvent.type(textarea, 'Mechanical low back pain, normal neurology, stay active, physiotherapy referred.');
    await userEvent.click(screen.getByRole('button', { name: /save edit/i }));
    expect(onDecide).toHaveBeenCalledWith(
      'v-back-pain',
      'edited',
      'Mechanical low back pain, normal neurology, stay active, physiotherapy referred.',
      undefined,
    );
  });

  it('escalates on demand', async () => {
    const item = await buildItem('v-pediatric-fever');
    const onDecide = vi.fn();
    render(<ReviewPanel item={item} onDecide={onDecide} />);
    await userEvent.click(screen.getByRole('button', { name: /escalate to clinician/i }));
    expect(onDecide).toHaveBeenCalledWith('v-pediatric-fever', 'escalated', undefined, undefined);
  });
});
