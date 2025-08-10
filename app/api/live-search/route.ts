
import { NextResponse } from 'next/server'
import { slugCity } from '@/lib/slug'

type Source = 'ImmoScout24' | 'ImmoWelt' | 'Kleinanzeigen'

function portalUrls(city: string) {
  const s = slugCity(city)
  return [
    { source: 'ImmoScout24' as Source, url: `https://www.immobilienscout24.de/Suche/de/nordrhein-westfalen/${s}/wohnung-kaufen` },
    { source: 'ImmoWelt' as Source, url: `https://www.immowelt.de/liste/${s}/wohnungen/kaufen?sort=createdate` },
    { source: 'Kleinanzeigen' as Source, url: `https://www.kleinanzeigen.de/s-wohnung-kaufen/${s}/k0c196` },
  ]
}

function absoluteUrl(source: Source, href: string) {
  if (href.startsWith('http')) return href
  const base = source === 'ImmoScout24' ? 'https://www.immobilienscout24.de' :
               source === 'ImmoWelt' ? 'https://www.immowelt.de' :
               'https://www.kleinanzeigen.de'
  return base + href
}

async function fetchText(url: string) {
  const res = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119 Safari/537.36',
      'accept': 'text/html,application/xhtml+xml'
    },
    cache: 'no-store',
  })
  if (!res.ok) throw new Error('Fetch failed ' + res.status)
  return await res.text()
}

function extractLinks(source: Source, html: string) {
  const urls = new Set<string>()
  const patterns = source === 'ImmoScout24'
    ? [/href="(\/expose\/[^"]+)"/g, /href="(https:\/\/www\.immobilienscout24\.de\/expose\/[^"]+)"/g]
    : source === 'ImmoWelt'
    ? [/href="(\/expose\/[^"]+)"/g, /href="(https:\/\/www\.immowelt\.de\/expose\/[^"]+)"/g]
    : [/href="(\/s-anzeige\/[^"]+)"/g, /href="(https:\/\/www\.kleinanzeigen\.de\/s-anzeige\/[^"]+)"/g]

  for (const re of patterns) {
    let m: RegExpExecArray | null
    while ((m = re.exec(html)) !== null) {
      urls.add(absoluteUrl(source, m[1]))
    }
  }
  return Array.from(urls)
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const { cities = [] } = body || {}
  const selected: string[] = Array.isArray(cities) && cities.length ? cities : []

  const out: any[] = []
  for (const city of selected) {
    const targets = portalUrls(city)
    for (const t of targets) {
      try {
        const html = await fetchText(t.url)
        const links = extractLinks(t.source, html)
        const items = links.slice(0, 12).map((u) => ({
          id: `${t.source}-${city}-${u}`.slice(0, 200),
          title: `${city}: Exposé (${t.source})`,
          price: 0,
          pricePerSqm: undefined,
          city,
          rooms: undefined,
          size: undefined,
          source: t.source,
          url: u,
          postedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          priceHistory: [{ at: new Date().toISOString(), price: 0 }],
          status: 'new',
          isMock: false,
        }))
        out.push(...items)
      } catch (e) {
        // ignore failures per portal
      }
    }
  }

  return NextResponse.json({ items: out })
}
