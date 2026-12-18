import Link from 'next/link'
import { CHECKED, COMPETITORS, type Competitor, EASY_CMS, ROW_GROUPS, ROWS, type RowKey } from '@/lib/why/compare'
import { COMPARE_OVERVIEW, docHref, type Locale, WHY_UI, whyHref } from '@/lib/why/copy'
import { CompareMatrix } from '../compare-matrix'
import { ArrowIcon } from '../icons'
import { WhyJsonLd } from './json-ld'
import { CompareCards, CompareTable, WhyCta } from './parts'

/** "17 October 2026" or "17 ตุลาคม 2569" style dates for "last checked". */
const checkedOn = (locale: Locale) =>
  new Date(`${CHECKED}T00:00:00Z`).toLocaleDateString(locale === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

function Sources({ competitors, locale }: { competitors: readonly Competitor[]; locale: Locale }) {
  const ui = WHY_UI[locale]
  return (
    <div className="why-sources">
      <div>
        <h2>{ui.sources}</h2>
        <p>{ui.checked(checkedOn(locale))}</p>
      </div>
      <ul>
        {competitors.flatMap((c) =>
          c.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} rel="noopener">
                {s.label}
              </a>
            </li>
          )),
        )}
      </ul>
    </div>
  )
}

function Hero({ locale, eyebrow, title, lede }: { locale: Locale; eyebrow: string; title: string; lede: string }) {
  return (
    <section className="why-hero">
      <div className="wrap">
        <Link className="why-crumb" href={whyHref('', locale)}>
          {WHY_UI[locale].menu}
        </Link>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
      </div>
    </section>
  )
}

/** /why/compare: everything in one table. */
export function CompareOverview({ locale }: { locale: Locale }) {
  const t = COMPARE_OVERVIEW[locale]
  return (
    <>
      <WhyJsonLd rest="compare" locale={locale} />
      <Hero locale={locale} eyebrow={t.eyebrow} title={t.title} lede={t.lede} />
      <section className="section flush-top">
        <div className="wrap">
          <CompareMatrix locale={locale} link={false} />
        </div>
      </section>
      <section className="section flush-top">
        <div className="wrap">
          <div className="section-head">
            <h2>{t.allTitle}</h2>
          </div>
          <CompareTable products={[EASY_CMS, ...COMPETITORS]} locale={locale} />
        </div>
      </section>
      <section className="section flush-top">
        <div className="wrap">
          <CompareCards locale={locale} />
        </div>
      </section>
      <section className="section flush-top">
        <div className="wrap">
          <Sources competitors={COMPETITORS} locale={locale} />
        </div>
      </section>
      <WhyCta locale={locale} from={`compare-${locale}`} />
    </>
  )
}

const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

/** The two products as chips wired into one box: how many questions, and when they were checked. */
function VersusChips({ competitor: c, locale }: { competitor: Competitor; locale: Locale }) {
  const ui = WHY_UI[locale]
  return (
    <div className="cmp-chips" aria-hidden="true">
      <div className="cmp-chip-row">
        <div className="cmp-chip ours">
          <code>{host(EASY_CMS.url)}</code>
          <b>{EASY_CMS.name}</b>
        </div>
        <div className="cmp-chip">
          <code>{host(c.url)}</code>
          <b>{c.name}</b>
        </div>
      </div>
      <svg viewBox="0 0 400 54" preserveAspectRatio="none">
        <path d="M100 0 V20 H190 V54" />
        <path d="M300 0 V20 H210 V54" />
      </svg>
      <div className="cmp-bus">
        {ui.questionCount(ROWS.length)}
        <small>{ui.checkedOn(checkedOn(locale))}</small>
      </div>
    </div>
  )
}

/**
 * Easy CMS and one product, topic by topic, laid out like a split diff: a header line per group,
 * numbered topics, and a topic whose two answers read the same dimmed and marked so. Colour only
 * tells the sides apart; nothing is marked better or worse. It stays dark in both themes, like the
 * code on /why.
 */
function CompareDiff({ competitor: c, locale }: { competitor: Competitor; locale: Locale }) {
  const ui = WHY_UI[locale]
  const same = (k: RowKey) => EASY_CMS.cells[k][locale] === c.cells[k][locale]
  const label = (k: RowKey) => ROWS.find((r) => r.key === k)?.label[locale]
  const total = ROW_GROUPS.reduce((n, g) => n + g.keys.length, 0)
  const nSame = ROW_GROUPS.flatMap((g) => g.keys).filter(same).length
  let n = 0
  return (
    <div className="cmp-diff">
      <table>
        <caption className="sr-only">{ui.vs(c.name)}</caption>
        <thead>
          <tr>
            <th scope="col">{ui.compareCol}</th>
            <th scope="col" className="ours">
              {EASY_CMS.name}
            </th>
            <th scope="col">{c.name}</th>
          </tr>
        </thead>
        {ROW_GROUPS.map((g) => (
          <tbody key={g.label.en}>
            <tr className="cmp-hunk">
              <th scope="rowgroup" colSpan={3}>
                @@ <b>{g.label[locale]}</b> · {ui.topics(g.keys.length)} @@
              </th>
            </tr>
            {g.keys.map((k) => (
              <tr key={k} className={same(k) ? 'same' : undefined}>
                <th scope="row">
                  <span className="cmp-n" aria-hidden="true">
                    {++n}
                  </span>
                  <span>{label(k)}</span>
                  {same(k) && <span className="cmp-same">{ui.same}</span>}
                </th>
                <td className="ours">
                  <span className="cmp-who">{EASY_CMS.name}</span>
                  {EASY_CMS.cells[k][locale]}
                </td>
                <td>
                  <span className="cmp-who">{c.name}</span>
                  {c.cells[k][locale]}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <p className="cmp-tally">{ui.tally(total, total - nSame, nSame, checkedOn(locale))}</p>
    </div>
  )
}

/** /why/compare/payload and the others: when to choose which, topic by topic, sources. */
export function ComparePage({ competitor: c, locale }: { competitor: Competitor; locale: Locale }) {
  const ui = WHY_UI[locale]
  return (
    <>
      <WhyJsonLd rest={`compare/${c.slug}`} locale={locale} />
      <section className="why-hero cmp-hero">
        <div className="wrap">
          <div className="cmp-head">
            <Link className="why-crumb" href={whyHref('', locale)}>
              {ui.menu}
            </Link>
            <span className="eyebrow">{ui.compareTitle}</span>
            <h1>
              {EASY_CMS.name} <em>{ui.vsWord}</em> {c.name}
            </h1>
            <p className="lede">{c.summary[locale]}</p>
          </div>
          <VersusChips competitor={c} locale={locale} />
        </div>
      </section>
      <section className="section flush-top cmp-sec">
        <div className="wrap">
          <div className="cmp-verdict">
            <div className="ours">
              <h2>{ui.chooseUs}</h2>
              <ol>
                {c.chooseUs[locale].map((item, i) => (
                  <li key={item}>
                    <span>{String(i + 1).padStart(2, '0')}</span>
                    {item}
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h2>{ui.chooseThem(c.name)}</h2>
              <ol>
                {c.chooseThem[locale].map((item, i) => (
                  <li key={item}>
                    <span>{String(i + 1).padStart(2, '0')}</span>
                    {item}
                  </li>
                ))}
              </ol>
            </div>
          </div>
          {c.moveGuide && (
            <Link className="why-move" href={docHref(c.moveGuide.doc, locale)}>
              <span>{c.moveGuide.text[locale]}</span>
              <b>{ui.moveGuide} →</b>
            </Link>
          )}
        </div>
      </section>
      <section className="section flush-top cmp-sec">
        <div className="wrap">
          <div className="cmp-side-head">
            <h2>{ui.sideTitle}</h2>
            <p>{ui.sideLede}</p>
          </div>
          <CompareDiff competitor={c} locale={locale} />
        </div>
      </section>
      <section className="section flush-top cmp-sec">
        <div className="wrap">
          <Sources competitors={[c]} locale={locale} />
          <nav className="cmp-others" aria-labelledby="cmp-others">
            <h2 id="cmp-others">{ui.otherComparisons}</h2>
            <ul>
              {COMPETITORS.filter((o) => o.slug !== c.slug).map((o) => (
                <li key={o.slug}>
                  <Link href={whyHref(`compare/${o.slug}`, locale)}>
                    {ui.vs(o.name)}
                    <ArrowIcon />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>
      <WhyCta locale={locale} from={`compare-${c.slug}-${locale}`} />
    </>
  )
}
