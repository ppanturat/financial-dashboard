import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { makeQueryWrapper } from './queryWrapper'

// renders the app inside a router and a query client, starting at `path`
export function renderApp(ui, path = '/') {
  const QueryWrapper = makeQueryWrapper()
  return render(
    <QueryWrapper>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryWrapper>,
  )
}
