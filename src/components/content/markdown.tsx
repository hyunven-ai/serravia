import Link from "next/link";
import { parseMarkdown, type Inline } from "@/lib/storefront-pages-shared";

function renderInline(nodes: Inline[]): React.ReactNode {
  return nodes.map((n, i) => {
    if (n.type === "text") return n.text;
    if (n.type === "strong") return <strong key={i} className="font-medium text-ink">{renderInline(n.children)}</strong>;
    if (n.type === "em") return <em key={i}>{renderInline(n.children)}</em>;
    const cls = "text-ink underline underline-offset-4 hover:text-gold";
    if (n.href.startsWith("/")) return <Link key={i} href={n.href} className={cls}>{renderInline(n.children)}</Link>;
    const external = n.href.startsWith("https:");
    return (
      <a key={i} href={n.href} className={cls} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {renderInline(n.children)}
      </a>
    );
  });
}

/** Render markdown dari Tokol tanpa HTML mentah (lihat parseMarkdown). */
export function Markdown({ source }: { source: string }) {
  return (
    <div className="leading-relaxed text-muted">
      {parseMarkdown(source).map((b, i) => {
        if (b.type === "heading") {
          return b.level === 2 ? (
            <h2 key={i} id={b.id} className="mb-3 mt-10 font-serif text-3xl text-ink">{renderInline(b.children)}</h2>
          ) : (
            <h3 key={i} id={b.id} className="mb-2 mt-6 font-medium text-ink">{renderInline(b.children)}</h3>
          );
        }
        if (b.type === "paragraph") return <p key={i} className="mb-4">{renderInline(b.children)}</p>;
        const items = b.items.map((item, j) => <li key={j} className="pl-1">{renderInline(item)}</li>);
        return b.ordered ? (
          <ol key={i} start={b.start} className="mb-4 list-decimal space-y-2.5 pl-5">{items}</ol>
        ) : (
          <ul key={i} className="mb-4 list-disc space-y-2.5 pl-5">{items}</ul>
        );
      })}
    </div>
  );
}
