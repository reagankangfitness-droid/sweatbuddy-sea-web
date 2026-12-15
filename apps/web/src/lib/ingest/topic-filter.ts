// Strict topic gate for events read from ticketing platforms (Meetup, Eventbrite, Luma, Tessera).
// An organiser's page can carry anything: a Pilates club's calendar may also list a tech talk
// or a book launch. Nothing goes live on the map unless its own title says it is a session.

/** Words that say "this is a fitness session". A title needs one to be published without review. */
const FITNESS_RE = new RegExp(
  `\\b(${[
    'runs?', 'running', 'runners?', 'jog', 'jogging', 'parkrun', '5k', '10k', 'marathon', 'trail',
    'padel', 'pickle\\s?ball', 'pickle', 'tennis', 'squash', 'badminton', 'racquet', 'racket',
    'pilates', 'reformer', 'barre', 'yoga',
    'bootcamp', 'boot camp', 'hiit', 'workout', 'work out', 'fitness', 'hyrox', 'calisthenics', 'crossfit',
    'sweat', 'cold plunge', 'ice bath', 'conditioning', 'strength', 'mobility', 'stretch',
    'swim', 'swimming', 'cycle', 'cycling', 'ride', 'spin class', 'hike', 'hiking', 'walk', 'walking',
    'boxing(?! day)', 'muay thai', 'zumba', 'climb', 'climbing', 'bouldering',
  ].join('|')})\\b`,
  'i',
)

/** Words that say "this is something else": tech, business, books, arts and crafts, talks. */
const OFF_TOPIC_RE = new RegExp(
  `\\b(${[
    'ai', 'a\\.i\\.', 'agents?', 'llms?', 'gpt', 'openai', 'codex', 'robotics',
    'hackathon', 'hack\\s?sprint', 'hack night', 'coding', 'coders?', 'developers?', 'builders?', 'openbuilder',
    'startups?', 'pitch(?:es|ing)?', 'decks?', 'web3', 'crypto', 'blockchain', 'tokenomics', 'saas',
    'aws', 'amazon web services', 'product managers?', 'founders? (?:night|dinner|mixer|meetup)',
    'webinar', 'workshop', 'masterclass', 'seminar', 'conference', 'summit', 'panel', 'fireside', 'talk', 'lecture',
    'book club', 'book launch', 'book talk', 'author', 'reading', 'journall?ing', 'writing',
    'investment', 'investors?', 'business', 'career', 'hiring', 'networking',
    'artists?', 'creatives?', 'craft', 'painting', 'pottery', 'comedy', 'karaoke', 'bollywood', 'dance social',
    'speed dating', 'mixer',
  ].join('|')})\\b`,
  'i',
)

/**
 * - `fitness`:   the title names a fitness activity and nothing else. Safe to publish.
 * - `unclear`:   no fitness word, or a fitness word next to an off-topic one
 *                ("Pickleball for Business Enthusiasts"). A person should look at it first.
 * - `off-topic`: only off-topic words ("AI Agent Night", "Furoshiki Bag Workshop"). Never listed.
 */
export type TopicVerdict = 'fitness' | 'unclear' | 'off-topic'

export function topicVerdict(title: string): TopicVerdict {
  const fitness = FITNESS_RE.test(title)
  const offTopic = OFF_TOPIC_RE.test(title)
  if (fitness && !offTopic) return 'fitness'
  if (offTopic && !fitness) return 'off-topic'
  return 'unclear'
}
