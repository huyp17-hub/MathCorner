import 'katex/dist/katex.min.css'
import { memo, useCallback, useState } from 'react'
import Markdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import { cn } from '../lib/cn'

interface Props {
  children: string
  className?: string
}

function parseDimensions(src: string | undefined): { url: string; w: number; h: number } | null {
  if (!src) return null
  const hashIdx = src.indexOf('#')
  if (hashIdx < 0) return null
  const hash = src.slice(hashIdx + 1)
  const params = new URLSearchParams(hash)
  const w = Number(params.get('w'))
  const h = Number(params.get('h'))
  if (!w || !h || w <= 0 || h <= 0) return null
  return { url: src.slice(0, hashIdx), w, h }
}

function ContentImage({ src, alt }: { src?: string; alt?: string }) {
  const dims = parseDimensions(src)
  const [loaded, setLoaded] = useState(false)
  const onLoad = useCallback(() => setLoaded(true), [])

  if (dims) {
    return (
      <span className="my-2 flex justify-center">
        <img
          src={dims.url}
          alt={alt ?? ''}
          width={dims.w}
          height={dims.h}
          style={{
            maxWidth: `min(100%, ${Math.min(dims.w, 480)}px)`,
            height: 'auto',
            aspectRatio: `${dims.w}/${dims.h}`,
          }}
          loading="lazy"
          decoding="async"
          className="rounded-lg bg-white"
        />
      </span>
    )
  }

  return (
    <span className="my-2 flex justify-center">
      {!loaded && <span className="block h-48 w-full max-w-[480px] animate-pulse rounded-lg bg-border-warm/40" />}
      <img
        src={src}
        alt={alt ?? ''}
        className={cn(
          'max-h-80 rounded-lg bg-white object-contain',
          loaded ? 'block' : 'invisible absolute',
        )}
        style={{ maxWidth: 'min(100%, 480px)' }}
        onLoad={onLoad}
        loading="lazy"
        decoding="async"
      />
    </span>
  )
}

export const MathContent = memo(function MathContent({ children, className }: Props) {
  return (
    <span className={className}>
      <Markdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p: ({ children: c }) => <p className="mb-2 last:mb-0">{c}</p>,
          img: ({ src, alt }) => <ContentImage src={src} alt={alt} />,
        }}
      >
        {children}
      </Markdown>
    </span>
  )
})
