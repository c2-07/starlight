import { parseLink } from './library.ts'
import type { Collection, Pin, RepositoryStats, SeedLibrary } from './types.ts'

interface SeedEntry {
  id: string
  url: string
  title: string
  description: string
  tags: string
  group: string
  ratio?: number
  avatar?: string
  repository?: RepositoryStats
}

// Each cover in /pins is a snapshot from the linked post, video, template or repository.
function video(id: string, title: string, author: string, tags: string, group = 'tech'): SeedEntry {
  return { id, url: `www.youtube.com/watch?v=${id}`, title, description: author, tags, group, ratio: 9 / 16 }
}

function post(
  id: string,
  title: string,
  author: string,
  tags: string,
  ratio = 1,
  type: 'p' | 'reel' = 'p',
): SeedEntry {
  return { id, url: `www.instagram.com/${type}/${id}/`, title, description: author, tags, group: 'football', ratio }
}

function repo(
  title: string,
  description: string,
  language: string,
  stars: number,
  forks: number,
  tags: string,
): SeedEntry {
  const [owner, id] = title.split('/')
  return {
    id,
    url: `github.com/${title}`,
    title,
    description,
    tags,
    group: 'code',
    ratio: id === 'next.js' ? 0.572 : 0.5,
    avatar: `/pins/avatar-${owner}.webp`,
    repository: { language, stars, forks },
  }
}

const entries: SeedEntry[] = [
  post('CmUv48DLvxd', 'Campeones del mundo', 'Leo Messi · @leomessi', 'messi,world cup,argentina'),
  video('ZvqYNSnsIDY', 'Welcome to MKBHQ! The Ultimate Video Studio Tour', 'Marques Brownlee', 'mkbhd,studio'),
  repo('ThePrimeagen/harpoon', 'Jump between marked files in Neovim.', 'Lua', 9246, 493, 'theprimeagen,neovim'),
  post('ClJqW1ZtmIl', 'Victory is a State of Mind', 'Cristiano Ronaldo · @cristiano', 'ronaldo,messi,chess'),
  video('w7i4amO_zaE', '0 to LSP : Neovim RC From Scratch', 'ThePrimeagen', 'neovim,lua', 'code'),
  post('DD-KT-OAL_U', 'It’s just a little cold', 'Cristiano Ronaldo · @cristiano', 'ronaldo,finland', 16 / 9, 'reel'),
  video('FKPw0JcmFrE', 'Smartphone Awards 2026!', 'Marques Brownlee', 'mkbhd,phones'),
  repo('motiondivision/motion', 'A modern animation library for React and JavaScript', 'TypeScript', 37594, 1835, 'animation,frontend'),
  video('js7_bCY6WEw', 'Layout is harder than you think..', 'ThePrimeagen', 'layout,frontend', 'code'),
  post('CmYyND_OYMl', 'Buen día!', 'Leo Messi · @leomessi', 'messi,world cup'),
  video('WbM7GP7QoEM', 'Are Rogue Waves Real?', 'Veritasium', 'physics,ocean', ''),
  {
    id: 'engineers',
    title: 'Effective Software Engineers: my free new Google video series',
    description: 'Addy Osmani',
    url: 'medium.com/@addyosmani/effective-software-engineers-my-free-new-google-video-series-361317933cae',
    tags: 'engineering,career',
    group: 'reading',
    ratio: 1.33,
  },
  video('I0wufgGa6VI', 'Computers have 11 years left to learn how to count...', 'Fireship', 'unix,2038', 'code'),
  post('CmcjUz3tXBa', 'Argentina, te amo', 'Leo Messi · @leomessi', 'messi,argentina,buenos aires', 1.25),
  repo('sveltejs/svelte', 'Web development for the rest of us', 'JavaScript', 90518, 5471, 'svelte,frontend'),
  video('UuPoIBXOttw', 'OnePlus 16 Review But I Respect Your Time', 'Marques Brownlee', 'mkbhd,phones'),
  {
    id: 'content-calendar',
    title: 'Basic Content Calendar',
    description: 'Notion',
    url: 'www.notion.com/templates/content-calendar',
    tags: 'publishing,planning',
    group: 'work',
    ratio: 0.625,
  },
  post('DQ3zR6-DPGm', 'Back at Camp Nou', 'Leo Messi · @leomessi', 'messi,barcelona'),
  video('HwmqZTnb7Co', 'I learned Odin', 'ThePrimeagen', 'odin,game development', 'code'),
  video('ZrAkCJS9H1s', 'We Flew to Spain for the Solar Eclipse', 'The Studio', 'mkbhd,eclipse,photography', ''),
  repo('shadcn-ui/ui', 'Composable, accessible components with thoughtful defaults.', 'TypeScript', 131867, 11215, 'ui,frontend'),
  video('KTDJiVpSDTI', 'Can You Trust MKBHD?', 'Marques Brownlee', 'mkbhd,reviews'),
  post('CmWkQIrNiwK', 'Flying home with the World Cup', 'Leo Messi · @leomessi', 'messi,world cup'),
  {
    id: 'hooks',
    title: 'Making Sense of React Hooks',
    description: 'Dan Abramov',
    url: 'medium.com/@dan_abramov/making-sense-of-react-hooks-fdbde8803889',
    tags: 'react,frontend',
    group: 'reading',
    ratio: 0.353,
  },
  video('7OFVKTmT1pI', 'Foldable Phones Should Have Failed. Why Didn’t They?', 'Mrwhosetheboss', 'phones,foldables'),
  repo('vercel/next.js', 'The React Framework', 'JavaScript', 144159, 32186, 'react,frontend'),
  video('G8vdu30EEfw', 'I like Game Programming', 'ThePrimeagen', 'game development', 'code'),
  {
    id: 'reading-list',
    title: 'Reading list',
    description: 'Irem Topcuoglu',
    url: 'www.notion.com/templates/reading-list',
    tags: 'books,reading',
    group: 'reading',
    ratio: 0.625,
  },
]

export function examples(): SeedLibrary {
  const collections: Collection[] = [
    { id: 'code', name: 'Development', icon: 'code', pinned: true },
    { id: 'football', name: 'Football', icon: 'football', pinned: true },
    { id: 'tech', name: 'Tech reviews', icon: 'tech' },
    { id: 'reading', name: 'Read later', icon: 'reading' },
    { id: 'work', name: 'Work', icon: 'work' },
  ]
  const now = Date.now()
  const favorites = new Set(['CmUv48DLvxd', 'ZvqYNSnsIDY', 'w7i4amO_zaE', 'CmcjUz3tXBa', 'ZrAkCJS9H1s'])
  const pins: Pin[] = entries.map(({ id, url, tags, group, ...fields }, i) => {
    const parsed = parseLink(url)
    if (!parsed) throw Error(`Invalid seed link: ${url}`)
    return {
      ...parsed,
      ...fields,
      id: `starter-${id}`,
      sample: true,
      favorite: favorites.has(id),
      image: `/pins/${id}.webp`,
      note: '',
      tags: tags.split(','),
      collections: group ? [group] : [],
      date: now - (1 + i * i) * 3600000,
    }
  })
  return { collections, pins, exampleVersion: 2 }
}
