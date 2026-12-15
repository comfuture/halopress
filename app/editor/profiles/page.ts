import { TaskList, TaskItem } from '@tiptap/extension-list'
import type { AnyExtension } from '@tiptap/core'
import { createEditorProfile } from './merge'
import { richTextProfileDefinition } from './richText'
import type { EditorProfileCustomization, EditorProfileDefinition } from './types'

const tasks = [
  { key: 'taskList', create: () => TaskList.configure({}) },
  { key: 'taskItem', create: () => TaskItem.extend({ content: 'paragraph+' }) }
]

export const pageProfileDefinition: EditorProfileDefinition = {
  ...richTextProfileDefinition,
  name: 'page',
  extensions: [
    ...richTextProfileDefinition.extensions,
    ...tasks
  ],
  readOnlyExtensions: [
    ...richTextProfileDefinition.readOnlyExtensions,
    ...tasks
  ]
}

export function createPageProfile(
  customization: EditorProfileCustomization = {},
  options: {
    imageUploadFactory?: () => AnyExtension
  } = {}
) {
  const definition = {
    ...pageProfileDefinition,
    extensions: pageProfileDefinition.extensions.map((contribution) => {
      if (contribution.key === 'imageUpload' && options.imageUploadFactory) {
        return { ...contribution, create: options.imageUploadFactory }
      }
      return contribution
    })
  }
  return createEditorProfile(definition, customization)
}
