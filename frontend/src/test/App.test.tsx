import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';

describe('App entry smoke test', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('redirects unauthenticated visitors to the StagePass sign-in screen', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /sign in to stagepass/i })).toBeInTheDocument();
  });
});
