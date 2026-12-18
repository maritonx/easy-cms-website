import Link from 'next/link'
import { getRoadmapLevels } from '@/lib/cms'
import { COMPETITORS, ROWS } from '@/lib/why/compare'
import { docHref, type Locale, PERSONAS, WHY_OVERVIEW, WHY_UI, whyHref } from '@/lib/why/copy'
import { editorCode } from '@/lib/why/editor-code'
import { InstallCommand } from '../home/install-command'
import { ArrowIcon, FeatureIcon } from '../icons'
import { LevelsStrip } from '../levels-strip'
import { StabilityNote } from '../stability-note'
import { ComparePicker } from './compare-picker'
import { ConfigEditor } from './config-editor'
import { WhyJsonLd } from './json-ld'
import { WhyCta } from './parts'
import { WhySpine } from './spine'
import { StackChips } from './stack-chips'

/**
 * /why and /th/why: more than a CMS. The hero wires six services into one config file and opens
 * that file in an editor, with what it gives you beside it. Then six reasons, the comparisons one
 * at a time, the levels, who it's for and when it isn't a fit. A circuit trace (the spine) runs
 * from the editor down the page and touches each section.
 */
export async function WhyOverview({ locale }: { locale: Locale }) {
  const t = WHY_OVERVIEW[locale]
  const ui = WHY_UI[locale]
  const docs = locale === 'th' ? '/th/docs' : '/docs'
  const [levels, code] = await Promise.all([getRoadmapLevels(), editorCode()])
  return (
    <>
      <WhyJsonLd rest="" locale={locale} />
      <div className="why3">
        <WhySpine />
        <section className="why3-hero">
          <div className="wrap">
            <div className="why3-head">
              <div>
                <span className="eyebrow">{t.eyebrow}</span>
                <h1>
                  {t.title} <em>{t.accent}</em>
                </h1>
                <p className="lede">{t.lede}</p>
              </div>
              <div className="why3-start">
                <Link className="btn primary" href={`${docs}/getting-started`}>
                  {t.start} <ArrowIcon />
                </Link>
                <InstallCommand copyLabel={ui.copy} copiedLabel={ui.copied} from={`why-hero-${locale}`} />
              </div>
            </div>
            <StackChips parts={t.stack.parts} bill={t.stack.bill} build={t.stack.build} />
            <ConfigEditor
              file={code.file}
              label={t.editor.label}
              tabs={t.editor.tabs}
              panels={{
                admin: (
                  <div className="window">
                    <div className="window-bar">
                      <div className="dots"><i /><i /><i /></div>
                      <div className="url">your-site.com<b>/admin/collections/posts</b></div>
                    </div>
                    {/* eslint-disable @next/next/no-img-element -- static screenshots, one per theme */}
                    <img className="only-dark" src={`/screenshots/preview-${locale}-dark.webp`} alt={t.previewAlt} width={1440} height={900} />
                    <img className="only-light" src={`/screenshots/preview-${locale}-light.webp`} alt={t.previewAlt} width={1440} height={900} />
                    {/* eslint-enable @next/next/no-img-element */}
                  </div>
                ),
                types: <div className="why3-snippet" dangerouslySetInnerHTML={{ __html: code.query }} />,
                db: <div className="why3-snippet" dangerouslySetInnerHTML={{ __html: code.database }} />,
              }}
            />
          </div>
        </section>

        <section className="why3-sec" id="reasons">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow" data-spine>{t.reasonsEyebrow}</span>
              <h2>{t.pillarsTitle}</h2>
            </div>
            <div className="why3-reasons">
              {t.pillars.map((p, i) => (
                <Link key={p.title} href={docHref(p.doc, locale)}>
                  <span className="why3-reason-top">
                    <FeatureIcon name={p.icon} />
                    <code>{String(i + 1).padStart(2, '0')}</code>
                  </span>
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                  <span className="why3-proof">{p.proof}</span>
                </Link>
              ))}
            </div>
            <div style={{ marginTop: 40 }}>
              <StabilityNote locale={locale} />
            </div>
          </div>
        </section>

        <section className="why3-sec closes" id="compare">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow" data-spine>{ui.compareTitle}</span>
              <h2>{t.compareTitle}</h2>
              <p>{t.compareLede}</p>
            </div>
            <ComparePicker
              label={ui.pickLabel}
              read={ui.readCompare}
              table={{ href: whyHref('compare', locale), label: ui.fullTable.link }}
              items={COMPETITORS.map((c) => ({
                slug: c.slug,
                name: c.name,
                vs: ui.vs(c.name),
                summary: c.summary[locale],
                href: whyHref(`compare/${c.slug}`, locale),
              }))}
            />
            <p className="why3-tablenote">
              <b>{ui.fullTable.lead}</b> {ui.fullTable.text(ROWS.length, COMPETITORS.length + 1)}
            </p>
          </div>
        </section>

        <LevelsStrip locale={locale} levels={levels} />

        <section className="why3-sec flush" id="for">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow" data-spine>{t.forTitle}</span>
              <h2>{t.forHeading}</h2>
            </div>
            <div className="why3-for">
              {PERSONAS.map((p) => (
                <Link key={p.slug} className="why3-who" href={whyHref(p.slug, locale)}>
                  <span className="cat">{p[locale].eyebrow}</span>
                  <h3>{p[locale].title}</h3>
                  <p>{p[locale].menu.hint}</p>
                  <span className="why-more">
                    {p[locale].menu.label} <ArrowIcon />
                  </span>
                </Link>
              ))}
              <div className="why3-notfit" id="not-a-fit">
                <h3>{ui.notFitTitle}</h3>
                <p>{t.notFit.lead}</p>
                <ul>
                  {t.notFit.items.map(([what, why]) => (
                    <li key={what}>
                      <b>{what}</b>
                      <span>{why}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </div>

      <WhyCta locale={locale} from={`why-${locale}`} />
    </>
  )
}
