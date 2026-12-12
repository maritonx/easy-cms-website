import Link from 'next/link'
import { ArrowIcon } from './icons'

/** What 1.0 promises, from docs/versioning. On the home page and the Why pages. */
const COPY = {
  en: {
    title: 'Stable since 1.0',
    items: [
      'Breaking changes come only in a major release, each with an upgrade guide.',
      'A renamed API keeps working until the next major, with a warning.',
      'Every change is tested against databases made by older releases, on SQLite and Postgres.',
      'Security fixes reach the previous major for six months after the next one is out.',
    ],
    /** The same promises as a short lead and the rest, for the home page's card. */
    cards: [
      ['Breaking changes only in a major', 'Each one comes with an upgrade guide.'],
      ['Renamed APIs keep working', 'Until the next major, with a warning.'],
      ['Tested on old databases', 'Every change runs against databases made by older releases, on SQLite and Postgres.'],
      ['Six months of security fixes', 'For the previous major, after the next one is out.'],
    ],
    link: 'What the promise covers',
    href: '/docs/versioning',
  },
  th: {
    title: 'เสถียรตั้งแต่ 1.0',
    items: [
      'breaking change มาเฉพาะใน major release และมีคู่มืออัปเกรดทุกครั้ง',
      'API ที่เปลี่ยนชื่อยังใช้ได้จนถึง major ถัดไป พร้อมคำเตือน',
      'ทุกการเปลี่ยนแปลงทดสอบกับฐานข้อมูลที่สร้างจาก release เก่า ทั้ง SQLite และ Postgres',
      'major ก่อนหน้ายังได้ security fix ต่ออีกหกเดือนหลัง major ถัดไปออก',
    ],
    cards: [
      ['breaking change มาเฉพาะใน major', 'และมีคู่มืออัปเกรดทุกครั้ง'],
      ['API ที่เปลี่ยนชื่อยังใช้ได้', 'จนถึง major ถัดไป พร้อมคำเตือน'],
      ['ทดสอบกับฐานข้อมูลเก่า', 'ทุกการเปลี่ยนแปลงรันกับฐานข้อมูลที่สร้างจาก release เก่า ทั้ง SQLite และ Postgres'],
      ['security fix นานหกเดือน', 'สำหรับ major ก่อนหน้า หลัง major ถัดไปออก'],
    ],
    link: 'สัญญานี้ครอบคลุมอะไรบ้าง',
    href: '/th/docs/versioning',
  },
} as const

export function StabilityNote({ locale, card }: { locale: 'en' | 'th'; card?: boolean }) {
  const t = COPY[locale]
  if (card)
    return (
      <div className="stability-card">
        <div className="stability-top">
          <span className="stability-badge">1.0</span>
          <h3>{t.title}</h3>
        </div>
        <ul>
          {t.cards.map(([lead, rest]) => (
            <li key={lead}>
              <span className="tick" aria-hidden="true">
                <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="m2.5 6 2.5 2.5 4.5-5" />
                </svg>
              </span>
              <span>
                <b>{lead}</b> {rest}
              </span>
            </li>
          ))}
        </ul>
        <Link className="why-more" href={t.href}>
          {t.link} <ArrowIcon />
        </Link>
      </div>
    )
  return (
    <div className="stability">
      <div>
        <span className="stability-badge">1.0</span>
        <h3>{t.title}</h3>
      </div>
      <ul>
        {t.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <Link className="why-more" href={t.href}>
        {t.link} <ArrowIcon />
      </Link>
    </div>
  )
}
