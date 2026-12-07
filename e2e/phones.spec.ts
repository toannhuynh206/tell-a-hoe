import { expect, test, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

test('a team captain joins, names the team, and follows their turn from a phone', async ({ browser }) => {
  const tv = await browser.newPage()
  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const phone = await phoneContext.newPage()

  await tv.goto('/')
  await expect(tv.getByRole('img', { name: /QR code for http:\/\/.+\/play/ })).toBeVisible()
  await shot(tv, 'p1-tv-setup')

  await phone.goto('/play')
  await phone.getByRole('button', { name: 'Team Eggnog' }).click()
  await phone.getByRole('button', { name: 'Rename' }).click()
  await phone.getByLabel('Team name').fill('Sugar Plums')
  await phone.getByRole('button', { name: 'Save' }).click()
  await expect(tv.getByRole('textbox').nth(1)).toHaveValue('Sugar Plums')
  await expect(tv.getByText('Sugar Plums: phone connected')).toBeVisible()
  await shot(phone, 'p2-phone-joined')

  await tv.getByRole('button', { name: 'Start the game' }).click()
  await expect(phone.getByText('Team Grinch is picking a present.')).toBeVisible()

  // Trivia Crack: the phone gets all four questions once the host starts, and locks in all four answers.
  await tv.getByRole('button', { name: 'Trivia Crack for 200' }).click()
  await expect(phone.getByText('Trivia Crack is about to start!')).toBeVisible()
  await expect(phone.getByText(/25% off/)).toHaveCount(0)
  await tv.keyboard.press('Space')
  const lock = phone.getByRole('button', { name: 'Lock it in' })
  await phone.getByRole('textbox', { name: /^Math:/ }).fill('81')
  await phone.getByRole('textbox', { name: /^Science:/ }).fill('Au')
  await phone.getByRole('textbox', { name: /^Geography:/ }).fill('Borneo')
  await expect(lock).toBeDisabled()
  await phone.getByRole('textbox', { name: /^History:/ }).fill('Franz Ferdinand')
  await shot(phone, 'p3-phone-crack')
  await lock.click()
  await expect(phone.getByText('Locked in!')).toBeVisible()
  await expect(tv.getByRole('list', { name: 'Locked in' })).toContainText('Sugar Plums: Locked in ✓')
  await tv.waitForTimeout(400)
  await shot(tv, 'p4-tv-crack')
  // Leave without playing it (the host would call the answers from the remote).
  await tv.keyboard.press('Escape')

  // Fermi: phones type estimates, the TV reveals them on the number line
  await tv.getByRole('button', { name: 'Christmas Estimations for 200' }).click()
  await phone.getByLabel(/Your estimate/).fill('56000')
  await phone.getByRole('button', { name: 'Lock it in' }).click()
  await tv.getByLabel('Answer for Team Grinch').fill('50')
  await tv.getByLabel('Answer for Team Mistletoe').fill('1m')
  await tv.getByRole('dialog').getByRole('heading').click()
  await tv.keyboard.press('Space')
  await expect(tv.getByText('Closest!', { exact: true })).toBeVisible()
  await expect(tv.getByText('Sugar Plums was closest!')).toBeVisible()
  // Let the whole reveal play: guesses, the answer, the winner, then the napkin math.
  await tv.waitForTimeout(6500)
  await shot(tv, 'p5-tv-fermi-reveal')
  await expect(phone.getByRole('list', { name: 'Napkin math' })).toBeVisible()
  await shot(phone, 'p5b-phone-fermi-result')
  await expect(phone.getByText(/1\.1× too high/)).toBeVisible()
  // No point buttons on the TV for Fermi; Space gives the closest team its points.
  await expect(tv.getByRole('button', { name: /^Give out points/ })).toHaveCount(0)
  await tv.keyboard.press('Space')
  await expect(tv.getByRole('article', { name: /^Sugar Plums: 200 points/ })).toBeVisible()

  // Spelling clue arrives masked
  await tv.getByRole('button', { name: 'Spelling Bee for 200' }).click()
  await expect(phone.getByText('Black Friday is _____ wearing a Santa hat.')).toBeVisible()
  // The spelling word itself must not appear on the phone.
  await expect(phone.getByText(/capitalism/i)).toHaveCount(0)
  await shot(phone, 'p7-phone-spelling')

  // Phone reconnects to its team after a refresh
  await phone.reload()
  await expect(phone.getByRole('heading', { name: 'Sugar Plums' })).toBeVisible()

  await phoneContext.close()
  // Only one TV should ever be hosting; close it so it can't affect later tests.
  await tv.close()
})

test('a Sled Race played from the practice phones: lock in, time up, reveal each team, four races, most points takes 100', async ({ browser }) => {
  const tv = await browser.newPage()
  const practiceContext = await browser.newContext({ viewport: { width: 1200, height: 860 } })
  const practice = await practiceContext.newPage()

  await tv.goto('/')
  await practice.goto('/practice')
  const phone = (n: number) => practice.frameLocator(`iframe[title="Team ${n} phone"]`)
  await expect(tv.getByText('Team Mistletoe: phone connected')).toBeVisible()
  // The 100s are bonus rounds, off the TV board: the host opens them from the remote.
  await tv.getByRole('button', { name: 'Show host remote QR' }).click()
  const remoteContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const remote = await remoteContext.newPage()
  await remote.goto(`http://${await tv.locator('.join__remote-url').innerText()}`)
  await tv.getByRole('button', { name: 'Start the game' }).click()
  await remote.getByRole('button', { name: 'Tricky Games for 100' }).click()
  await remoteContext.close()
  await expect(tv.getByRole('heading', { name: 'Sled Race', exact: true })).toBeVisible()
  await expect(phone(1).getByText('Sled Race is about to start!')).toBeVisible()
  await tv.waitForTimeout(700)
  await shot(tv, 's0-tv-sled-intro')
  await tv.keyboard.press('Space')
  await expect(phone(1).getByText("Name one of Santa's reindeer.")).toBeVisible()

  const submit = async (n: number, text: string) => {
    await phone(n).getByLabel('Your answer').fill(text)
    await phone(n).getByRole('button', { name: 'Lock it in' }).click()
  }
  const board = tv.getByRole('list', { name: 'Sled race' })

  // Race 1 on the Matterhorn: everyone locks in one answer.
  await submit(1, 'Blitzen')
  await expect(phone(1).getByText('Locked in: Blitzen')).toBeVisible()
  await submit(2, 'Dasher')
  await expect(board).toContainText('✓ Locked in')
  await expect(tv.getByRole('button', { name: /Pause timer/ })).toBeVisible()
  await shot(tv, 's1-tv-sled-answering')
  await shot(practice, 's2-practice-phones')
  // The last team locks in, and answering closes straight away.
  await submit(3, 'Frosty')

  // Everyone has locked in, so answering closes by itself (timer and music stop); answers stay hidden.
  await expect(tv.getByText("Time's up")).toBeVisible()
  await expect(board.getByText('Answer hidden')).toHaveCount(3)
  await expect(phone(1).getByText("Time's up! Watch the TV for your answer.")).toBeVisible()
  await shot(tv, 's3-tv-answers-hidden')

  // Reveal Team 1: its card flips and its sledder takes the long Double Black slide, all the way down.
  await tv.keyboard.press('Space')
  await expect(board).toContainText('Blitzen')
  await tv.waitForTimeout(1800)
  await shot(tv, 's4-tv-mid-slide')
  await expect(board).toContainText('Double Black! 100 pts')
  await tv.waitForTimeout(2600)
  await shot(tv, 's5-tv-landed')
  await expect(phone(1).getByText('Double Black! 100 pts')).toBeVisible()
  await expect(phone(2).getByText("Time's up! Watch the TV for your answer.")).toBeVisible()

  // Reveal Teams 2 and 3, then on to race 2 (back at the top of a new mountain).
  await tv.keyboard.press('Space')
  await tv.keyboard.press('Space')
  await expect(board).toContainText('Wipeout!')
  await tv.keyboard.press('Space')
  await expect(tv.getByText('Race 2 of 4 on Mont Blanc', { exact: true })).toBeVisible()

  // Race 2: Team 2 gets a Double Black and overtakes Team 1 on points.
  await submit(2, 'Whistle Stop')
  await expect(board).toContainText('✓ Locked in')
  for (let press = 0; press < 5; press += 1) await tv.keyboard.press('Space')
  for (let run = 3; run <= 4; run += 1) {
    for (let press = 0; press < 5; press += 1) await tv.keyboard.press('Space')
  }

  const final = tv.getByRole('list', { name: 'Final standings' })
  await expect(final.getByRole('listitem').first()).toContainText('130 pts')
  await expect(final.getByRole('listitem').first()).toContainText('Wins 100')
  await expect(phone(2).getByText('+100! 130 race points')).toBeVisible()
  await expect(phone(1).getByText('100 race points', { exact: true })).toBeVisible()
  await tv.bringToFront()
  await tv.waitForTimeout(800)
  await shot(tv, 's6-tv-final')

  await tv.keyboard.press('Space')
  const winner = await phone(2).locator('.phone-team__name').innerText()
  await expect(tv.getByRole('article', { name: `${winner}: 100 points, in the lead` })).toBeVisible()

  await practiceContext.close()
  await tv.close()
})

test('Daily Tens on the practice phones: tap-to-pick guesses, lives, first to ten wins', async ({ browser }) => {
  const tv = await browser.newPage()
  const practiceContext = await browser.newContext({ viewport: { width: 1200, height: 900 } })
  const practice = await practiceContext.newPage()
  await tv.goto('/')
  await practice.goto('/practice')
  const phone = (n: number) => practice.frameLocator(`iframe[title="Team ${n} phone"]`)
  await expect(tv.getByText('Team Mistletoe: phone connected')).toBeVisible()
  await tv.getByRole('button', { name: 'Start the game' }).click()
  await tv.getByRole('button', { name: 'Tricky Games for 200' }).click()
  await expect(phone(1).getByText('Daily Tens is about to start!')).toBeVisible()
  await tv.keyboard.press('Space')

  // No typing on the phone: tap a drink, then lock it in.
  const guess = async (n: number, text: string) => {
    await phone(n).getByRole('radio', { name: text, exact: true }).locator('..').click()
    await phone(n).getByRole('button', { name: `Lock in ${text}` }).click()
  }
  await guess(1, 'Margarita')
  await guess(1, 'Moscow Mule')
  await guess(2, 'Negroni')
  await guess(2, 'Mojito')
  await guess(3, 'Martini')
  await expect(phone(1).getByText('2/10 found')).toBeVisible()
  await expect(phone(2).getByLabel('2 lives left')).toBeVisible()
  // Team 2 sees Team 1's progress on the TV, but never Team 1's answers.
  await expect(tv.getByRole('dialog').getByText('Margarita')).toHaveCount(0)
  // Answers already found are greyed out in the picker.
  await expect(phone(1).getByRole('radio', { name: 'Margarita (found)' })).toBeDisabled()
  // Typing filters the grid (it never sends a guess on its own).
  await phone(2).getByRole('searchbox', { name: 'Search drinks' }).fill('marg')
  await expect(phone(2).getByRole('radio')).toHaveCount(1)
  await tv.waitForTimeout(500)
  await shot(tv, 't1-tv-tens')
  await shot(practice, 't2-practice-tens')

  for (const drink of ['Martini', 'Espresso Martini', 'Old Fashioned', 'Mojito', 'Long Island Iced Tea', 'Spritz', 'Mimosa', 'Bellini']) {
    await guess(1, drink)
  }
  await expect(tv.getByText('Team Grinch found all ten first!')).toBeVisible()
  await expect(phone(1).getByText('You win 200!')).toBeVisible()
  await expect(phone(2).getByText('Team Grinch won')).toBeVisible()
  await tv.waitForTimeout(600)
  await shot(tv, 't4-tv-tens-final')
  await tv.keyboard.press('Space')
  await expect(tv.getByRole('article', { name: 'Team Grinch: 200 points, in the lead' })).toBeVisible()
  await practiceContext.close()
  await tv.close()
})
