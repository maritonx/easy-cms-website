import type { Metadata } from 'next'
import { BlogIndex, blogMetadata, blogQuery } from '@/components/blog/blog-index'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ searchParams }: PageProps<'/th/blog'>): Promise<Metadata> {
  return blogMetadata('th', blogQuery(await searchParams))
}

export default async function Blog({ searchParams }: PageProps<'/th/blog'>) {
  return <BlogIndex locale="th" query={blogQuery(await searchParams)} />
}
