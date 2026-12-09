import type { PasteItem } from '../types'

export function extractRtfData(clipboardData: DataTransfer, timestamp: number): PasteItem | null {
  const rtfData = clipboardData.getData('text/rtf')
  if (!rtfData) return null

  return {
    id: `rtf-${timestamp}`,
    type: 'rtf',
    content: rtfData,
    mimeType: 'text/rtf',
  }
}

export function extractCsvData(clipboardData: DataTransfer, timestamp: number): PasteItem | null {
  const csvData = clipboardData.getData('text/csv')
  if (!csvData) return null

  return {
    id: `csv-${timestamp}`,
    type: 'csv',
    content: csvData,
    mimeType: 'text/csv',
  }
}

export function extractJsonData(clipboardData: DataTransfer, timestamp: number): PasteItem | null {
  const jsonData = clipboardData.getData('application/json')
  if (!jsonData) return null

  return {
    id: `json-${timestamp}`,
    type: 'json',
    content: jsonData,
    mimeType: 'application/json',
  }
}

export function extractUrlData(clipboardData: DataTransfer, timestamp: number): PasteItem | null {
  const urlData = clipboardData.getData('text/uri-list')
  if (!urlData) return null

  return {
    id: `url-${timestamp}`,
    type: 'url',
    content: urlData,
    mimeType: 'text/uri-list',
  }
}
