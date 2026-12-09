import type { PasteItem } from '../types'

const TEXT_EXTENSIONS = [
  '.txt',
  '.json',
  '.csv',
  '.tsv',
  '.xml',
  '.md',
  '.js',
  '.ts',
  '.css',
  '.html',
  '.yml',
  '.yaml',
]

export function isTextFile(fileName: string): boolean {
  const lower = fileName.toLowerCase()
  return TEXT_EXTENSIONS.some((ext) => lower.endsWith(ext))
}

export function extractFileData(
  file: File,
  timestamp: number,
  index: number,
): Promise<PasteItem> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = (event) => {
      resolve({
        id: `file-${timestamp}-${index}`,
        type: 'file',
        content: typeof event.target?.result === 'string' ? event.target.result : '',
        mimeType: file.type || 'application/octet-stream',
        fileName: file.name,
        fileSize: file.size,
      })
    }

    reader.onerror = () => {
      reject(reader.error ?? new Error(`Failed to read file: ${file.name}`))
    }

    if (file.type.startsWith('text/') || isTextFile(file.name)) {
      reader.readAsText(file)
    } else {
      reader.readAsDataURL(file)
    }
  })
}

export function collectNonImageFiles(files: FileList, timestamp: number): Promise<PasteItem>[] {
  const promises: Promise<PasteItem>[] = []

  Array.from(files).forEach((file, index) => {
    if (!file.type.startsWith('image/')) {
      promises.push(extractFileData(file, timestamp, index))
    }
  })

  return promises
}
