import { expect, test, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

test('Trivia Crack 400: DNA science, the route map, and the Math Ladder Daily Double', async ({ browser }) => {
  const mobile = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
  const tv = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const remoteContext = await browser.newContext(mobile)
  const remote = await remoteContext.newPage()
  const teamContext = await browser.newContext(mobile)
  const team = await teamContext.newPage()

  await tv.goto('/')
  await tv.getByRole('button', { name: 'Show host remote QR' }).click()
  const remoteLink = await tv.locator('.join__remote-url').innerText()
  await remote.goto(`http://${remoteLink}`)
  await team.goto('/play')
  await team.getByRole('button', { name: 'Team Eggnog' }).click()
  await remote.getByRole('button', { name: 'Start the game' }).click()

  await remote.getByRole('button', { name: 'Trivia Crack for 400' }).click()
  await remote.getByRole('button', { name: 'Start Trivia Crack' }).click()
  await team.getByRole('textbox', { name: /^Science:/ }).fill('Amino acids')
  await team.getByRole('textbox', { name: /^Geography:/ }).fill('Austria, Hungary, Romania, Ukraine')
  await team.getByRole('textbox', { name: /^History:/ }).fill('Benedict Arnold')
  await shot(team, 'c1-phone-400')
  await team.getByRole('button', { name: 'Lock it in' }).click()
  await remote.getByRole('button', { name: 'Close answers now' }).click()

  const call = (teamName: string, subject: string, verdict: string) =>
    remote.getByRole('group', { name: `${teamName}'s ${subject} answer` }).getByRole('button', { name: verdict }).click()
  await call('Team Eggnog', 'Science', '✓ Right')
  await remote.getByRole('button', { name: 'Reveal Science' }).click()
  await call('Team Eggnog', 'Geography', '✓ Right')
  await remote.getByRole('button', { name: 'Reveal Geography' }).click()
  await expect(tv.getByRole('figure', { name: 'The route' })).toBeVisible()
  await tv.waitForTimeout(8500)
  await shot(tv, 'c2-tv-route')
  await call('Team Eggnog', 'History', '✓ Right')
  await remote.getByRole('button', { name: 'Reveal History' }).click()

  await expect(tv.getByRole('list', { name: 'Math Ladder rules' })).toBeVisible()
  await expect(team.getByText(/Hand this phone to your fastest math person/)).toBeVisible()
  await tv.waitForTimeout(600)
  await shot(tv, 'c3-tv-ladder-intro')
  await remote.getByRole('button', { name: /Start the Math Ladder/ }).click()

  // Solve a few: read the sum off the phone and answer it (one wrong on purpose).
  const solve = async (wrong = false) => {
    const text = (await team.locator('.ladder-pad__sum').innerText()).replace(' =', '')
    const [a, op, b] = text.split(' ')
    const x = Number(a)
    const y = Number(b)
    const answer = op === '+' ? x + y : op === '−' ? x - y : op === '×' ? x * y : x / y
    await team.getByRole('textbox', { name: 'Your answer' }).fill(String(wrong ? answer + 1 : answer))
    await team.getByRole('button', { name: 'Enter' }).click()
  }
  for (let i = 0; i < 6; i += 1) await solve()
  await solve(true)
  await expect(tv.getByRole('listitem', { name: 'Team Eggnog: 5 rungs, stuck' })).toBeVisible()
  await shot(team, 'c4-phone-ladder')
  await tv.waitForTimeout(120)
  await shot(tv, 'c5-tv-ladder')
  await solve()
  await expect(tv.getByRole('listitem', { name: 'Team Eggnog: 6 rungs' })).toBeVisible()
  await tv.waitForTimeout(150)
  await shot(tv, 'c5b-tv-climb')
  await expect(remote.getByRole('list', { name: 'Ladder' })).toContainText('Team Eggnog6 rungs')
  await remote.getByRole('button', { name: 'End the ladder now' }).click()
  await expect(tv.getByText('Team Eggnog snags 300!')).toBeVisible()
  await tv.waitForTimeout(900)
  await shot(tv, 'c6-tv-final')
  await remote.getByRole('button', { name: 'Give out points: Team Eggnog +600' }).click()
  await expect(tv.getByRole('article', { name: 'Team Eggnog: 600 points, in the lead' })).toBeVisible()

  await remoteContext.close()
  await teamContext.close()
  await tv.close()
})
