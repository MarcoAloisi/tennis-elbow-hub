import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// One icon per idea, one idea per icon. A new idea adds a line here; an old idea reuses its icon.
const ICONS: Record<string, string> = {
  ArrowDown: 'sorted, highest first',
  ArrowLeft: 'back',
  ArrowRight: 'go to another page of this site',
  ArrowUp: 'sorted, lowest first',
  ArrowUpDown: 'can be sorted',
  ArrowUpRight: 'opens another site',
  BookOpen: 'written guide',
  Check: 'chosen or done',
  ChevronDown: 'open this section',
  ChevronUp: 'close this section',
  CircleCheck: 'it worked',
  Clock: 'waiting',
  Copy: 'copy',
  FileText: 'match log file',
  Filter: 'filters',
  LogOut: 'log out',
  Maximize2: 'show on the court',
  Pencil: 'edit',
  Play: 'play',
  Plus: 'add',
  RefreshCw: 'load again',
  Search: 'search',
  Sparkles: 'written by AI',
  Star: 'rating',
  Trash2: 'delete',
  TriangleAlert: 'something went wrong',
  User: 'person',
  Video: 'video guide',
  X: 'close, clear or remove',
}
const SIZES = ['16', '20', '40']

// The header and the court have their own sizes until they are merged with the rest.
const SKIP = /App\.vue$|[\\/](court|nav)[\\/]/

const src = resolve(__dirname, '../..')
const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.vue') && !SKIP.test(file))
  .map((file) => ({ file, text: readFileSync(join(src, file), 'utf8') }))

describe('icons', () => {
  it('come from the list, one per idea', () => {
    const unknown = files.flatMap(({ file, text }) =>
      [...text.matchAll(/import\s*\{([^}]*)\}\s*from 'lucide-vue-next'/g)]
        .flatMap((match) => match[1].split(','))
        .map((name) => name.trim())
        .filter((name) => name && !(name in ICONS))
        .map((name) => `${file}: ${name}`),
    )
    expect(unknown).toEqual([])
  })

  it('use one of three sizes', () => {
    const odd = files.flatMap(({ file, text }) =>
      [...text.matchAll(/<[A-Z][^>]*?\s:size="(\d+)"/g)]
        .filter((match) => !SIZES.includes(match[1]))
        .map((match) => `${file}: ${match[0]}`),
    )
    expect(odd).toEqual([])
  })
})
