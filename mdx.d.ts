// @types/mdx deklarerar bara standardexporten. remark-mdx-frontmatter
// lägger till `frontmatter`, som valideras i lib/utbildning/moduler.ts.
declare module "*.mdx" {
  export const frontmatter: unknown;
}
