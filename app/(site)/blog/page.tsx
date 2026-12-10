import type { Metadata } from 'next'
import { BlogIndex, blogMetadata, blogQuery } from '@/components/blog/blog-index'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ searchParams }: PageProps<'/blog'>): Promise<Metadata> {
  return blogMetadata('en', blogQuery(await searchParams))
}

export default async function Blog({ searchParams }: PageProps<'/blog'>) {
  return <BlogIndex locale="en" query={blogQuery(await searchParams)} />
}
