// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'

vi.mock('./UserPortfolioPage', () => ({
  UserPortfolioPage: ({ user, onBack }) => (
    <div>
      <h2>Portfolio of {user.name}</h2>
      <button onClick={onBack}>← Back</button>
    </div>
  ),
}))

import { NetworkPage } from './NetworkPage'

const friend = { id: 'u2', name: 'Friend One', username: 'friend' }
const quiet = { id: 'u3', name: 'Quiet Two', username: 'quiet' }
const social = {
  profile: { id: 'u1', name: 'Me', username: 'me' },
  profiles: [friend, quiet],
  filteredProfiles: [],
  requests: [],
  sentRequests: [],
  feed: [{ id: 'p2', user_id: 'u2', name: 'Growth' }],
  feedHoldings: [],
  followedUsers: [friend, quiet],
  followers: [],
  getSentRequestStatus: () => null,
  sendFollowRequest: vi.fn(),
  unfollow: vi.fn(),
  respondToRequest: vi.fn(),
  updateProfile: vi.fn(),
}

function Path() {
  return <output data-testid="path">{useLocation().pathname}</output>
}

const show = (path = '/network', props = {}) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <NetworkPage
        social={{ ...social, ...props }}
        portfolioFolders={[]}
        session={{ user: { id: 'u1' } }}
      />
      <Path />
    </MemoryRouter>,
  )
const path = () => screen.getByTestId('path').textContent

describe('NetworkPage friend portfolios', () => {
  afterEach(cleanup)

  it('offers View Portfolio only for people with a public portfolio', () => {
    show()
    fireEvent.click(screen.getByText('Following'))
    expect(screen.getAllByText('View Portfolio →')).toHaveLength(1)
  })

  it("opens a friend's portfolio and goes back to the Network page", () => {
    show()
    fireEvent.click(screen.getByText('Following'))
    fireEvent.click(screen.getByText('View Portfolio →'))
    expect(screen.getByText('Portfolio of Friend One')).toBeTruthy()
    fireEvent.click(screen.getByText('← Back'))
    expect(screen.queryByText('Portfolio of Friend One')).toBeNull()
    expect(screen.getByText('Edit Profile')).toBeTruthy()
    expect(screen.queryByText('View Portfolio →')).toBeNull()
  })

  it("puts the friend's username in the URL", () => {
    show()
    fireEvent.click(screen.getByText('Following'))
    fireEvent.click(screen.getByText('View Portfolio →'))
    expect(path()).toBe('/u/friend')
    fireEvent.click(screen.getByText('← Back'))
    expect(path()).toBe('/network')
  })

  it('opens a profile link directly, ignoring case', () => {
    show('/u/Friend')
    expect(screen.getByText('Portfolio of Friend One')).toBeTruthy()
  })

  it('links a profile without a username by its id', () => {
    const noName = { ...friend, username: '' }
    show('/u/u2', { followedUsers: [noName], profiles: [noName] })
    expect(screen.getByText('Portfolio of Friend One')).toBeTruthy()
  })

  it('shows the Network page for someone you do not follow', () => {
    show('/u/stranger')
    expect(screen.getByText('Edit Profile')).toBeTruthy()
    expect(screen.queryByText(/Portfolio of/)).toBeNull()
  })
})
