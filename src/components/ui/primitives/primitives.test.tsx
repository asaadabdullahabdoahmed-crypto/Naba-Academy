import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button, Input, Panel } from './index';

describe('Shared UI primitives', () => {
  it('executes button actions', () => {
    const action = vi.fn();
    render(<Button onClick={action}>Save</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('prevents actions while loading', () => {
    const action = vi.fn();
    render(<Button loading onClick={action}>Saving</Button>);
    const button = screen.getByRole('button', { name: 'Saving' });
    expect(button.hasAttribute('disabled')).toBe(true);
    fireEvent.click(button);
    expect(action).not.toHaveBeenCalled();
  });

  it('preserves input accessibility', () => {
    render(<Input aria-label="Search" />);
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeTruthy();
  });

  it('renders panel content', () => {
    render(<Panel>Academic content</Panel>);
    expect(screen.getByText('Academic content')).toBeTruthy();
  });
});
