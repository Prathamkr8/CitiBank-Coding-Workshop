import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import StatusChip from '../components/StatusChip.jsx'

describe('StatusChip', () => {
  it('renders nothing for falsy value', () => {
    const { container } = render(<StatusChip value="" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('maps underscored statuses to human-friendly labels', () => {
    render(<StatusChip value="in_progress" />)
    expect(screen.getByText('In progress')).toBeInTheDocument()
  })

  it('falls back to the raw value when no mapping exists', () => {
    render(<StatusChip value="active" />)
    expect(screen.getByText('active')).toBeInTheDocument()
  })
})
