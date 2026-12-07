import type { Board } from '../game/types'
import { ANIMATED_SONGS_RUN } from './sledBanks/animatedSongs'
import { BOOK_HEROES_RUN } from './sledBanks/bookHeroes'
import { GREEN_PRODUCE_RUN } from './sledBanks/greenProduce'

/**
 * Point values for rows 1–4. Change this one line to rescore the whole board.
 */
export const POINT_VALUES = [100, 200, 300, 400] as const
const [ROW_1, ROW_2, ROW_3, ROW_4] = POINT_VALUES

/**
 * SAMPLE CONTENT: replace with the real questions before game night.
 *
 * Kinds:
 *  - crack:    Trivia Crack. One question per subject (math, science, geography, history), each worth
 *              a quarter. Teams type all four on their phones; the host calls each answer right or
 *              wrong. The picking team keeps what it got right; misses trickle down in turn.
 *  - standard: prompt is shown; the picking team answers first, then the rest in turn; the host judges.
 *  - fermi:    teams type an estimate; closest by order of magnitude wins. `numericAnswer` drives the math.
 *  - spelling: `prompt` is the word. It's read aloud (never shown) with the definition and sentence.
 *  - bars:     Bar for Bar. One representative per team; level by level you spin a wheel for their
 *              song, play it, pause, and they finish it. Each level is a pool of songs (one per team
 *              or more) with its own points; the last rep in a level gets the song that's left. `youtube` (a lyric or karaoke video link) plays on the TV with Play /
 *              Mute / Pause on the remote. Without a video, `cue` is where you pause and `lyrics`
 *              show on the TV behind them.
 *  - tens:     Daily Tens. Every team taps guesses for a ranked top-ten list from a picker on
 *              the captain's phone (the answers plus `decoys`); wrong guesses cost one of `lives`.
 *              First to find all ten wins.
 *  - event:    a game played off-screen (Beerio Kart on the Wii). The TV shows the title and
 *              `rules`; the host picks the winning team, who gets the full value.
 *  - sled:     Sled Race, a Krillion-style round of races, each down a real `mountain`. Every team
 *              locks in one answer per race; answers are sorted onto trails from `bunny` (everyone says
 *              it, Bunny Hill) through `green` (Green), `blue` (Blue), `black` (Black) to
 *              `doubleBlack` (Double Black: all the way to the lodge). Rarer answers slide further.
 *              A nested list is one answer plus its aliases: ['Donner', 'Donder']. Typos still count.
 */
export const BOARD: Board = {
  categories: [
    {
      id: 'trivia',
      title: 'Trivia Crack',
      blurb: 'Math, Science, Geography, History.',
      questions: [
        {
          id: 'trivia-100',
          kind: 'crack',
          value: ROW_1,
          title: 'Trivia Crack',
          questions: [
            { subject: 'math', prompt: 'How many feet are in 28 yards?', answer: '84 feet', note: '3 feet in a yard: 28 × 3' },
            { subject: 'science', prompt: 'What is the chemical formula for glucose?', answer: 'C₆H₁₂O₆' },
            { subject: 'geography', prompt: 'What is the largest ocean on Earth?', answer: 'The Pacific Ocean' },
            { subject: 'history', prompt: 'Name any 3 amendments in the Bill of Rights.', answer: 'Free speech & religion · Bear arms · No quartering soldiers · No unreasonable searches · Remain silent · Speedy trial & a lawyer · Jury trial · No cruel punishment · Other rights stay with the people · Other powers go to the states', note: 'Any 3 count. 1 speech, religion, press, assembly, petition · 2 bear arms · 3 no quartering soldiers · 4 no unreasonable searches · 5 remain silent / no double jeopardy / due process · 6 speedy public trial and a lawyer · 7 jury trial in civil cases · 8 no cruel and unusual punishment or excessive bail · 9 rights not listed still belong to the people · 10 powers not given to the federal government go to the states or the people' },
          ],
        },
        {
          id: 'trivia-200',
          kind: 'crack',
          value: ROW_2,
          title: 'Trivia Crack',
          questions: [
            { subject: 'math', prompt: 'A $120 coat is 25% off, then another 10% off the sale price. What do you pay?', answer: '$81', note: '$120 → $90 → $81. Not $78: the 10% comes off the sale price' },
            { subject: 'science', prompt: "What is the chemical symbol for gold, one of the Wise Men's gifts?", answer: 'Au' },
            { subject: 'geography', prompt: 'Name an island in Asia.', answer: 'Borneo, Sumatra, Java, Bali, Honshu, Taiwan, Sri Lanka, Luzon…', note: 'Any real one counts, e.g. Borneo, Sumatra, Java, Bali, Honshu, Hokkaido, Taiwan, Sri Lanka, Luzon, Mindanao, Hainan, Singapore, Phuket, Jeju, Sakhalin, the Maldives' },
            { subject: 'history', prompt: 'What event started World War I?', answer: 'The assassination of Archduke Franz Ferdinand', note: 'Of Austria-Hungary, in Sarajevo, June 1914' },
          ],
        },
        {
          id: 'trivia-300',
          kind: 'crack',
          value: ROW_3,
          title: 'Trivia Crack',
          questions: [
            { subject: 'math', prompt: 'What is 3 + 6 × (5 + 4) ÷ 3 − 7?', answer: '14', note: 'Brackets 9, then 6 × 9 = 54, ÷ 3 = 18, then 3 + 18 − 7. Left to right gives the trap answer 20' },
            { subject: 'science', prompt: 'Which planet is farthest from Earth?', answer: 'Neptune', note: 'Pluto is not a planet anymore' },
            { subject: 'geography', prompt: 'Name a country in the top 20 smallest by population.', answer: 'Vatican City, Tuvalu, Nauru, Palau, San Marino, Monaco, Liechtenstein…', note: 'Any of: Vatican City, Tuvalu, Nauru, Palau, San Marino, Monaco, Liechtenstein, Marshall Islands, St Kitts and Nevis, Dominica, Andorra, Antigua and Barbuda, St Vincent and the Grenadines, Tonga, Micronesia, Grenada, Seychelles, Kiribati, St Lucia, Samoa. Next up (21st, your call): São Tomé and Príncipe' },
            { subject: 'history', prompt: 'Name the last 7 US presidents in order, starting with the current one (7 different people).', answer: 'Trump, Biden, Obama, George W. Bush, Clinton, George H. W. Bush, Reagan', note: 'Must be in this order' },
          ],
        },
        {
          id: 'trivia-400',
          kind: 'crack',
          value: ROW_4,
          title: 'Trivia Crack',
          questions: [
            {
              subject: 'science',
              prompt: 'Your DNA is the recipe for building proteins. Proteins are long chains of smaller building blocks. What are those building blocks called?',
              answer: 'Amino acids',
              note: 'Singular "amino acid" is fine. Not nucleotides: those are the building blocks of DNA itself',
            },
            {
              subject: 'geography',
              prompt: 'Start in Italy. Drive north, then east, then east again, then north. You end up in Ukraine. Name every country you pass through, in order.',
              answer: 'Austria → Hungary → Romania → Ukraine',
              note: 'Accept any route that obeys every turn and ends in Ukraine. Slovenia instead of Austria also works (Slovenia → Hungary is east)',
              journey: [
                { country: 'Italy', at: [11.3, 44.5] },
                { country: 'Austria', at: [12.0, 47.3] },
                { country: 'Hungary', at: [19.8, 47.1] },
                { country: 'Romania', at: [24.5, 46.3] },
                { country: 'Ukraine', at: [26.0, 49.4] },
              ],
            },
            {
              subject: 'history',
              prompt: 'Which American general famously switched sides to the British during the Revolutionary War?',
              answer: 'Benedict Arnold',
              note: '1780: his plan to hand West Point to the British',
            },
            {
              subject: 'math',
              prompt: 'Daily Double: Math Ladder',
              answer: 'Highest climber takes 300',
              note: 'Ties share it',
              ladder: { seconds: 60, points: 300 },
            },
          ],
        },
      ],
    },
    {
      id: 'fermi',
      title: 'Christmas Estimations',
      blurb: 'Closest guess wins.',
      questions: [
        {
          id: 'fermi-100',
          kind: 'fermi',
          value: ROW_1,
          prompt: 'How many total points were scored in the NFL\'s three Christmas Day games in 2025?',
          // Cowboys 30, Commanders 23 · Vikings 23, Lions 10 · Broncos 20, Chiefs 13.
          answer: '119 points',
          numericAnswer: 119,
          unit: 'points',
          napkin: [
            '3 games on Christmas Day',
            'A typical NFL team scores about 22 points a game',
            '2 teams × 22 ≈ 44 points a game',
            '3 × 44 ≈ 132 points (the real total was 119)',
          ],
        },
        {
          id: 'fermi-200',
          kind: 'fermi',
          value: ROW_2,
          prompt: 'If you listened to every Taylor Swift song on Spotify, how many seconds would it take?',
          // Exact: the official track lengths of all 215 songs, using Taylor's Version (with vault tracks)
          // for Fearless, Speak Now, Red and 1989, and the standard edition of the other eight.
          answer: '51,119 seconds (14 hours, 11 minutes, 59 seconds)',
          numericAnswer: 51_119,
          unit: 'seconds',
          napkin: [
            '12 albums, about 18 songs each (the Taylor\'s Versions have extra vault tracks): about 215 songs',
            'An average song runs about 4 minutes: 240 seconds',
            '215 × 240 ≈ 51,600 seconds',
            'The real total: 51,119 seconds, just over 14 hours',
          ],
        },
        {
          id: 'fermi-300',
          kind: 'fermi',
          value: ROW_3,
          prompt: 'How many times was Mariah Carey\'s "All I Want for Christmas Is You" streamed on Spotify on Christmas Eve 2025?',
          // Spotify's global daily chart, December 24, 2025: #1 with 23,338,007 streams.
          answer: '23,338,007 streams',
          numericAnswer: 23_338_007,
          unit: 'streams',
          napkin: [
            'Spotify has about 700 million users',
            'Most of them play some Christmas music on Christmas Eve',
            'About 1 in 30 plays this song once: 700M ÷ 30 ≈ 23 million',
            'The real count: 23,338,007, the #1 song in the world that day',
          ],
        },
        {
          id: 'fermi-400',
          kind: 'fermi',
          value: ROW_4,
          prompt: 'How many candy canes, laid flat, would it take to cover the field at Soldier Field?',
          // An estimate: a standard NFL field (end zones included) tiled with standard 5-inch candy canes.
          answer: 'About 4.1 million candy canes',
          numericAnswer: 4_100_000,
          unit: 'candy canes',
          napkin: [
            'An NFL field with end zones: 120 × 53⅓ yards = 360 × 160 feet',
            '360 × 160 = 57,600 square feet ≈ 8.3 million square inches',
            'A 5-inch candy cane laid flat, hook and all, covers about 2 square inches',
            '8.3 million ÷ 2 ≈ 4.1 million candy canes',
          ],
        },
      ],
    },
    {
      id: 'spelling',
      title: 'Spelling Bee',
      blurb: 'No autocorrect.',
      questions: [
        {
          id: 'spelling-100',
          kind: 'spelling',
          value: ROW_1,
          prompt: 'Kardashian',
          answer: 'K-A-R-D-A-S-H-I-A-N',
          definition: 'The last name of the famous reality TV family that keeps up with itself.',
          sentence: 'Every Kardashian somehow has a different skincare line.',
        },
        {
          id: 'spelling-200',
          kind: 'spelling',
          value: ROW_2,
          prompt: 'capitalism',
          answer: 'C-A-P-I-T-A-L-I-S-M',
          definition: 'An economic system where private businesses compete for profit. Some say it is the real reason for the season.',
          sentence: 'Black Friday is capitalism wearing a Santa hat.',
        },
        {
          id: 'spelling-300',
          kind: 'spelling',
          value: ROW_3,
          prompt: 'mischievous',
          answer: 'M-I-S-C-H-I-E-V-O-U-S',
          definition: 'Playfully causing trouble. Exactly what Santa is checking for on the naughty list.',
          sentence: 'The mischievous elf hid all the car keys in the Christmas tree.',
        },
        {
          id: 'spelling-400',
          kind: 'spelling',
          value: ROW_4,
          prompt: "hors d'oeuvres",
          answer: "H-O-R-S, D-apostrophe-O-E-U-V-R-E-S",
          definition: 'Small appetizers served before the main meal, from the French for "outside the work".',
          sentence: "Uncle Mike filled up on hors d'oeuvres and skipped dinner entirely.",
        },
      ],
    },
    {
      id: 'tricky',
      title: 'Tricky Games',
      blurb: 'A different game every time.',
      questions: [
        {
          id: 'tricky-100',
          kind: 'sled',
          value: ROW_1,
          title: 'Sled Race',
          runs: [
            {
              mountain: 'the Matterhorn',
              prompt: "Name one of Santa's reindeer.",
              answers: {
                bunny: ['Rudolph'],
                green: ['Dasher', 'Dancer', 'Prancer'],
                blue: ['Comet', 'Cupid', 'Vixen'],
                black: [['Donner', 'Donder']],
                doubleBlack: [['Blitzen', 'Blixem'], 'Olive'],
              },
            },
            // Races 2 to 4 have big answer banks; each lives in its own file.
            ANIMATED_SONGS_RUN,
            BOOK_HEROES_RUN,
            GREEN_PRODUCE_RUN,
          ],
        },
        {
          id: 'tricky-200',
          kind: 'tens',
          value: ROW_2,
          title: 'Daily Tens',
          prompt: 'Most Popular Cocktails',
          lives: 3,
          answers: [
            'Margarita',
            'Martini',
            ['Moscow Mule', 'Mule'],
            'Espresso Martini',
            'Old Fashioned',
            'Mojito',
            ['Long Island Iced Tea', 'Long Island'],
            ['Spritz', 'Aperol Spritz'],
            'Mimosa',
            'Bellini',
          ],
          // The rest of the "All possible answers" list (shown with the ten in the phone's picker).
          // Shown on the how-to-play phone before the round: a decoy, so it gives nothing away.
          example: 'Piña Colada',
          decoys: [
            'Aviation',
            'Bloody Mary',
            'Blue Lagoon',
            'Bramble',
            'Caipirinha',
            'Cosmopolitan',
            'Cuba Libre',
            'Daiquiri',
            "Dark 'n' Stormy",
            'French 75',
            'French Martini',
            'Fuzzy Navel',
            'Gibson',
            'Gimlet',
            'Godfather',
            'Grasshopper',
            'Hurricane',
            'Irish Coffee',
            'Jägerbomb',
            'Kamikaze',
            'Mai Tai',
            'Manhattan',
            'Mint Julep',
            'Mudslide',
            'Negroni',
            'Paloma',
            'Piña Colada',
            'Rusty Nail',
            'Sazerac',
            'Screwdriver',
            'Sex on the Beach',
            'Sidecar',
            'Singapore Sling',
            'Tequila Sunrise',
            'Tom Collins',
            'Vesper',
            'Whiskey Sour',
            'White Russian',
          ],
        },
        {
          id: 'tricky-300',
          kind: 'bars',
          value: ROW_3,
          title: 'Bar for Bar',
          levels: [
            {
              name: 'Christmas Songs',
              points: 100,
              songs: [
                { title: 'All I Want for Christmas Is You', artist: 'Mariah Carey', youtube: 'https://www.youtube.com/watch?v=NrGGIoDL6U4', cue: '', lyrics: [] },
                { title: 'Last Christmas', artist: 'Wham!', youtube: 'https://www.youtube.com/watch?v=KhqNTjbQ71A', cue: '', lyrics: [] },
                { title: 'Mistletoe', artist: 'Justin Bieber', youtube: 'https://www.youtube.com/watch?v=Ba1Je-EsM-8', cue: '', lyrics: [] },
              ],
            },
            {
              name: 'Throwbacks',
              points: 100,
              songs: [
                { title: 'Breaking Free', artist: 'High School Musical', youtube: 'https://www.youtube.com/watch?v=ZsanLS4pUkQ', cue: '', lyrics: [] },
                { title: 'Love Story', artist: 'Taylor Swift', youtube: 'https://www.youtube.com/watch?v=uW5TFOFcLJM', cue: '', lyrics: [] },
                { title: 'F**k You', artist: 'CeeLo Green', youtube: 'https://www.youtube.com/watch?v=CAV0XrbEwNc', cue: '', lyrics: [] },
              ],
            },
          ],
          // After both rounds, the leading team can go double or nothing.
          bonus: {
            title: 'Double or Nothing',
            categories: [
              {
                name: 'Disney',
                songs: [
                  { title: 'Under the Sea', artist: 'The Little Mermaid', youtube: 'https://www.youtube.com/watch?v=BRS2YwEnY8c', cue: '', lyrics: [] },
                  { title: 'Hakuna Matata', artist: 'The Lion King', youtube: 'https://www.youtube.com/watch?v=1djExjes5G4', cue: '', lyrics: [] },
                  { title: 'Let It Go', artist: 'Frozen', youtube: 'https://www.youtube.com/watch?v=7LLB8u092JY', cue: '', lyrics: [] },
                ],
              },
              {
                name: 'Popular Country',
                songs: [{ title: 'More Than My Hometown', artist: 'Morgan Wallen', youtube: 'https://www.youtube.com/watch?v=byFZ6AQcjvo', cue: '', lyrics: [] }],
              },
              {
                name: 'Popular Rap',
                songs: [{ title: 'Heartless', artist: 'Kanye West', youtube: 'https://www.youtube.com/watch?v=48SsnqG55pw', cue: '', lyrics: [] }],
              },
            ],
          },
        },
        {
          id: 'tricky-400',
          kind: 'event',
          value: ROW_4,
          title: 'Beerio Kart',
          tagline: 'Mario Kart on the Wii. Winner takes 400.',
          rules: ['4 racers per team.', 'One race.', 'Finish your drink before you cross the finish line.'],
        },
      ],
    },
  ],
}
