import Link from 'next/link'
import { DEMO_URL } from '@/lib/site'
import { docHref, type Locale, type Persona, type TourVisual, WHY_UI, whyHref } from '@/lib/why/copy'
import { personaCode } from '@/lib/why/persona-code'
import { tourHash } from '@/lib/why/tour'
import { DeployButtons } from '../deploy-buttons'
import { ArrowIcon } from '../icons'
import { StabilityNote } from '../stability-note'
import { WhyJsonLd } from './json-ld'
import { PersonaCards, WhyCta } from './parts'
import { PersonaTour } from './persona-tour'

const pad = (i: number) => String(i + 1).padStart(2, '0')

/** One point's picture in the tour: an admin screenshot in a browser window, a code sample, or the deploy buttons. */
async function TourVisualView({ visual, alt, locale, from }: { visual: TourVisual; alt: string; locale: Locale; from: string }) {
  if ('code' in visual) {
    const { file, html } = await personaCode(visual.code)
    return (
      <div className="editor pt-code">
        <div className="editor-tabs">
          <span className="why-file">{file}</span>
        </div>
        <div className="panel" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    )
  }
  if ('deploy' in visual) {
    return (
      <div className="window pt-deploy">
        <div className="window-bar">
          <div className="dots"><i /><i /><i /></div>
          <div className="url">{alt}</div>
        </div>
        <div className="pt-deploy-body">
          <DeployButtons locale={locale} from={from} />
        </div>
      </div>
    )
  }
  return (
    <div className="window">
      <div className="window-bar">
        <div className="dots"><i /><i /><i /></div>
        <div className="url">your-site.com<b>/admin</b></div>
      </div>
      {/* eslint-disable @next/next/no-img-element -- static screenshots, one per theme */}
      <img className="shot only-dark" src={`/screenshots/${visual.shot}-${locale}-dark.webp`} alt={alt} width={1440} height={900} loading="lazy" decoding="async" />
      <img className="shot only-light" src={`/screenshots/${visual.shot}-${locale}-light.webp`} alt={alt} width={1440} height={900} loading="lazy" decoding="async" />
      {/* eslint-enable @next/next/no-img-element */}
    </div>
  )
}

/** /why/developers, /why/teams, /why/agencies, and their Thai pages. */
export async function PersonaPage({ persona, locale }: { persona: Persona; locale: Locale }) {
  const t = persona[locale]
  const ui = WHY_UI[locale]
  const from = `why-${persona.slug}-${locale}`
  const stops = t.points.map((p, i) => ({
    id: p.doc,
    n: pad(i),
    title: p.title,
    visual: <TourVisualView visual={persona.tour[i]} alt={p.title} locale={locale} from={from} />,
    caption: (
      <>
        <p>{p.body}</p>
        <Link className="why-more" href={docHref(p.doc, locale)}>
          {ui.readDocs} <ArrowIcon />
        </Link>
      </>
    ),
  }))
  return (
    <>
      <WhyJsonLd rest={persona.slug} locale={locale} />
      <section className="why-hero pt-hero">
        <div className="wrap">
          <div className="pt-head">
            <Link className="why-crumb" href={whyHref('', locale)}>
              {ui.menu}
            </Link>
            <span className="eyebrow">{t.eyebrow}</span>
            <h1>{t.title}</h1>
            <p className="lede">{t.lede}</p>
            <div className="cta-row">
              <Link className="btn primary" href={locale === 'th' ? '/th/docs/getting-started' : '/docs/getting-started'}>
                {ui.getStarted} <ArrowIcon />
              </Link>
              {DEMO_URL && (
                <a className="btn" href={DEMO_URL} data-umami-event="open-studio" data-umami-event-from={from}>
                  {ui.demo}
                </a>
              )}
            </div>
          </div>
          <PersonaTour label={ui.tourLabel} stops={stops} />
        </div>
      </section>

      <section className="section flush-top pt-sec">
        <div className="wrap">
          <div className="section-head">
            <h2>{t.problem.title}</h2>
          </div>
          <ol className="pt-cost">
            {t.problem.items.map((item, i) => (
              <li key={item}>
                <span aria-hidden="true">{pad(i)}</span>
                {item}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section flush-top pt-sec">
        <div className="wrap">
          <div className="section-head">
            <h2>{t.pointsTitle}</h2>
          </div>
          <div className="why-points pt-points">
            {t.points.map((p, i) => (
              <a key={p.doc} className="why-point" href={`#${tourHash(p.doc)}`}>
                <span className="pt-n" aria-hidden="true">{pad(i)}</span>
                <h3>{p.title}</h3>
                <p>{p.body}</p>
                <span className="why-more">
                  {ui.showIt} <ArrowIcon />
                </span>
              </a>
            ))}
          </div>
          {persona.slug === 'agencies' && <StabilityNote locale={locale} />}
        </div>
      </section>

      <section className="section flush-top">
        <div className="wrap pt-bottom">
          <div className="why-notfit">
            <h2>{ui.notFitTitle}</h2>
            <ul>
              {t.notFit.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="pt-others">
            <h2>{ui.forPages}</h2>
            <PersonaCards locale={locale} except={persona.slug} />
            <Link className="btn" href={whyHref('compare', locale)}>
              {ui.seeComparisons} <ArrowIcon />
            </Link>
          </div>
        </div>
      </section>

      <WhyCta locale={locale} from={from} />
    </>
  )
}
