import { TaskList, TaskItem } from '@tiptap/extension-list'
import { ContentListNode } from '../page/ContentList'
import { insertComposition } from '../composition'
import type { Editor, AnyExtension } from '@tiptap/core'
import { createEditorProfile } from './merge'
import { richTextProfileDefinition } from './richText'
import type { EditorProfileCustomization, EditorProfileDefinition } from './types'

const tasks = [
  { key: 'contentList', create: () => ContentListNode.configure({}) },
  { key: 'taskList', create: () => TaskList.configure({}) },
  { key: 'taskItem', create: () => TaskItem.extend({ content: 'paragraph+' }) }
]

export const pageProfileDefinition: EditorProfileDefinition = {
  ...richTextProfileDefinition,
  name: 'page',
  suggestionGroups: [...richTextProfileDefinition.suggestionGroups, {
    key: 'collections',
    create: () => [{ kind: 'contentList', label: 'Content List', icon: 'i-lucide-newspaper' }]
  }],
  handlers: [...richTextProfileDefinition.handlers, {
    key: 'contentList',
    create: () => ({
      canExecute: () => true,
      execute: (editor: Editor) => insertComposition(editor, 'contentList'),
      isActive: (editor: Editor) => editor.isActive('contentList'),
      isDisabled: undefined
    })
  }],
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
