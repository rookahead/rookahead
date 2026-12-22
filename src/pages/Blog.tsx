import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from '../components/Link'
import { PageHeader } from '../components/PageHeader'
import { Skel } from '../components/Skeleton'
import { startKnight } from '../lib/boardKnight'
import { inApp } from '../lib/install'
import { navigate, usePathname } from '../lib/router'
import '../boardKnight.css'

/** A post as the blog's build lists it (scripts/build-blog.mjs, /blog/posts.json). */
interface Post {
  slug: string
  title: string
  description: string
  date: string
  minutes: number
  /** Its picture, wide (the newest post's) and for the small square. */
  picture: { full: string; small: string }
}

const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

let cached: Post[] | null = null

/** The list, on the board with the knight (boardKnight.ts), who has a strip of it over the newest post. */
function KnightBoard({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(
    () =>
      startKnight(ref.current!, {
        solid: '.blog-card, .blog-card-skel, .blog-note',
        knight: '<span class="card-piece knight white"></span>',
        pawn: '<span class="card-piece pawn black"></span>',
      }),
    [],
  )
  return (
    <div className="blog-posts knight-host" ref={ref}>
      {children}
    </div>
  )
}

/** The posts; what came before stays while they're asked for. */
function usePosts() {
  const [posts, setPosts] = useState(cached)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (cached) return
    // Asked for anew each time: an older copy the browser kept may not have what this version shows.
    fetch('/blog/posts.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((list: Post[]) => setPosts((cached = list)))
      .catch(() => setFailed(true))
  }, [])
  return { posts, failed }
}

/**
 * A post opened in the app, on a phone: the blog's own page in a frame, showing just the post. Desktop has the blog
 * itself, at the same addresses.
 */
export function BlogPage() {
  const slug = /^\/blog\/([a-z0-9-]+)\/?$/.exec(usePathname())?.[1]
  const { posts } = usePosts()

  // A link in a post: another post opens here, the rest of the site in the app, and other sites outside it.
  useEffect(() => {
    const open = (e: MessageEvent) => {
      const href = e.origin === location.origin && (e.data as { rookaheadOpen?: unknown })?.rookaheadOpen
      if (typeof href !== 'string') return
      const url = new URL(href)
      if (url.origin === location.origin) navigate(url.pathname + url.search + url.hash)
      else if (inApp()) location.assign(url.href)
      else window.open(url.href, '_blank', 'noopener')
    }
    window.addEventListener('message', open)
    return () => window.removeEventListener('message', open)
  }, [])

  const post = posts?.find((p) => p.slug === slug)
  return (
    <div className="blog-page reading">
      <PageHeader back="/blog" phoneTitle={post?.title ?? 'Blog'} />
      <iframe key={slug} className="blog-frame" src={`/blog/${slug}${location.hash}`} title={post?.title ?? 'Post'} />
    </div>
  )
}

/** The posts, for a phone's Community (pages/Feed.tsx). */
export function BlogPosts() {
  const { posts, failed } = usePosts()
  return (
    <KnightBoard>
      <div className="blog-list">
        {failed && <p className="blog-note">The posts didn’t load. Check your connection.</p>}
        {!posts && !failed && [0, 1, 2].map((i) => <Skel key={i} className={`home-card blog-card-skel ${i ? '' : 'latest'}`} />)}
        {/* The newest post is the big one, its picture over the words; the rest have theirs beside. */}
        {posts?.map((post, i) => (
          <Link key={post.slug} to={`/blog/${post.slug}`} className={`home-card blog-card ${i ? '' : 'latest'}`}>
            <img className="blog-card-picture" src={i ? post.picture.small : post.picture.full} alt="" decoding="async" loading={i > 2 ? 'lazy' : undefined} />
            <span className="blog-card-text">
              <span className="blog-card-meta">
                {i ? '' : 'Latest · '}
                {day(post.date)} · {post.minutes} min read
              </span>
              <strong>{post.title}</strong>
              <span className="blog-card-desc">{post.description}</span>
            </span>
          </Link>
        ))}
      </div>
    </KnightBoard>
  )
}
