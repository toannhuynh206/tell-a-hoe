import { expect, test } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR

async function shot(page: import('@playwright/test').Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

test('host runs a round: setup, Trivia Crack, fermi, spelling, scores, finish', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Tell a Hoe to Tell a Hoe' })).toBeVisible()
  await shot(page, '1-setup')

  const names = page.getByRole('textbox')
  await names.nth(0).fill('Elves')
  await names.nth(1).fill('Reindeer')
  await names.nth(2).fill('Grinches')
  await page.getByRole('button', { name: 'Start the game' }).click()
  await page.waitForTimeout(1200)
  await shot(page, '2-board')

  // Trivia Crack without phones: the first one opens on the rules, then Space starts and closes it.
  await page.getByRole('button', { name: 'Trivia Crack for 300' }).click()
  await expect(page.getByRole('list', { name: 'How to play' })).toBeVisible()
  await page.waitForTimeout(900)
  await shot(page, '3-crack-rules')
  await page.keyboard.press('Space')
  await expect(page.getByText(/3 \+ 6 × \(5 \+ 4\)/)).toBeVisible()
  await page.waitForTimeout(400)
  await shot(page, '4-crack-questions')
  // Nobody answered, so every subject goes to nobody as it's revealed.
  await page.keyboard.press('Space')
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Space')
  await expect(page.getByRole('list', { name: 'Points won' })).toBeVisible()
  await page.waitForTimeout(900)
  await shot(page, '5-crack-revealed')
  await page.keyboard.press('Space')
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.getByRole('button', { name: 'Christmas Estimations for 200' }).click()
  const guesses = page.getByRole('dialog').getByRole('textbox')
  await guesses.nth(0).fill('100')
  await guesses.nth(1).fill('5k')
  await guesses.nth(2).fill('1m')
  // Click off the text box so Space reveals (the host remote reveals in real play).
  await page.getByRole('dialog').getByRole('heading').click()
  await page.keyboard.press('Space')
  await expect(page.getByText('Reindeer was closest!')).toBeVisible()
  await page.waitForTimeout(500)
  await shot(page, '6-fermi')
  // No point buttons for Fermi: Space gives the closest team its points.
  await page.keyboard.press('Space')
  await expect(page.getByRole('article', { name: 'Reindeer: 200 points, in the lead' })).toBeVisible()

  await page.getByRole('button', { name: 'Spelling Bee for 300' }).click()
  await page.waitForTimeout(400)
  await shot(page, '7-spelling')
  await page.keyboard.press('Space')
  await page.waitForTimeout(1400)
  await shot(page, '8-spelling-revealed')
  await page.keyboard.press('n')

  await page.reload()
  await expect(page.getByRole('article', { name: 'Reindeer: 200 points, in the lead' })).toBeVisible()
  await page.waitForTimeout(800)
  await shot(page, '9-board-after-reload')

  await page.getByRole('button', { name: 'End game' }).click()
  await expect(page.getByRole('heading', { name: 'Reindeer wins!' })).toBeVisible()
  await page.waitForTimeout(700)
  await shot(page, '10-gameover')
})

test('works on a phone-sized screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Start the game' }).click()
  await page.waitForTimeout(1000)
  await shot(page, '11-mobile-board')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow).toBe(false)
})

test('hovering off a present does not replay its drop-in animation', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start the game' }).click()
  const tile = page.getByRole('button', { name: 'Trivia Crack for 200' })
  // Let the board's entrance finish.
  await page.waitForTimeout(1500)

  await tile.hover()
  await page.waitForTimeout(450)
  await page.mouse.move(5, 5)

  const replaying = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a instanceof CSSAnimation && a.animationName === 'tile-drop' && a.playState === 'running').length,
  )
  expect(replaying).toBe(0)
  await expect(tile).toHaveCSS('opacity', '1')
})

test('a finished question unwraps its present once, and opened presents stay put on reload', async ({ page }) => {
  const runningUnwraps = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => a instanceof CSSAnimation && a.animationName === 'lid-off' && a.playState === 'running').length,
    )

  await page.goto('/')
  await page.getByRole('button', { name: 'Start the game' }).click()
  await page.getByRole('button', { name: 'Christmas Estimations for 200' }).click()
  await page.getByLabel('Answer for Team Grinch').fill('119')
  await page.getByRole('dialog').getByRole('heading').click()
  await page.keyboard.press('Space')
  await expect(page.getByText('Team Grinch was closest!')).toBeVisible()
  await page.keyboard.press('Space')

  const opened = page.getByLabel('Christmas Estimations for 200: won by Team Grinch')
  await expect(opened).toBeVisible()
  expect(await runningUnwraps()).toBe(1)
  await expect(opened.getByText('Team Grinch')).toBeVisible()

  await page.reload()
  await expect(opened).toBeVisible()
  expect(await runningUnwraps()).toBe(0)
})

test('the TV asks for one click to allow sound, and that click still works normally', async ({ page }) => {
  await page.goto('/')
  const prompt = page.getByText('Click anywhere on this screen once to turn on the sound')
  await expect(prompt).toBeVisible()
  // The prompt sits over the Start button; the click must go through to the button.
  await page.getByRole('button', { name: 'Start the game' }).click()
  await expect(page.getByRole('button', { name: "Team Grinch's pick" })).toBeVisible()
  await expect(prompt).toBeHidden()
  expect(await page.evaluate(() => navigator.userActivation.hasBeenActive)).toBe(true)
})

test('Beerio Kart title card awards the winner 400', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start the game' }).click()
  await page.getByRole('button', { name: 'Tricky Games for 400' }).click()
  await expect(page.getByRole('heading', { name: 'Beerio Kart' })).toBeVisible()
  await page.waitForTimeout(800)
  await shot(page, 'k1-beerio-kart')
  await page.keyboard.press('2')
  await expect(page.getByRole('article', { name: 'Team Eggnog: 400 points, in the lead' })).toBeVisible()
})

test('Bar for Bar: spin the wheel for a song, the last rep gets what is left', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start the game' }).click()
  await page.getByRole('button', { name: 'Tricky Games for 300' }).click()
  await expect(page.getByRole('heading', { name: 'Bar for Bar' })).toBeVisible()
  await page.waitForTimeout(500)
  await shot(page, 'b1-bars-intro')
  await page.keyboard.press('Space')
  await expect(page.getByRole('figure', { name: 'Song wheel' })).toBeVisible()
  await shot(page, 'b2-bars-wheel')
  await page.keyboard.press('Space')
  await page.waitForTimeout(1500)
  await shot(page, 'b3-bars-spinning')
  await expect(page.getByRole('figure', { name: 'The wheel landed' })).toBeVisible({ timeout: 6000 })
  await page.waitForTimeout(500)
  await shot(page, 'b4-bars-landed')
  // After the reveal, the picked song and its video come up.
  await expect(page.getByRole('dialog').locator('.youtube iframe')).toBeAttached({ timeout: 8000 })
  await page.keyboard.press('y')
  // Team 2 spins from the two songs left; Team 3 gets the last one with no wheel.
  await page.keyboard.press('Space')
  await page.waitForTimeout(7800)
  await page.keyboard.press('x')
  await expect(page.getByRole('figure', { name: 'Song wheel' })).toHaveCount(0)
  await expect(page.getByText("Team Mistletoe's rep is up")).toBeVisible()
})
