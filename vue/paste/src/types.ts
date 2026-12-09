export type PasteItemType =
  | 'text'
  | 'html'
  | 'image'
  | 'rtf'
  | 'csv'
  | 'json'
  | 'url'
  | 'file'
  | 'unknown'

export interface PasteItem {
  id: string
  type: PasteItemType
  content: string
  mimeType: string
  fileName?: string
  fileSize?: number
}

export interface PasteResult {
  items: PasteItem[]
  images: string[]
}
