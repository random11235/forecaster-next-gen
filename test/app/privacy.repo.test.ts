import { describe, expect, test, vi } from 'vitest'
import { route } from '../../src/app/routes.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { byRole, render } from './dom.js'

// The privacy page in a build that recorded its GitHub repo, as `npm run build` does (scripts/feedbackRepo.ts): who
// runs the Forecaster, and how to reach them, link to that repo. src/app/feedbackRepo.ts records none in src/, so this
// file gives it one.
vi.mock('../../src/app/feedbackRepo.js', () => ({ FEEDBACK_REPO: 'owner/repo' }))

describe('the privacy page, in a build with a GitHub repo', () => {
  test.each([
    ['owner/repo', 'https://github.com/owner/repo'],
    ['the Forecaster’s repo', 'https://github.com/owner/repo/issues/new'],
    ['report a vulnerability', 'https://github.com/owner/repo/security/advisories/new'],
  ])('%s opens %s in a new tab', async (name, href) => {
    const reply = await route({ method: 'GET', path: '/privacy' }, await forecastingForTest())
    if (reply.kind !== 'html') throw new Error(`the privacy page replied ${reply.kind}`)
    const link = byRole(render(reply.html), 'link', { name })

    expect(link.getAttribute('href')).toBe(href)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener')
  })
})
