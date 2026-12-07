# Tell a Hoe to Tell a Hoe

A Christmas Jeopardy-style party game for three teams. The laptop drives the TV, and each team's captain plays from their phone.

## Game night

```bash
npm install
npm run party
```

The terminal prints two links:

- **Host screen**: open `http://localhost:3000` on the laptop and put it on the TV.
- **Phones**: captains scan the QR code on the TV, or type the link. Phones must be on the **same Wi-Fi** as the laptop.

Each captain picks a team and can rename it from the phone. The name appears on the TV right away. If a phone dies, another phone can take over that team. A phone that refreshes gets its team back.

No phones? Everything also works with the host clicking and typing for teams.

If phones can't connect: check they're on the same Wi-Fi (not guest Wi-Fi or cellular), and allow incoming connections for Node if macOS asks.

## Development

```bash
npm run dev     # Vite (5173) + party server (3001) together; phones use the printed Network link
```

## How the game runs

1. **Setup**: team captains scan the QR on the TV and name their teams. You open **Phones → Show host remote QR** and scan it with your own phone. That's your remote, and the QR hides again once it connects.
2. **Turns**: teams take turns picking a present ("Team Eggnog's pick" on the TV and phones). The pick moves on after every finished present.
3. **Answering**: the team that picked answers first, out loud. If they're wrong, the next team gets a shot (full points), then the next.
4. **Your remote** shows the answer privately, plus:
   - a big **Pause timer & music** button
   - **Correct / Wrong** for whoever's turn it is
   - **Reveal**, award buttons for any team, **Nobody got it**, **Undo**, and **Back to board**
5. Finished presents unwrap, showing who won them. When the board is cleared, the winner screen plays.

The TV question screen stays clean (the question, the answer, and three team panels). Marking wrong answers and "nobody got it" happen on the remote, or with `W` / `N` on the laptop.

**Sound:** browsers mute a page until someone clicks it, and with the remote nobody touches the TV. So click anywhere on the TV once at the start. The TV shows a reminder until you do, and the remote warns you too.

### Question types

| Kind       | On phones | Scoring |
|------------|-----------|---------|
| `standard` | Shows whose turn it is. Teams answer out loud. | You judge: Correct, or Wrong to pass it on. |
| `fermi`    | **Every** team types an estimate (`1200`, `3.5k`, `2m`). | Closest on a log scale wins. The reveal drops each guess onto a number line, then the real answer. |
| `spelling` | Shows whose turn it is. The word never appears on screen, and clues blank it out. | The team spells it out loud and you judge from your card (or your remote). |
| `sled`     | **Sled Run**: name one thing per run, several runs in a row. | Krillion-style: rarer answers send your sled further down the mountain. |
| `crack`    | **Trivia Crack**: four boxes (Math, Science, Geography, History), one **Lock it in**. | You call each answer ✓ / ✗ on the remote. Each subject is a quarter of the tile. |

Typed answers show as "Locked in" on the TV until the reveal, so nobody can copy. For auto-scored types, **Give out points** awards every team at once, and **Undo** reverts that as one step.

**Tricky Games** is a mixed category: each tile can be any type (riddles, Sled Run, and more to come).

### Trivia Crack (first column)

Every tile is four questions, one per subject, each worth a quarter (25 on the 100 tile, 100 on the 400). Each subject has its own little character on the TV: **Digit** (Math), **Fizz** (Science), **Globe** (Geography) and **Scroll** (History).

1. The first Trivia Crack of the game opens on the rules. Later tiles skip straight to a short "get ready" card. Tap **Start Trivia Crack** on the remote (or press Space).
2. The questions appear on the TV and phones, and the music plays. Each phone fills in all four answers, then taps **Lock it in**. Answering closes by itself once every team is in, or tap **Close answers now**.
3. On the remote, tap **✓ Right** or **✗ Wrong** for each answer, so spelling doesn't matter. Blank answers count as wrong on their own.
4. Tap **Reveal Math**, then the next subject, and so on. Each subject goes to the team that picked the tile if it got it right. Otherwise it trickles down to the next team in turn that did. The buddy cheers in the winner's color, or slumps if nobody got it.
5. **Give out points** pays every team what it won. All four right takes the whole tile.

Extras a subject can have (see `src/data/board.ts`):
- `note`: shown on your remote only (what else to accept). The TV and phones show just `answer`.
- `aloud: true`: answered out loud by a representative. Phones have nothing to type there, and you call every team.
- `journey`: a route of countries. Revealing that subject plays an animated map of Europe with a car driving the route.
- `ladder: { seconds, points }`: the **Math Ladder** Daily Double (Trivia Crack 400). It comes last, after the other three are revealed. Each team hands its phone to its fastest math person, and you tap **Start the Math Ladder**. Everyone gets the same quick sums. A right answer climbs a rung (flashing green on the TV). A wrong one slips a rung, once per sum, and they're stuck until they fix it. The TV never shows the sums, only the ladders. When time's up, the highest climber takes the points, and ties share them.

### Bar for Bar (Tricky Games 300)

Each team sends one representative. Two rounds, **Christmas Songs** and **Throwbacks**, each worth **100** a song. Then the leader can go **double or nothing**.

1. Tap **Start Bar for Bar** on your remote. Turns go round by round, Team 1 then 2 then 3.
2. When a rep is ready, spin the wheel for their song. Your remote lists the songs left, so you can choose where it lands (the TV still spins), or tap **Random spin**. The last rep in a round gets whatever song is left.
3. Play the song and pause it. Tap **Got it** or **Missed**. A miss scores nothing, but they keep playing the next round. **Previous step** redoes a mis-tap.
4. **Double or nothing:** after both rounds, the team with the most Bar for Bar points can gamble them. On a tie, you pick who goes. Tap **Gamble** or **Keep** for them.
5. If they gamble, they call a category (Disney, Popular Country, Popular Rap) and you tap it. The wheel picks the song. Sing it right and their Bar for Bar points double; miss and they lose them.
6. **Give out points** adds every team's Bar for Bar total to the scoreboard.

**YouTube videos:** give a song a `youtube` link (a lyric or karaoke video) and it plays on the TV. Your remote gets **Play**, **Mute**, **Pause** and **volume − / +**. On the laptop, `P` plays or pauses, `M` mutes, and `-` / `=` change the volume.

In `board.ts`, each round has a `name`, `points` and a pool of `songs`, and `bonus` has its `categories`. A bonus category with no songs yet still works: the TV shows the category and you play one of your choosing.

Laptop keys: Space (start, spin, give out), `Y` got it, `X` missed, `G` gamble, `K` keep, `1`–`3` pick a category, Backspace previous step.

### Daily Tens (Tricky Games 200)

A ranked top-ten list ("Most Popular Cocktails"). All three teams play at the same time, with the captain typing on the phone:

1. Opening the tile shows the title and rules. Tap **Start Daily Tens** on your remote (or press Space).
2. Captains pick guesses. A right answer fills its slot on the list. A wrong answer costs one of **3 lives**, but repeating a guess costs nothing. A team with no lives left is out.
3. **No typing:** phones tap each guess from a grid of every option (the 10 answers plus decoys, A to Z), then tap **Lock it in**. The countdown music plays for the whole round. Answers the team already found are greyed out. Picking a decoy costs a life.
4. The TV shows each team's filled slots and lives, but never their answers, and each phone only gets its own team's answers.
5. **The first team to find all 10 wins the tile.** If everyone runs out of lives, or you tap **End the round now**, the most found wins. Then **Give out points** (or Space).

### Beerio Kart (Tricky Games 400)

A title card with the rules: Mario Kart on the Wii, 4 racers per team, one race, finish your drink before the finish line. After the race, tap the winning team on your remote (or the TV, or press 1/2/3), and they get 400.

### Sled Race (Tricky Games 100)

A Krillion-style round: **4 races**, each down a different real mountain (the Matterhorn, Mont Blanc, Mount Fuji, Denali). Each race starts back at the top.

0. **Intro:** opening the tile shows a "Sled Race" title screen with the rules, so you can explain the game. Tap **Start the Sled Race** on your remote (or press Space).
1. **Answering:** everyone answers at the same time. Each team **locks in** one answer on its phone, and it can't be changed. The timer closes answering when it runs out (your remote also has **End answering now**).
2. **Revealing:** every answer starts hidden. Tap **Reveal [team]'s answer** on your remote (or Space), and that team's sledder slides down. The rarer the answer, the further and longer the slide. A **Double Black** goes all the way to the lodge.
3. **Next race** once all three are revealed: a new mountain, and everyone starts back at the top.
4. After 4 races, **the most total points wins the whole tile**. Tied leaders each win it.

| Rating | Means | Points (and how far down the sled goes) |
|---|---|---|
| Bunny Hill | everyone says it | 10 |
| Off-Piste | not on your list, but you allow it (remote) | 15 |
| Green | common | 30 |
| Blue | less common | 60 |
| Black | very few say it | 85 |
| Double Black | almost nobody says it, so the sled reaches the lodge | 100 |
| Wipeout | not a valid answer | 0 |

In `board.ts`, each race has a `mountain`, a `prompt`, and `answers` sorted under `bunny` (Bunny Hill), `green` (Green), `blue` (Blue), `black` (Black) and `doubleBlack` (Double Black).

**Testing alone?** Open **Phones → Testing alone? Open practice phones** on the TV (or go to `/practice`) to get three phone screens side by side, one per team.

### Countdown music

When a question opens, its timer starts and countdown music plays: an arrangement of "Carol of the Bells" (public domain). Pausing the timer (`T`) pauses the music; revealing the answer or running out of time stops it. To start the timer yourself instead, untick **Start the timer and music when a question opens** on the setup screen. **Sound off** silences the music too.

### Host controls

- **Undo** reverts the last score change. If that was an award, the tile goes back on the board.
- **Edit scores** gives ±100 buttons and renaming. **Phones** shows the QR code again.
- **End game** jumps to the winner screen. **Back to the board** resumes the game.
- The game saves automatically. Refreshing the TV page doesn't lose scores.

### Keyboard (question open)

| Key | Action |
|-----|--------|
| `Space` / `Enter` | Reveal answer |
| `1` `2` `3` | Award to team 1/2/3 |
| `T` | Start/pause timer |
| `W` | The team whose turn it is got it wrong (passes it on) |
| `N` | Nobody got it |
| `Esc` | Back to board |

## Editing questions and points

Everything lives in [`src/data/board.ts`](src/data/board.ts):

- **Point values**: `POINT_VALUES` at the top (one line for the whole board).
- **Questions**: each needs a unique `id`.
- **Fermi napkin math**: give each Fermi question a `napkin` list of steps. They're written out after the reveal, on the TV, phones, and your remote:

  ```ts
  napkin: ['About 330 million people in the U.S.', '÷ 2.5 people per home ≈ 130 million homes', '130M × 20% ≈ 26 million trees'],
  ```
- **Sled Runs**: write each run's answers under their trail. A nested list is one answer plus its aliases:

  ```ts
  {
    prompt: "Name one of Santa's reindeer.",
    answers: {
      bunny: ['Rudolph'],
      green: ['Dasher', 'Dancer', 'Prancer'],
      blue: ['Comet', 'Cupid', 'Vixen'],
      black: [['Donner', 'Donder']],
      doubleBlack: ['Blitzen', 'Olive'],
    },
  }
  ```

  Small typos still match (e.g. "Blitzan" counts as Blitzen). Add as many runs as you like; the mountain gets longer to match.

- **Bonus rounds**: optional. Add `bonusValues: [100]` to `BOARD` to take that row off the board for a shorter game. The remote then lists those tiles under **Bonus rounds** so you can open them whenever you like. The game ends when the board is cleared, whether or not the bonus rounds were played.

`npm test` checks the board (4×4, ascending values, unique ids).

## Tests

```bash
npm test               # unit + integration (Vitest), including a real Socket.IO server
npm run test:coverage  # 80% threshold
npm run test:e2e       # Playwright: TV + phone browsers against the real server
npm run lint
```

## Layout

```
server/        party server: static files + Socket.IO relay, team slots, rate limiting, host-only check
src/shared/    message protocol (zod schemas) shared by browser and server
src/party/     host side: live round (buzzes, answers), public view (what phones may see), socket hook
src/phone/     the phone controller page (/play)
src/game/      game rules: reducer, answer checking, Fermi math, selectors, storage
src/data/      board content and point values
src/audio/     synthesized sound effects + speech
src/components/ TV screens: setup, board, scoreboard, question views, game over
```

The TV is the source of truth. The server only relays messages: phones send buzzes and answers in, and the TV sends out a filtered view that never includes answers before the reveal. Only a browser on the laptop itself (localhost) can act as the host.
