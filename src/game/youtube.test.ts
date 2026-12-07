import { describe, expect, it } from 'vitest'
import { parseYouTube } from './youtube'

describe('parseYouTube', () => {
  it.each([
    ['https://www.youtube.com/watch?v=NrGGIoDL6U4&list=RDNrGGIoDL6U4&start_radio=1', 'NrGGIoDL6U4', 0],
    ['https://youtu.be/NrGGIoDL6U4?t=42', 'NrGGIoDL6U4', 42],
    ['https://www.youtube.com/watch?v=NrGGIoDL6U4&t=1m5s', 'NrGGIoDL6U4', 65],
    ['https://www.youtube.com/embed/NrGGIoDL6U4?start=30', 'NrGGIoDL6U4', 30],
    ['https://m.youtube.com/shorts/NrGGIoDL6U4', 'NrGGIoDL6U4', 0],
    ['NrGGIoDL6U4', 'NrGGIoDL6U4', 0],
  ])('%s', (link, id, start) => {
    expect(parseYouTube(link)).toEqual({ id, start })
  })

  it.each(['https://vimeo.com/123', 'not a link', 'https://www.youtube.com/watch?v=short'])('rejects %s', (link) => {
    expect(parseYouTube(link)).toBeNull()
  })
})
