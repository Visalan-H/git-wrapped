import { render } from '@testing-library/react';
import { App } from './App';

describe('App', () => {
  it('renders the product heading and public-data disclaimer', () => {
    const { getByRole, getByText } = render(<App />);

    expect(getByRole('heading', { name: 'Git Wrapped' })).toBeInTheDocument();
    expect(getByText(/private repositories are not included/i)).toBeInTheDocument();
  });
});
