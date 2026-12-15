import type { SiteTemplate } from './site-template'

export type PublishedHome = {
  design: SiteTemplate['design']
  title: string
  html: string
}
