import { MarkdownView } from "@/components/markdown-view"
import { cn } from "@/lib/utils"

export const ReaderArticle = ({
  internalSource,shareContext,
  title,
  author,
  description,
  cover,
  topics = [],
  content,
  assetQuery,
  uploadOrigin,
  book = false,
  hasSiteNavigation = false,
}: {
  internalSource?:string
  shareContext?:string
  title: string
  author?: string
  description?: string
  cover?: string
  topics?: string[]
  content: string
  assetQuery: string
  uploadOrigin?: string
  book?: boolean
  hasSiteNavigation?: boolean
}) => (
  <article
    className={cn("min-w-0", !hasSiteNavigation && "mx-auto w-full max-w-5xl")}
  >
    <header
      className={cn(
        "mb-8 grid gap-3 border-b pb-7 sm:mb-10",
        book && "text-center",
      )}
    >
      {author ? (
        <p className="text-sm font-medium text-muted-foreground">By {author}</p>
      ) : null}
      <h1 className="text-4xl leading-[1.07] font-semibold tracking-tight wrap-anywhere sm:text-5xl">
        {title}
      </h1>
      {description ? (
        <p className="text-lg leading-relaxed text-muted-foreground wrap-anywhere">
          {description}
        </p>
      ) : null}
      {topics.length ? (
        <ul
          aria-label="Topics"
          className={cn(
            "flex flex-wrap gap-1.5 pt-1",
            book && "justify-center",
          )}
        >
          {topics.map((topic, index) => (
            <li
              key={`${topic}-${index}`}
              className="max-w-full rounded-full border bg-muted/50 px-2.5 py-0.5 text-xs font-medium wrap-anywhere"
            >
              {topic}
            </li>
          ))}
        </ul>
      ) : null}
    </header>
    {cover ? (
      // Publication uploads require the reader address; external covers load from their own URLs.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={cover}
        alt=""
        referrerPolicy="no-referrer"
        className="mb-9 max-h-96 w-full rounded-xl border bg-muted object-cover"
      />
    ) : null}
    <MarkdownView internalSource={internalSource} shareContext={shareContext}
      content={content}
      assetQuery={assetQuery}
      uploadOrigin={uploadOrigin}
      hideFrontmatter={false}
      outline={book || hasSiteNavigation ? "inline" : "sidebar"}
      className={cn(
        "markdown prose prose-neutral dark:prose-invert min-w-0 max-w-none wrap-anywhere prose-pre:wrap-normal",
        book
          ? "mx-auto max-w-[66ch] font-serif leading-[1.76] sm:prose-lg prose-code:font-mono"
          : !hasSiteNavigation && "lg:flex lg:gap-9",
      )}
    />
  </article>
)
