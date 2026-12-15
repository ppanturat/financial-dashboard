import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

// renders the app inside a router, starting at `path`
export function renderApp(ui, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>)
}
