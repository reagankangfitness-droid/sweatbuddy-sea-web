// Cover photo credits, keyed by community slug.
// Club photos are used as the club's own promotional images; replace with the
// club's preferred photo if they ask, and remove on request.
export interface ImageCredit {
  label: string
  url: string
}

export const IMAGE_CREDITS: Record<string, ImageCredit> = {
  'running-department': { label: 'Running Department', url: 'https://www.runningdept.com/' },
  'fast-and-free-running-club': { label: 'Fast and Free Running Club', url: 'https://www.fastandfree.sg/' },
  offform: { label: 'OFF:FORM', url: 'https://weareoffform.com/' },
  mr25: { label: 'MR25', url: 'https://mr25.org.sg/' },
  runninghour: { label: 'Runninghour', url: 'https://runninghour.com/' },
  'singapore-frontrunners': { label: 'Singapore Frontrunners', url: 'https://linktr.ee/singaporefrontrunners' },
  'run-jpg': { label: 'Run.JPG', url: 'https://www.instagram.com/run.jpg_/' },
  'urban-milers': { label: 'Urban Milers', url: 'https://t.me/urbanmilers' },
  'chill-movement': { label: 'Chill Movement', url: 'https://www.chillmovement.sg/' },
  'fitfam-singapore': { label: 'FitFam', url: 'https://www.wefitfam.com/singapore' },
  caliversity: { label: 'Caliversity', url: 'https://caliversity.com/' },
  'singapore-pickleball-meetup-group': {
    label: 'Singapore Pickleball Meetup Group',
    url: 'https://www.meetup.com/singapore-pickleball-meetup-group/',
  },
  'run-alone-running-club': { label: '@runalone_runningclub', url: 'https://www.instagram.com/runalone_runningclub/' },
  'easy-pace-run-club': { label: '@easypaceonly', url: 'https://www.instagram.com/easypaceonly/' },
  'slowflo-run-club': { label: '@slowflo.rc', url: 'https://www.instagram.com/slowflo.rc/' },
  'r-movement': { label: '@rmovement.co', url: 'https://www.instagram.com/rmovement.co/' },
  'singapore-sosh-pilates': { label: '@singaporesosh', url: 'https://www.instagram.com/singaporesosh/' },
  'social-bellas-pilates': { label: '@thesocialbellas.sg', url: 'https://www.instagram.com/thesocialbellas.sg/' },
  'padel-game-match-social': { label: '@game.match.social', url: 'https://www.instagram.com/game.match.social/' },
  'east-coast-park-parkrun': { label: 'parkrun Singapore', url: 'https://www.parkrun.sg/eastcoastpark/' },
  'west-coast-park-parkrun': { label: 'parkrun Singapore', url: 'https://www.parkrun.sg/westcoastpark/' },
  'bishan-parkrun': { label: 'parkrun Singapore', url: 'https://www.parkrun.sg/bishan/' },
}

export function getImageCredit(slug: string): ImageCredit | null {
  return IMAGE_CREDITS[slug] ?? null
}
