import { expect, test, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

test('the host runs a game from their phone remote while a team plays along', async ({ browser }) => {
  const mobile = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
  const tv = await browser.newPage()
  const remoteContext = await browser.newContext(mobile)
  const remote = await remoteContext.newPage()
  const teamContext = await browser.newContext(mobile)
  const team = await teamContext.newPage()

  await tv.goto('/')
  await tv.getByRole('button', { name: 'Show host remote QR' }).click()
  const remoteLink = await tv.locator('.join__remote-url').innerText()
  await remote.goto(`http://${remoteLink}`)
  await expect(tv.getByText('Host remote connected')).toBeVisible()

  await team.goto('/play')
  await team.getByRole('button', { name: 'Team Eggnog' }).click()
  await shot(remote, 'r1-remote-setup')

  await remote.getByRole('button', { name: 'Start the game' }).click()
  await expect(tv.getByRole('button', { name: "Team Grinch's pick" })).toBeVisible()
  await expect(remote.getByRole('button', { name: 'Trivia Crack for 200' })).toBeVisible()
  await shot(remote, 'r2-remote-board')

  // Team Grinch picks Trivia Crack 200. Only Eggnog has a phone, so the other teams' blanks are wrong.
  await remote.getByRole('button', { name: 'Trivia Crack for 200' }).click()
  await expect(tv.getByRole('list', { name: 'How to play' })).toBeVisible()
  await remote.getByRole('button', { name: 'Start Trivia Crack' }).click()
  await team.getByRole('textbox', { name: /^Math:/ }).fill('$81')
  await team.getByRole('textbox', { name: /^Science:/ }).fill('Ag')
  await team.getByRole('textbox', { name: /^Geography:/ }).fill('bali')
  await team.getByRole('textbox', { name: /^History:/ }).fill('archduke shot')
  await team.getByRole('button', { name: 'Lock it in' }).click()
  await expect(remote.getByRole('list', { name: 'Locked in' })).toContainText('Team EggnogLocked in ✓')
  await remote.getByRole('button', { name: 'Close answers now' }).click()
  await expect(remote.getByRole('button', { name: 'Call the Math answers to reveal it' })).toBeDisabled()
  await shot(remote, 'r3-remote-crack')

  // The host calls each of Eggnog's answers (spelling doesn't matter), then reveals subject by subject.
  const call = (subject: string, verdict: string) =>
    remote.getByRole('group', { name: `Team Eggnog's ${subject} answer` }).getByRole('button', { name: verdict }).click()
  await call('Math', '✓ Right')
  await call('Science', '✗ Wrong')
  await call('Geography', '✓ Right')
  await call('History', '✓ Right')
  for (const subject of ['Math', 'Science', 'Geography', 'History']) {
    await remote.getByRole('button', { name: `Reveal ${subject}` }).click()
  }
  await expect(tv.getByRole('listitem', { name: 'Science for 50' })).toContainText('Nobody got it')
  await expect(tv.getByRole('listitem', { name: 'Math for 50' })).toContainText('Team Eggnog snags 50!')
  await expect(team.getByRole('list', { name: 'Results' })).toContainText('You snagged it! +50')
  await tv.waitForTimeout(900)
  await shot(tv, 'r3b-tv-crack-revealed')
  await remote.getByRole('button', { name: 'Give out points: Team Eggnog +150' }).click()
  await expect(tv.getByRole('article', { name: 'Team Eggnog: 150 points, in the lead' })).toBeVisible()
  await expect(remote.getByRole('button', { name: /Team Eggnog\s*picking/ })).toBeVisible()

  // Fermi: the team types a guess, the host sees it and reveals from the remote.
  await remote.getByRole('button', { name: 'Christmas Estimations for 100' }).click()
  await team.getByLabel(/Your estimate/).fill('30m')
  await team.getByRole('button', { name: 'Lock it in' }).click()
  await expect(remote.getByRole('list', { name: 'Team answers' })).toContainText('Team Eggnog30m')
  await remote.getByRole('button', { name: 'Reveal the guesses' }).click()
  await expect(tv.getByText('Closest!', { exact: true })).toBeVisible()
  await shot(remote, 'r4-remote-fermi')
  await remote.getByRole('button', { name: 'Give out points: Team Eggnog +100' }).click()
  await expect(tv.getByRole('article', { name: 'Team Eggnog: 250 points, in the lead' })).toBeVisible()

  await remoteContext.close()
  await teamContext.close()
  // Only one TV should ever be hosting; close it so it can't affect later tests.
  await tv.close()
})
