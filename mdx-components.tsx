import type { MDXComponents } from "mdx/types";

/**
 * Typografi för utbildningsmodulerna (content/utbildning/*.mdx).
 *
 * Krävs av @next/mdx i App Router. Stilarna sätts här i stället för via
 * ett typografiplugin, så att texten följer appens färgtoken och
 * storlekar. Mobil först: 16 px brödtext, generöst radavstånd.
 */
const components: MDXComponents = {
  h1: (props) => (
    <h1 className="mt-8 text-2xl font-semibold tracking-tight text-bp-svart first:mt-0" {...props} />
  ),
  h2: (props) => (
    <h2 className="mt-8 text-xl font-semibold tracking-tight text-bp-svart first:mt-0" {...props} />
  ),
  h3: (props) => <h3 className="mt-6 text-lg font-semibold text-bp-svart" {...props} />,
  p: (props) => <p className="mt-4 text-base leading-7 text-neutral-800" {...props} />,
  ul: (props) => <ul className="mt-4 list-disc space-y-2 pl-6 text-base leading-7 text-neutral-800" {...props} />,
  ol: (props) => <ol className="mt-4 list-decimal space-y-2 pl-6 text-base leading-7 text-neutral-800" {...props} />,
  li: (props) => <li className="pl-1" {...props} />,
  a: (props) => (
    <a className="font-medium text-bp-plommon underline underline-offset-2 hover:text-bp-plommon-mork" {...props} />
  ),
  strong: (props) => <strong className="font-semibold text-bp-svart" {...props} />,
  blockquote: (props) => (
    <blockquote className="mt-4 border-l-4 border-bp-mauve bg-bp-dis/50 py-2 pl-4 pr-3 text-neutral-800" {...props} />
  ),
  hr: () => <hr className="my-8 border-bp-dis" />,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
