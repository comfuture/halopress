import type { ComputedRef, InjectionKey } from 'vue'
import type { PageVariables } from '~~/shared/page-variables'

export const pageVariableContext: InjectionKey<{
  names: ComputedRef<string[]>
  variables: ComputedRef<PageVariables>
}> = Symbol('page variables')

export const embeddedPageSamples: InjectionKey<ComputedRef<{ sample: string, search: string }>> = Symbol('embedded page samples')
